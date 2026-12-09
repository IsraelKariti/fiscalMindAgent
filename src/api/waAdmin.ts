import type { RequestHandler } from 'express';
import { z } from 'zod';
import * as agentInstances from '../db/queries/agentInstances.js';
import * as users from '../db/queries/users.js';
import * as waBusinessAccounts from '../db/queries/waBusinessAccounts.js';
import * as waSenders from '../db/queries/waSenders.js';
import * as waTemplates from '../db/queries/waTemplates.js';
import { getAgentTypeIfKnown } from '../agents/registry.js';
import {
  claimSender,
  getSenderLiveStatus,
  isProvisioningConfigured,
  listOwnedNumbers,
  markNumberAsOwned,
  markNumberAsPooled,
  NumberNotOwnedError,
  provisionWhatsAppNumber,
  releaseWhatsAppNumber,
} from '../twilio/provision.js';
import { isTwilioConfigured } from '../twilio/client.js';
import {
  classifyOwnedNumber,
  ownerLabel,
  parseOwnerLabel,
  type NumberOwner,
  type NumberUsage,
} from '../twilio/numberOwnership.js';
import { defaultSenderDisplayName } from '../twilio/senderProfile.js';
import { env } from '../config/env.js';
import { senderPictureFor } from '../storage/agentPicture.js';
import { normalizeE164 } from '../util/phone.js';
import { logger } from '../util/logger.js';

const SenderUpsertSchema = z
  .object({
    agentInstanceId: z.string().uuid(),
    // Registered as a WhatsApp sender in the Twilio console first; here it is
    // only assigned to an agent instance.
    phoneNumber: z.string().min(1),
  })
  .strict();

/**
 * Cross-environment ownership (openspec `whatsapp-sender`): prod, sandbox and
 * dev share one Twilio account but not a database, so a number's Twilio
 * friendly name records which agent instance uses it. The owner recorded
 * there is "elsewhere" when its instance id is not a row of this database —
 * instance ids are UUIDs, unique across environments (the id may be cut
 * short by Twilio's 64-character name limit, hence the prefix lookup). A
 * label naming a local instance (e.g. left by a failed best-effort rename)
 * does not lock the number.
 */
async function ownerElsewhere(friendlyName: string | null | undefined): Promise<NumberOwner | null> {
  const owner = parseOwnerLabel(friendlyName);
  if (!owner) return null;
  return (await agentInstances.existsByIdPrefix(owner.instanceId)) ? null : owner;
}

/** The owner another environment recorded on `phoneNumber`, or null (free, local, or not owned here). */
async function ownerElsewhereOf(phoneNumber: string): Promise<NumberOwner | null> {
  if (!isTwilioConfigured()) return null;
  const owned = (await listOwnedNumbers()).find((n) => n.phoneNumber === phoneNumber);
  return owned ? ownerElsewhere(owned.friendlyName) : null;
}

const IN_USE_ELSEWHERE = 'This number is in use in another environment (per its Twilio name); unassign it there first.';

const TemplateCreateSchema = z
  .object({
    // Twilio Content SID of an approved template.
    contentSid: z.string().regex(/^HX[0-9a-f]{32}$/i, 'Expected a Twilio Content SID (HX...).'),
    name: z.string().min(1).max(200),
    body: z.string().min(1).max(2000),
    variableCount: z.number().int().min(0).max(20),
    // Agent type the template is scoped to; omit/null = offered to every agent.
    agentType: z
      .string()
      .nullish()
      .refine((t) => t == null || getAgentTypeIfKnown(t) !== undefined, 'Unknown agent type.'),
    // `intro` = first contact only; `reopen` (default) = later closed-window contacts;
    // `handoff` = the fixed notice after the collection window ended (code-sent).
    purpose: z.enum(['intro', 'reopen', 'handoff']).optional(),
  })
  .strict();

/** GET /api/admin/wa-senders — every agent-instance→number assignment. */
export const adminListWaSenders: RequestHandler = async (_req, res) => {
  const senders = await waSenders.listAll();
  res.json({
    senders: senders.map((s) => ({
      agentInstanceId: s.agent_instance_id,
      userId: s.user_id,
      agentType: s.agent_type,
      phoneNumber: s.phone_number,
      createdAt: s.created_at,
    })),
  });
};

/** POST /api/admin/wa-senders — assign (or reassign) an agent instance's WhatsApp sender number. */
export const adminUpsertWaSender: RequestHandler = async (req, res) => {
  const parsed = SenderUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { agentInstanceId, phoneNumber }.', details: parsed.error.flatten() });
    return;
  }
  const phoneNumber = normalizeE164(parsed.data.phoneNumber);
  if (!phoneNumber) {
    res.status(400).json({ error: 'phoneNumber must be a valid E.164 number (e.g. +972501234567).' });
    return;
  }
  const instance = await agentInstances.getById(parsed.data.agentInstanceId);
  if (!instance) {
    res.status(404).json({ error: 'Agent instance not found.' });
    return;
  }
  // Never take a number another environment uses: its webhook would move
  // here and that environment would stop receiving client replies.
  try {
    if (await ownerElsewhereOf(phoneNumber)) {
      res.status(409).json({ error: IN_USE_ELSEWHERE });
      return;
    }
  } catch (err) {
    logger.error('wa number ownership check failed', err, { phoneNumber });
    res.status(502).json({ error: 'Checking the number’s owner on Twilio failed; the number was not assigned.' });
    return;
  }
  // Claim the number's inbound webhook for this environment (and give the
  // sender this instance's picture) before recording the assignment — a pool
  // number may still point at the environment that provisioned it, which
  // would silently swallow every client reply.
  try {
    await claimSender(phoneNumber, await senderPictureFor(instance));
  } catch (err) {
    logger.error('wa sender align failed', err, { phoneNumber });
    res.status(502).json({ error: 'Updating the number’s inbound webhook on Twilio failed; the number was not assigned.' });
    return;
  }
  try {
    const sender = await waSenders.upsertForInstance(parsed.data.agentInstanceId, phoneNumber);
    logger.info('wa sender assigned', {
      adminUserId: req.realUserId,
      agentInstanceId: sender.agent_instance_id,
      phoneNumber,
    });
    // Record the owner on Twilio for the other environments (best-effort).
    await markNumberAsOwned(phoneNumber, ownerLabel(instance.agent_type, instance.id));
    res.status(201).json({ sender: { agentInstanceId: sender.agent_instance_id, phoneNumber: sender.phone_number } });
  } catch (err) {
    // 23505 = unique_violation: the number is already assigned to another agent.
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      res.status(409).json({ error: 'This number is already assigned to another agent.' });
      return;
    }
    throw err;
  }
};

/**
 * The WhatsApp display name the admin chose in the buy step (openspec
 * `whatsapp-sender`): Meta reviews it after registration and the platform
 * never changes it, so it must be right here. Trimmed, 3–100 characters,
 * one line; Meta's own rules (the office name as it appears online, "by
 * <brand>" when the link is not public) are the admin's to follow.
 */
const DisplayNameSchema = z
  .string()
  .transform((s) => s.trim())
  .pipe(z.string().min(3).max(100).regex(/^[^\r\n]*$/, 'one line'));

const SenderProvisionSchema = z.object({ agentInstanceId: z.string().uuid(), displayName: DisplayNameSchema }).strict();

/**
 * GET /api/admin/wa-senders/:agentInstanceId/display-name-default — the name
 * the buy step prefills: "<accountant name> by <brand>" under the platform
 * WABA, the accountant name alone under their own connected WABA.
 */
export const adminGetWaDisplayNameDefault: RequestHandler = async (req, res) => {
  const instanceId = z.string().uuid().safeParse(req.params.agentInstanceId);
  const instance = instanceId.success ? await agentInstances.getById(instanceId.data) : null;
  if (!instance) {
    res.status(404).json({ error: 'Agent instance not found.' });
    return;
  }
  const accountant = await users.getById(instance.user_id);
  const ownWaba = await waBusinessAccounts.getByUserId(instance.user_id);
  res.json({
    displayName: defaultSenderDisplayName({
      hebrewName: accountant?.hebrew_name,
      name: accountant?.name,
      brand: env.TWILIO_WA_SENDER_NAME,
      ownWaba: ownWaba !== null,
    }),
  });
};

/**
 * POST /api/admin/wa-senders/provision — buy a Twilio number, register it as a
 * WhatsApp sender under the platform WABA, and assign it to the agent instance.
 * Synchronous: waits (up to ~1 min) for the sender to come ONLINE, so the
 * response may take a while.
 */
export const adminProvisionWaSender: RequestHandler = async (req, res) => {
  const parsed = SenderProvisionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { agentInstanceId, displayName } (display name: 3–100 characters, one line).', details: parsed.error.flatten() });
    return;
  }
  const instance = await agentInstances.getById(parsed.data.agentInstanceId);
  if (!instance) {
    res.status(404).json({ error: 'Agent instance not found.' });
    return;
  }
  // The accountant's own WABA (Settings → Integrations) wins over the platform one.
  const ownWaba = await waBusinessAccounts.getByUserId(instance.user_id);
  if (!isProvisioningConfigured(ownWaba !== null)) {
    res.status(503).json({
      error:
        'Number provisioning is not configured: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WEBHOOK_URL and TWILIO_WABA_ID (or connect the accountant’s own WABA).',
    });
    return;
  }
  if (await waSenders.getByInstanceId(instance.id)) {
    res.status(409).json({ error: 'This agent already has a number; remove it before buying a new one.' });
    return;
  }
  let provisioned;
  try {
    provisioned = await provisionWhatsAppNumber(
      ownerLabel(instance.agent_type, instance.id),
      ownWaba?.waba_id,
      await senderPictureFor(instance),
      parsed.data.displayName,
    );
  } catch (err) {
    logger.error('wa number provisioning failed', err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Buying the number from Twilio failed.' });
    return;
  }
  const sender = await waSenders.upsertForInstance(instance.id, provisioned.phoneNumber, parsed.data.displayName);
  logger.info('wa sender provisioned', {
    adminUserId: req.realUserId,
    agentInstanceId: instance.id,
    phoneNumber: provisioned.phoneNumber,
    displayName: parsed.data.displayName,
    senderStatus: provisioned.senderStatus,
    waba: ownWaba ? ownWaba.waba_id : 'platform',
  });
  res.status(201).json({
    sender: { agentInstanceId: sender.agent_instance_id, phoneNumber: sender.phone_number, displayName: sender.display_name },
    senderStatus: provisioned.senderStatus,
  });
};

/**
 * GET /api/admin/wa-senders/:agentInstanceId/status — the assigned number's
 * live WhatsApp registration state on Twilio. An assignment alone doesn't mean
 * the number can send: Meta registration can fail after provisioning (e.g.
 * WABA number limit), leaving the sender OFFLINE and every send rejected.
 */
export const adminGetWaSenderStatus: RequestHandler = async (req, res) => {
  const instanceId = z.string().uuid().safeParse(req.params.agentInstanceId);
  const sender = instanceId.success ? await waSenders.getByInstanceId(instanceId.data) : null;
  if (!sender) {
    res.status(404).json({ error: 'No WhatsApp sender assigned to this agent instance.' });
    return;
  }
  if (!isTwilioConfigured()) {
    res.json({ phoneNumber: sender.phone_number, senderStatus: 'UNKNOWN', offlineReasons: [] });
    return;
  }
  try {
    const live = await getSenderLiveStatus(sender.phone_number);
    res.json({ phoneNumber: sender.phone_number, senderStatus: live.status, offlineReasons: live.offlineReasons });
  } catch (err) {
    logger.error('wa sender status fetch failed', err, { phoneNumber: sender.phone_number });
    res.status(502).json({ error: 'Fetching the sender status from Twilio failed.' });
  }
};

/** DELETE /api/admin/wa-senders/:agentInstanceId — unassign the agent instance's number. */
export const adminDeleteWaSender: RequestHandler = async (req, res) => {
  const instanceId = z.string().uuid().safeParse(req.params.agentInstanceId);
  const sender = instanceId.success ? await waSenders.getByInstanceId(instanceId.data) : null;
  if (!sender) {
    res.status(404).json({ error: 'No WhatsApp sender assigned to this agent instance.' });
    return;
  }
  await waSenders.deleteForInstance(sender.agent_instance_id);
  await markNumberAsPooled(sender.phone_number);
  logger.info('wa sender unassigned', { adminUserId: req.realUserId, agentInstanceId: sender.agent_instance_id });
  res.json({ ok: true });
};

/**
 * GET /api/admin/wa-numbers/orphaned — numbers the Twilio account owns (and is
 * billed monthly for) that are not assigned to any agent instance here. A
 * number whose Twilio name records an agent of another environment is
 * returned flagged `claimedElsewhere` (shown greyed out, never selectable).
 */
export const adminListOrphanedWaNumbers: RequestHandler = async (_req, res) => {
  if (!isTwilioConfigured()) {
    res.status(503).json({ error: 'Twilio is not configured: set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.' });
    return;
  }
  const [owned, senders] = await Promise.all([listOwnedNumbers(), waSenders.listAll()]);
  const assigned = new Set(senders.map((s) => s.phone_number));
  const numbers = await Promise.all(
    owned
      .filter((n) => !assigned.has(n.phoneNumber))
      .map(async (n) => {
        const owner = await ownerElsewhere(n.friendlyName);
        return { ...n, claimedElsewhere: owner !== null, owner };
      }),
  );
  res.json({ numbers });
};

/** One card of the admin Twilio tab. */
interface TwilioNumberCard {
  phoneNumber: string;
  friendlyName: string | null;
  /** When the account bought it; null for a number the account does not own. */
  dateCreated: string | null;
  /** False for a number assigned here by hand that the Twilio account does not own. */
  onTwilioAccount: boolean;
  status: NumberUsage;
  assignment: {
    agentInstanceId: string;
    agentType: string;
    accountantEmail: string;
    /** Hebrew name, else account name, else email. */
    accountantName: string;
  } | null;
}

const USAGE_ORDER: Record<NumberUsage, number> = { in_use_here: 0, available: 1, other_environment: 2 };

/**
 * GET /api/admin/wa-numbers — the admin Twilio tab (openspec
 * `admin-twilio-numbers`): every number the Twilio account owns, plus every
 * number assigned here that the account does not own, each with its usage
 * state and, when an agent here uses it, that agent and its accountant.
 */
export const adminListWaNumbers: RequestHandler = async (_req, res) => {
  if (!isTwilioConfigured()) {
    res.status(503).json({ error: 'Twilio is not configured: set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.' });
    return;
  }
  const [owned, senders] = await Promise.all([listOwnedNumbers(), waSenders.listAllWithAccountant()]);
  const senderByNumber = new Map(senders.map((s) => [s.phone_number, s]));
  const assignmentOf = (s: (typeof senders)[number]): TwilioNumberCard['assignment'] => ({
    agentInstanceId: s.agent_instance_id,
    agentType: s.agent_type,
    accountantEmail: s.accountant_email,
    accountantName: s.accountant_hebrew_name?.trim() || s.accountant_name?.trim() || s.accountant_email,
  });

  const ownedNumbers = new Set(owned.map((n) => n.phoneNumber));
  const cards: TwilioNumberCard[] = await Promise.all(
    owned.map(async (n) => {
      const sender = senderByNumber.get(n.phoneNumber);
      const label = parseOwnerLabel(n.friendlyName);
      const status = classifyOwnedNumber({
        assignedHere: sender !== undefined,
        ownerLabel: label,
        // Only an unassigned, labelled number needs the lookup.
        ownerExistsHere: !sender && label ? await agentInstances.existsByIdPrefix(label.instanceId) : false,
      });
      return {
        phoneNumber: n.phoneNumber,
        friendlyName: n.friendlyName,
        dateCreated: n.dateCreated,
        onTwilioAccount: true,
        status,
        assignment: sender ? assignmentOf(sender) : null,
      };
    }),
  );
  for (const s of senders) {
    if (ownedNumbers.has(s.phone_number)) continue;
    cards.push({
      phoneNumber: s.phone_number,
      friendlyName: null,
      dateCreated: null,
      onTwilioAccount: false,
      status: 'in_use_here',
      assignment: assignmentOf(s),
    });
  }
  cards.sort(
    (a, b) =>
      USAGE_ORDER[a.status] - USAGE_ORDER[b.status] ||
      (a.dateCreated ?? '9999').localeCompare(b.dateCreated ?? '9999') ||
      a.phoneNumber.localeCompare(b.phoneNumber),
  );
  res.json({ numbers: cards });
};

const OrphanedReleaseSchema = z.object({ phoneNumber: z.string().min(1) }).strict();

/**
 * POST /api/admin/wa-numbers/release — permanently release an *unassigned*
 * owned number back to Twilio (assigned numbers go through the per-instance
 * release endpoint, which also clears the assignment).
 */
export const adminReleaseOrphanedWaNumber: RequestHandler = async (req, res) => {
  const parsed = OrphanedReleaseSchema.safeParse(req.body);
  const phoneNumber = parsed.success ? normalizeE164(parsed.data.phoneNumber) : null;
  if (!phoneNumber) {
    res.status(400).json({ error: 'Expected { phoneNumber } as a valid E.164 number.' });
    return;
  }
  if (!isTwilioConfigured()) {
    res.status(503).json({ error: 'Twilio is not configured: set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.' });
    return;
  }
  if (await waSenders.getByPhoneNumber(phoneNumber)) {
    res.status(409).json({ error: 'This number is assigned to an agent; release it from that agent instead.' });
    return;
  }
  try {
    if (await ownerElsewhereOf(phoneNumber)) {
      res.status(409).json({ error: IN_USE_ELSEWHERE });
      return;
    }
    await releaseWhatsAppNumber(phoneNumber);
  } catch (err) {
    if (err instanceof NumberNotOwnedError) {
      res.status(404).json({ error: err.message });
      return;
    }
    logger.error('orphaned wa number release failed', err);
    res.status(502).json({ error: 'Releasing the number on Twilio failed.' });
    return;
  }
  logger.info('orphaned wa number released', { adminUserId: req.realUserId, phoneNumber });
  res.json({ ok: true });
};

/**
 * POST /api/admin/wa-senders/:agentInstanceId/release — permanently release the
 * agent instance's number back to Twilio (deregister the WhatsApp sender +
 * release the number, stopping the monthly billing), then unassign it. Unlike
 * DELETE, this destroys the number — it cannot be reassigned afterwards.
 */
export const adminReleaseWaSender: RequestHandler = async (req, res) => {
  const instanceId = z.string().uuid().safeParse(req.params.agentInstanceId);
  const sender = instanceId.success ? await waSenders.getByInstanceId(instanceId.data) : null;
  if (!sender) {
    res.status(404).json({ error: 'No WhatsApp sender assigned to this agent instance.' });
    return;
  }
  if (!isTwilioConfigured()) {
    res.status(503).json({ error: 'Twilio is not configured: set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.' });
    return;
  }
  try {
    await releaseWhatsAppNumber(sender.phone_number);
  } catch (err) {
    if (err instanceof NumberNotOwnedError) {
      // Manually assigned external number — releasing it here is impossible;
      // the admin should use the plain remove (unassign) instead.
      res.status(409).json({ error: err.message });
      return;
    }
    logger.error('wa number release failed', err);
    res.status(502).json({ error: 'Releasing the number on Twilio failed.' });
    return;
  }
  await waSenders.deleteForInstance(sender.agent_instance_id);
  logger.info('wa sender released', {
    adminUserId: req.realUserId,
    agentInstanceId: sender.agent_instance_id,
    phoneNumber: sender.phone_number,
  });
  res.json({ ok: true });
};

/** GET /api/admin/wa-templates — the platform's approved Content Templates. */
export const adminListWaTemplates: RequestHandler = async (_req, res) => {
  const templates = await waTemplates.listAll();
  res.json({
    templates: templates.map((t) => ({
      id: t.id,
      contentSid: t.content_sid,
      name: t.name,
      body: t.body,
      variableCount: t.variable_count,
      agentType: t.agent_type,
      purpose: t.purpose,
    })),
  });
};

/** POST /api/admin/wa-templates — register an approved Twilio Content Template. */
export const adminCreateWaTemplate: RequestHandler = async (req, res) => {
  const parsed = TemplateCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template fields.', details: parsed.error.flatten() });
    return;
  }
  if (await waTemplates.getByContentSid(parsed.data.contentSid)) {
    res.status(409).json({ error: 'A template with this Content SID already exists.' });
    return;
  }
  const template = await waTemplates.insert(parsed.data);
  logger.info('wa template added', { adminUserId: req.realUserId, contentSid: template.content_sid });
  res.status(201).json({
    template: {
      id: template.id,
      contentSid: template.content_sid,
      name: template.name,
      body: template.body,
      variableCount: template.variable_count,
      agentType: template.agent_type,
      purpose: template.purpose,
    },
  });
};

/** DELETE /api/admin/wa-templates/:id — remove a template from the agent's options. */
export const adminDeleteWaTemplate: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  await waTemplates.remove(id.data);
  res.json({ ok: true });
};
