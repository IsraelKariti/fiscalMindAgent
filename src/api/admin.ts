import type { RequestHandler } from 'express';
import { z } from 'zod';
import * as agentInstances from '../db/queries/agentInstances.js';
import * as agentMailboxes from '../db/queries/agentMailboxes.js';
import * as anomalyAlerts from '../db/queries/anomalyAlerts.js';
import * as auditEvents from '../db/queries/auditEvents.js';
import * as llmUsage from '../db/queries/llmUsage.js';
import * as users from '../db/queries/users.js';
import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as waSenders from '../db/queries/waSenders.js';
import * as whitelist from '../db/queries/whitelist.js';
import { getAgentType, getAgentTypeIfKnown, listAgentTypes } from '../agents/registry.js';
import { getKillSwitchState, setKillSwitch } from '../agents/killSwitch.js';
import { describeAgentType } from '../agents/shared/agentTypeDescription.js';
import { describeAgentTypeDocuments } from '../agents/shared/agentTypeDocuments.js';
import { describeAgentTypeChecks } from '../agents/shared/agentTypeChecks.js';
import { describeAgentTypeTools } from '../agents/shared/agentTypeTools.js';
import { describeAgentTypeFunctions } from '../agents/shared/agentTypeFunctions.js';
import { describeAgentTypeStages } from '../agents/shared/agentTypeStages.js';
import { llmStagesOfAgentType } from '../agents/shared/collectorProfile.js';
import * as clients from '../db/queries/clients.js';
import { getHoldsFresh } from '../llm/providerOutage.js';
import * as accountantKeys from '../db/queries/accountantAnthropicKeys.js';
import { probeAllHolds } from '../orchestration/outageRecovery.js';
import { defaultTaxYear } from '../agents/shared/taxYear.js';
import { loadSiteAccessReport } from '../agents/declarationOfCapital/documentFetch/siteAccessReport.js';
import { saveSiteRoute } from '../agents/declarationOfCapital/documentFetch/fetchRoute.js';
import { RESERVED } from './mailbox.js';
import { groupStaffByAccountant, isStaffViewer } from './adminRoster.js';
import { env } from '../config/env.js';
import { computeCost, getPricingForModel } from '../llm/pricing.js';
import {
  LLM_MODEL_OPTIONS,
  availableModelOptions,
  backupConflict,
  getGeminiModel,
  getGeminiModelState,
  getPurposeBackupModels,
  getPurposeModels,
  LLM_CALL_PURPOSES,
  saveGeminiModel,
  savePurposeBackupModel,
  savePurposeModel,
  type LlmCallPurpose,
  CACHE_TTL_OPTIONS,
  getAnthropicCacheTtl,
  saveAnthropicCacheTtl,
  getMessageJudgeMode,
  saveMessageJudgeMode,
} from '../llm/modelSettings.js';
import { describeAgentTypeJudge } from '../agents/shared/agentTypeJudge.js';
import { JUDGE_MODES } from '../agents/shared/messageJudgeMode.js';
import { getBudgetState, saveBudgetSettings } from '../llm/budget.js';
import { getMessageTiming, MessageTimingError, saveMessageTiming } from '../orchestration/timingSettings.js';
import { startTiedRowsRepair, tiedRowsRepairStatus } from '../agents/declarationOfCapital/tiedRowsRepair.js';
import type { RepairStartRefusal } from '../agents/declarationOfCapital/tiedRowsRepairRules.js';
import { auditAdminMutation } from '../audit/adminAudit.js';
import { markNumberAsPooled } from '../twilio/provision.js';
import { getAppLogoKey } from '../storage/agentPicture.js';
import { effectivePictureUrl, logoUrl } from '../storage/logos.js';
import { logger } from '../util/logger.js';
import { clearImpersonationCookie, setImpersonationCookie } from './auth.js';

const ImpersonateSchema = z.object({ userId: z.string().uuid() }).strict();

const ModelSchema = z.object({ model: z.enum(LLM_MODEL_OPTIONS) }).strict();
const PurposeModelSchema = z
  .object({ purpose: z.enum(LLM_CALL_PURPOSES), model: z.enum(LLM_MODEL_OPTIONS).nullable() })
  .strict();

const KillSwitchSchema = z.object({ on: z.boolean() }).strict();

const WhitelistAddSchema = z
  .object({
    email: z.string().email().max(320),
    name: z.string().min(1).max(200).nullable().optional(),
    hebrewName: z.string().min(1).max(200).nullable().optional(),
  })
  .strict();

const WhitelistHebrewNameSchema = z
  .object({ hebrewName: z.string().min(1).max(200).nullable() })
  .strict();

/**
 * Gates the admin endpoints on the REAL signed-in user (req.realUserId), so
 * they keep working — notably stop-impersonation — while impersonating.
 * Every admin route passes through here, which makes it the single hook that
 * writes mutating admin calls to the audit trail (auditAdminMutation).
 */
export const requireAdmin: RequestHandler = async (req, res, next) => {
  try {
    const user = await users.getById(req.realUserId!);
    if (!user || !user.is_admin) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    auditAdminMutation(req, res);
    next();
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/admin/accountants — every accountant with their agent instances
 * (type, enabled, client count) and per-model Gemini usage, each model's
 * tokens priced at its own rates (cost null while the pricing registry has no
 * entry for it). Agent-specific progress lives on the per-agent admin pages,
 * not here. Admin accounts (users.is_admin) are not accountants and are
 * excluded. A staff viewer is not an accountant either: they are listed in
 * their accountant's `staff` instead (openspec `accountant-staff-access`).
 */
export const adminListAccountants: RequestHandler = async (_req, res) => {
  const [list, usageRows, instances, staffRows] = await Promise.all([
    users.listAll(),
    llmUsage.listAll(),
    agentInstances.listAllWithClientCounts(),
    accountantStaff.listAllWithNames(),
  ]);
  const staffByAccountant = groupStaffByAccountant(staffRows);

  const known = knownAgentTypes();
  const agentsByUser = new Map<string, object[]>();
  for (const instance of instances) {
    // Instances of retired agent types keep their rows (never deleted —
    // clients cascade off them) but are gone from the platform: hide them.
    if (!known.has(instance.agent_type)) continue;
    const entries = agentsByUser.get(instance.user_id) ?? [];
    entries.push({
      id: instance.id,
      agentType: instance.agent_type,
      name: instance.name,
      enabled: instance.enabled,
      clientCount: instance.client_count,
    });
    agentsByUser.set(instance.user_id, entries);
  }

  const models = [...new Set(usageRows.map((r) => r.model))];
  const pricingByModel = new Map(
    await Promise.all(models.map(async (m) => [m, await getPricingForModel(m)] as const)),
  );

  const usageByUser = new Map<string, object[]>();
  for (const row of usageRows) {
    const pricing = pricingByModel.get(row.model) ?? null;
    const entries = usageByUser.get(row.user_id) ?? [];
    entries.push({
      model: row.model,
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      thinkingTokens: row.thinking_tokens,
      cachedTokens: row.cached_tokens,
      // Both lifetimes together; the cost prices each at its own rate (openspec `llm-call-cache-usage`).
      cacheWriteTokens: row.cache_write_5m_tokens + row.cache_write_1h_tokens,
      cost: pricing
        ? computeCost(pricing, {
            inputTokens: row.input_tokens,
            outputTokens: row.output_tokens,
            thinkingTokens: row.thinking_tokens,
            cachedTokens: row.cached_tokens,
            cacheWrite5mTokens: row.cache_write_5m_tokens,
            cacheWrite1hTokens: row.cache_write_1h_tokens,
          })
        : null,
    });
    usageByUser.set(row.user_id, entries);
  }

  res.json({
    accountants: list
      .filter((u) => !u.is_admin && !isStaffViewer(u))
      .map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        hebrewName: u.hebrew_name,
        createdAt: u.created_at,
        mailbox: u.mailbox_address,
        whitelisted: u.whitelisted,
        signedIn: u.signed_in,
        staff: staffByAccountant.get(u.id) ?? [],
        agents: agentsByUser.get(u.id) ?? [],
        llmUsage: usageByUser.get(u.id) ?? [],
      })),
  });
};

const DailyUsageQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

/**
 * GET /api/admin/llm-usage/daily?days=N — the last N days (default 30) of LLM
 * token usage, one row per (day, accountant, agent instance, model), each
 * model's tokens priced at its own rates (cost null while the pricing registry
 * has no entry). Days are bucketed in ACCOUNTANT_TIMEZONE, matching how the
 * rows were written. The rows are the raw cube — the admin dashboard groups
 * and filters client-side, so one endpoint serves every comparison view.
 */
export const adminLlmUsageDaily: RequestHandler = async (req, res) => {
  const parsed = DailyUsageQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid range.' });
    return;
  }
  const sinceInstant = new Date(Date.now() - (parsed.data.days - 1) * 86_400_000);
  const since = new Intl.DateTimeFormat('en-CA', { timeZone: env.ACCOUNTANT_TIMEZONE }).format(sinceInstant);
  const rows = await llmUsage.listDaily(since);

  const models = [...new Set(rows.map((r) => r.model))];
  const pricingByModel = new Map(
    await Promise.all(models.map(async (m) => [m, await getPricingForModel(m)] as const)),
  );

  res.json({
    since,
    rows: rows.map((r) => {
      const pricing = pricingByModel.get(r.model) ?? null;
      return {
        day: r.day,
        userId: r.user_id,
        agentInstanceId: r.agent_instance_id,
        agentType: r.agent_type,
        instanceName: r.instance_name,
        model: r.model,
        inputTokens: r.input_tokens,
        outputTokens: r.output_tokens,
        thinkingTokens: r.thinking_tokens,
        cachedTokens: r.cached_tokens,
        // Both lifetimes together; the cost prices each at its own rate (openspec `llm-call-cache-usage`).
        cacheWriteTokens: r.cache_write_5m_tokens + r.cache_write_1h_tokens,
        cost: pricing
          ? computeCost(pricing, {
              inputTokens: r.input_tokens,
              outputTokens: r.output_tokens,
              thinkingTokens: r.thinking_tokens,
              cachedTokens: r.cached_tokens,
              cacheWrite5mTokens: r.cache_write_5m_tokens,
              cacheWrite1hTokens: r.cache_write_1h_tokens,
            })
          : null,
      };
    }),
  });
};

const TaxYearSchema = z.number().int().min(2000).max(2100);

const AgentEnableSchema = z
  .object({ agentType: z.string().min(1), emailLocalPart: z.string().optional(), taxYear: TaxYearSchema.optional() })
  .strict();

function knownAgentTypes(): Set<string> {
  return new Set(listAgentTypes().map((d) => d.id));
}

/** GET /api/admin/accountants/:userId/agents — the accountant's instances (incl. disabled) + enableable types. */
export const adminListAccountantAgents: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  if (!userId.success || !(await users.getById(userId.data))) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  // Retired-type instances keep their rows but are hidden and not re-enableable.
  const instances = (await agentInstances.listAllForUser(userId.data)).filter((i) => knownAgentTypes().has(i.agent_type));
  const senders = await waSenders.listForUser(userId.data);
  const senderByInstance = new Map(senders.map((s) => [s.agent_instance_id, s]));
  const instanceMailboxes = await agentMailboxes.listForInstancesOfUser(userId.data);
  const emailByInstance = new Map(instanceMailboxes.map((m) => [m.agent_instance_id, m.email_address]));
  const accountMailbox = await agentMailboxes.getByUserId(userId.data);
  const appLogoKey = await getAppLogoKey();
  res.json({
    agents: instances.map((i) => {
      // The derived default shown in the admin's address input for agents
      // that don't have an address yet (null when the type doesn't email
      // clients or the accountant hasn't claimed a mailbox).
      const def = getAgentType(i.agent_type);
      const suffix = def.emailSuffix;
      return {
        id: i.id,
        agentType: i.agent_type,
        name: i.name,
        enabled: i.enabled,
        waPhoneNumber: senderByInstance.get(i.id)?.phone_number ?? null,
        // The display name submitted at purchase (065); null for a hand-assigned number.
        waDisplayName: senderByInstance.get(i.id)?.display_name ?? null,
        emailAddress: emailByInstance.get(i.id) ?? null,
        suggestedEmailLocalPart: suffix && accountMailbox ? `${accountMailbox.local_part}-${suffix}` : null,
        emailCapable: Boolean(suffix),
        taxYearCapable: Boolean(def.collectsTaxYear),
        taxYear: i.tax_year,
        // Collection window (070): days the agent chases a client after first contact.
        collectionWindowCapable: Boolean(def.onFirstContact),
        collectionWindowDays: i.collection_window_days,
        // First-message approval (073): manual-kickoff types only — on = new
        // clients enroll paused with a held first message, off = they start.
        firstMessageApprovalCapable: Boolean(def.manualKickoff),
        firstMessageApproval: i.first_message_approval,
        // Pilot supervision (048) — admin-only, never exposed to the workspace.
        reviewMode: i.review_mode,
        adminPaused: i.admin_paused,
        // Sender picture (061): the own icon, and what the sender actually shows.
        logoUrl: i.logo_blob_key ? logoUrl(i.logo_blob_key, env.APP_BASE_URL) : null,
        effectivePicture: effectivePictureUrl({ instanceKey: i.logo_blob_key, appLogoKey, appBaseUrl: env.APP_BASE_URL }),
      };
    }),
    availableTypes: [...knownAgentTypes()],
    // Per-type email facts for types with no instance yet — first activation
    // happens before an instance exists, and it must collect an address then.
    emailInfoByType: Object.fromEntries(
      listAgentTypes().map((d) => [
        d.id,
        {
          emailCapable: Boolean(d.emailSuffix),
          suggestedEmailLocalPart:
            d.emailSuffix && accountMailbox ? `${accountMailbox.local_part}-${d.emailSuffix}` : null,
          taxYearCapable: Boolean(d.collectsTaxYear),
        },
      ]),
    ),
    emailDomain: env.AGENT_EMAIL_DOMAIN,
    // Prefill for the activation modal's year input (the last concluded year).
    defaultTaxYear: defaultTaxYear(new Date()),
  });
};

// Instance addresses use the DB's widened cap (prefix + suffix), not the
// 30-char claim regex in mailbox.ts.
const INSTANCE_LOCAL_PART_RE = /^(?!.*\.\.)[a-z0-9]([a-z0-9.-]{1,38}[a-z0-9])?$/;

/** Normalizes and validates an instance address local part; shared by enable and re-address. */
function parseInstanceLocalPart(raw: string): { localPart: string } | { status: number; error: string } {
  const localPart = raw.trim().toLowerCase();
  if (!INSTANCE_LOCAL_PART_RE.test(localPart)) {
    return { status: 400, error: 'Addresses are 3–40 characters: lowercase letters, digits, dots and hyphens (not at the edges, no consecutive dots).' };
  }
  if (RESERVED.has(localPart)) {
    return { status: 409, error: 'That name is reserved.' };
  }
  return { localPart };
}

/**
 * POST /api/admin/accountants/:userId/agents — enable an agent type for the
 * accountant (creates or re-enables). Types that email clients cannot be
 * activated without an address: the first enable must carry `emailLocalPart`
 * (deliberately chosen by the admin with the accountant — there is no
 * auto-derivation anywhere); a re-enable keeps the instance's existing address.
 */
/**
 * GET /api/admin/agent-types/:agentType — what the planner of one agent type
 * sends to the model: the system instructions block by block, the input
 * sections in order, the tools, the intake questions and the document types
 * (openspec `admin-agent-type-page`). Read-only.
 */
export const adminGetAgentType: RequestHandler = async (req, res) => {
  const description = describeAgentType(String(req.params.agentType), new Date(), await getAnthropicCacheTtl(String(req.params.agentType)));
  if (!description) {
    res.status(404).json({ error: 'Agent type not found.' });
    return;
  }
  res.json(description);
};

/**
 * GET /api/admin/agent-types/:agentType/documents — what the models are told
 * about each document type of one agent type: its catalog texts, the
 * instructions of the file check and its own fields (openspec
 * `admin-agent-type-page`, "The screen has a documents tab"). Read-only.
 */
export const adminGetAgentTypeDocuments: RequestHandler = (req, res) => {
  const documents = describeAgentTypeDocuments(String(req.params.agentType));
  if (!documents) {
    res.status(404).json({ error: 'Agent type not found.' });
    return;
  }
  res.json(documents);
};

/**
 * GET /api/admin/agent-types/:agentType/stages — the LLM stages one agent type
 * runs: when each runs, its code check, the model it runs on now, and the
 * instructions, user message and answer form it sends for this agent type
 * (openspec `admin-agent-type-page`, "The screen has a stages tab"). Read-only.
 */
export const adminGetAgentTypeStages: RequestHandler = async (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  res.json(await describeAgentTypeStages(agentType));
};

/**
 * GET /api/admin/agent-types/:agentType/functions — the functions that build
 * the values of the stage variables of one agent type: what each does, which
 * stages use it, what it reads, an example of its value and its code
 * (openspec `admin-agent-type-page`, "The screen has a functions tab"). Read-only.
 */
export const adminGetAgentTypeFunctions: RequestHandler = (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  res.json(describeAgentTypeFunctions(agentType));
};

/**
 * GET /api/admin/agent-types/:agentType/checks — the code checks of the model
 * answers of one agent type, a group per stage: what each check checks, the
 * tools it applies to, what happens when it fails, and the code of its file
 * (openspec `admin-agent-type-page`, "The screen has a code checks tab"). Read-only.
 */
export const adminGetAgentTypeChecks: RequestHandler = (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  res.json(describeAgentTypeChecks(agentType));
};

/**
 * GET /api/admin/agent-types/:agentType/tools — the tools of the planner of one
 * agent type, in the order the request carries them: what each does, its
 * description and parameters as the model receives them, its code checks and
 * the places of the instructions that name it (openspec
 * `admin-agent-type-page`, "The screen has a tools tab"). Read-only.
 */
export const adminGetAgentTypeTools: RequestHandler = (req, res) => {
  const tools = describeAgentTypeTools(String(req.params.agentType));
  if (!tools) {
    res.status(404).json({ error: 'Agent type not found.' });
    return;
  }
  res.json(tools);
};

export const adminEnableAgent: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  const parsed = AgentEnableSchema.safeParse(req.body);
  if (!parsed.success || !knownAgentTypes().has(parsed.data.agentType)) {
    res.status(400).json({ error: 'Unknown agent type.' });
    return;
  }
  if (!userId.success || !(await users.getById(userId.data))) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const agentType = parsed.data.agentType;
  const existing = await agentInstances.getByTypeForUser(userId.data, agentType);
  const typeDef = getAgentType(agentType);
  const emailCapable = Boolean(typeDef.emailSuffix);
  const hasEmail = existing ? Boolean(await agentMailboxes.getByInstanceId(existing.id)) : false;

  // Year-scoped agents activate with a tax year, same deliberate-choice rule as
  // the address: the first activation must carry one; a re-enable keeps the
  // stored year unless the modal sent a new one.
  if (typeDef.collectsTaxYear && parsed.data.taxYear == null && existing?.tax_year == null) {
    res.status(400).json({ error: 'A tax year is required to activate this agent.' });
    return;
  }

  let localPart: string | null = null;
  if (emailCapable && !hasEmail) {
    if (!parsed.data.emailLocalPart?.trim()) {
      res.status(400).json({ error: 'An email address is required to activate this agent.' });
      return;
    }
    const result = parseInstanceLocalPart(parsed.data.emailLocalPart);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    localPart = result.localPart;
  }

  const instance = await agentInstances.enableInstance(userId.data, agentType);
  if (typeDef.collectsTaxYear && parsed.data.taxYear != null && parsed.data.taxYear !== instance.tax_year) {
    await agentInstances.setTaxYear(instance.id, parsed.data.taxYear);
  }
  if (localPart) {
    try {
      await agentMailboxes.insertForInstance({
        userId: userId.data,
        agentInstanceId: instance.id,
        localPart,
        emailAddress: `${localPart}@${env.AGENT_EMAIL_DOMAIN}`,
      });
    } catch (err) {
      // Activation is email-gated: if the address can't be created, don't
      // leave a freshly enabled agent running address-less.
      if (!existing?.enabled) await agentInstances.disableInstance(userId.data, agentType);
      // 23505 = unique_violation: the address is another mailbox or instance address.
      if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
        res.status(409).json({ error: 'That address is already taken.' });
        return;
      }
      throw err;
    }
  }
  logger.info('agent enabled', {
    adminUserId: req.realUserId,
    userId: userId.data,
    agentType: instance.agent_type,
    emailAddress: localPart ? `${localPart}@${env.AGENT_EMAIL_DOMAIN}` : undefined,
    taxYear: parsed.data.taxYear,
  });
  res.status(201).json({ agent: { id: instance.id, agentType: instance.agent_type, name: instance.name, enabled: instance.enabled } });
};

/**
 * DELETE /api/admin/accountants/:userId/agents/:agentType — disable (never
 * delete: clients cascade off the instance row, so deleting would destroy the
 * agent's client data; disabling keeps everything for a later re-enable).
 */
export const adminDisableAgent: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  const agentType = req.params.agentType;
  const instance = userId.success && agentType ? await agentInstances.disableInstance(userId.data, agentType) : null;
  if (!instance) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  logger.info('agent disabled', { adminUserId: req.realUserId, userId: userId.success ? userId.data : null, agentType });
  res.json({ ok: true });
};

const AgentEmailSchema = z.object({ agentInstanceId: z.string().uuid(), localPart: z.string() }).strict();

/**
 * POST /api/admin/agent-emails — set or change an agent instance's sender
 * address. Changing re-addresses the existing row, so mail sent to the OLD
 * address stops routing (inbound is exact-match) — the admin UI warns before
 * calling this on an assigned agent.
 */
export const adminSetAgentEmail: RequestHandler = async (req, res) => {
  const parsed = AgentEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { agentInstanceId, localPart }.' });
    return;
  }
  const instance = await agentInstances.getById(parsed.data.agentInstanceId);
  if (!instance) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  // IfKnown: a retired type's instance row may still exist — treat it like a
  // type that doesn't email clients instead of throwing.
  if (!getAgentTypeIfKnown(instance.agent_type)?.emailSuffix) {
    res.status(400).json({ error: 'This agent type does not email clients.' });
    return;
  }

  const result = parseInstanceLocalPart(parsed.data.localPart);
  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  const { localPart } = result;

  const emailAddress = `${localPart}@${env.AGENT_EMAIL_DOMAIN}`;
  try {
    const existing = await agentMailboxes.getByInstanceId(instance.id);
    const row = existing
      ? await agentMailboxes.updateForInstance({ agentInstanceId: instance.id, localPart, emailAddress })
      : await agentMailboxes.insertForInstance({
          userId: instance.user_id,
          agentInstanceId: instance.id,
          localPart,
          emailAddress,
        });
    logger.info('agent email address set', {
      adminUserId: req.realUserId,
      instanceId: instance.id,
      emailAddress,
      previous: existing?.email_address ?? null,
    });
    res.json({ emailAddress: row?.email_address ?? emailAddress });
  } catch (err) {
    // 23505 = unique_violation: the address is another mailbox or instance address.
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      res.status(409).json({ error: 'That address is already taken.' });
      return;
    }
    throw err;
  }
};

const AgentTaxYearSchema = z.object({ agentInstanceId: z.string().uuid(), taxYear: TaxYearSchema }).strict();

/**
 * POST /api/admin/agent-tax-year — set or change the tax year a year-scoped
 * agent instance collects documents for. Takes effect on the next planning
 * cycle / fetch session; already-created document_fetch_sessions keep their year.
 */
export const adminSetAgentTaxYear: RequestHandler = async (req, res) => {
  const parsed = AgentTaxYearSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { agentInstanceId, taxYear }.' });
    return;
  }
  const instance = await agentInstances.getById(parsed.data.agentInstanceId);
  if (!instance) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  // IfKnown: a retired type's instance row may still exist.
  if (!getAgentTypeIfKnown(instance.agent_type)?.collectsTaxYear) {
    res.status(400).json({ error: 'This agent type is not scoped to a tax year.' });
    return;
  }
  const updated = await agentInstances.setTaxYear(instance.id, parsed.data.taxYear);
  logger.info('agent tax year set', {
    adminUserId: req.realUserId,
    instanceId: instance.id,
    taxYear: parsed.data.taxYear,
    previous: instance.tax_year,
  });
  res.json({ taxYear: updated?.tax_year ?? parsed.data.taxYear });
};

const AgentCollectionWindowSchema = z
  .object({ agentInstanceId: z.string().uuid(), days: z.number().int().min(1).max(365) })
  .strict();

/**
 * POST /api/admin/agent-collection-window — set how many days the agent
 * chases a client after its first delivered message (openspec
 * `collection-window`). Applies to clients whose first message is delivered
 * from now on; clients that already carry a due date keep it.
 */
export const adminSetAgentCollectionWindow: RequestHandler = async (req, res) => {
  const parsed = AgentCollectionWindowSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { agentInstanceId, days } with days between 1 and 365.' });
    return;
  }
  const instance = await agentInstances.getById(parsed.data.agentInstanceId);
  if (!instance) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  if (!getAgentTypeIfKnown(instance.agent_type)?.onFirstContact) {
    res.status(400).json({ error: 'This agent type has no collection window.' });
    return;
  }
  const updated = await agentInstances.setCollectionWindowDays(instance.id, parsed.data.days);
  logger.info('agent collection window set', {
    adminUserId: req.realUserId,
    instanceId: instance.id,
    days: parsed.data.days,
    previous: instance.collection_window_days,
  });
  res.json({ days: updated?.collection_window_days ?? parsed.data.days });
};

const AgentFirstMessageApprovalSchema = z.object({ agentInstanceId: z.string().uuid(), on: z.boolean() }).strict();

/**
 * POST /api/admin/agent-first-message-approval — whether a manual-kickoff
 * instance enrolls its clients paused with a held first message (on, the
 * default) or running with the first message queued (off); openspec
 * `first-message-approval`. Applies to clients enrolled from now on; clients
 * already holding a draft keep holding it.
 */
export const adminSetAgentFirstMessageApproval: RequestHandler = async (req, res) => {
  const parsed = AgentFirstMessageApprovalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { agentInstanceId, on }.' });
    return;
  }
  const instance = await agentInstances.getById(parsed.data.agentInstanceId);
  if (!instance) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  if (getAgentTypeIfKnown(instance.agent_type)?.manualKickoff !== true) {
    res.status(400).json({ error: 'This agent type has no first-message approval setting.' });
    return;
  }
  const updated = await agentInstances.setFirstMessageApproval(instance.id, parsed.data.on);
  logger.info('agent first-message approval set', {
    adminUserId: req.realUserId,
    instanceId: instance.id,
    on: parsed.data.on,
    previous: instance.first_message_approval,
  });
  res.json({ on: updated?.first_message_approval ?? parsed.data.on });
};

/** POST /api/admin/impersonate — start viewing the given accountant's dashboard. */
export const startImpersonation: RequestHandler = async (req, res) => {
  const parsed = ImpersonateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user id.' });
    return;
  }
  if (parsed.data.userId === req.realUserId) {
    res.status(400).json({ error: 'You are already signed in as this user.' });
    return;
  }
  const target = await users.getById(parsed.data.userId);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.is_admin) {
    res.status(403).json({ error: 'Admin accounts cannot be impersonated.' });
    return;
  }
  setImpersonationCookie(res, req.realUserId!, target.id);
  logger.info('impersonation started', { adminUserId: req.realUserId, targetUserId: target.id, targetEmail: target.email });
  res.json({ ok: true });
};

/** POST /api/admin/impersonate/stop — return to the admin's own dashboard. */
export const stopImpersonation: RequestHandler = async (req, res) => {
  clearImpersonationCookie(res);
  logger.info('impersonation stopped', { adminUserId: req.realUserId, targetUserId: req.userId });
  res.json({ ok: true });
};

/**
 * GET /api/admin/llm-outage — the open provider outage holds (openspec
 * `llm-provider-outage`) and how many clients wait on them; the admin bar.
 */
export const adminGetLlmOutage: RequestHandler = async (_req, res) => {
  const [holds, clientsWaiting, accountantKeyHolds] = await Promise.all([getHoldsFresh(), clients.countOutageHeld(), accountantKeys.listKeyHeldAccountants()]);
  // accountantKeyHolds: accountants whose dedicated Anthropic keys are all set aside (openspec `accountant-anthropic-key`).
  res.json({ holds, clientsWaiting, accountantKeyHolds });
};

/** POST /api/admin/llm-outage/probe — "retry now": probe every held provider, recover the ones that answer. */
export const adminProbeLlmOutage: RequestHandler = async (req, res) => {
  const outcomes = await probeAllHolds();
  logger.warn('provider outage probe run by an admin', { adminUserId: req.realUserId, outcomes: outcomes.map((o) => `${o.provider}:${o.result}`) });
  const [holds, clientsWaiting, accountantKeyHolds] = await Promise.all([getHoldsFresh(), clients.countOutageHeld(), accountantKeys.listKeyHeldAccountants()]);
  res.json({ outcomes, holds, clientsWaiting, accountantKeyHolds });
};

/** GET /api/admin/kill-switch — is the platform-wide emergency stop on. */
export const adminGetKillSwitch: RequestHandler = async (_req, res) => {
  res.json(await getKillSwitchState());
};

/** PUT /api/admin/kill-switch — flip the org-wide off switch for every agent at once. */
export const adminSetKillSwitch: RequestHandler = async (req, res) => {
  const parsed = KillSwitchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { on: boolean }.' });
    return;
  }
  await setKillSwitch(parsed.data.on);
  logger.warn('platform kill switch changed', { adminUserId: req.realUserId, on: parsed.data.on });
  res.json(await getKillSwitchState());
};

/**
 * GET /api/admin/model — the platform-wide model: the one a stage of an agent
 * type runs on when the admin picked none for it (openspec
 * `agent-type-model-settings`). The models per stage live under the agent type.
 */
export const adminGetModel: RequestHandler = async (_req, res) => {
  res.json({ ...(await getGeminiModelState()), options: availableModelOptions() });
};

/** The stages and saved models of one agent type, as the models tab of its screen shows them. */
async function agentTypeModelsResponse(agentType: string) {
  const [state, purposes, backups, cacheTtl] = await Promise.all([
    getGeminiModelState(),
    getPurposeModels(agentType),
    getPurposeBackupModels(agentType),
    getAnthropicCacheTtl(agentType),
  ]);
  const stages = llmStagesOfAgentType(agentType);
  // A backup that shares the primary's provider is unusable (resolveBackupModel ignores it) — shown as none.
  const effective = (p: LlmCallPurpose) => purposes[p] ?? state.model;
  return {
    agentType,
    /** The platform-wide model: what a stage with no pick runs on. */
    defaultModel: state.model,
    stages: stages.map((p) => ({
      purpose: p,
      model: purposes[p],
      backup: backups[p] && !backupConflict(effective(p), backups[p]!) ? backups[p] : null,
    })),
    options: availableModelOptions(),
    // The Anthropic prompt-cache lifetime of this agent type; the picker shows only when Anthropic can be called.
    cacheTtl,
    anthropicAvailable: Boolean(env.ANTHROPIC_API_KEY),
  };
}

/** The agent type a models route names, or null after answering 404 (an unknown type has no models). */
function knownAgentTypeOr404(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]): string | null {
  const agentType = String(req.params.agentType);
  if (getAgentTypeIfKnown(agentType)) return agentType;
  res.status(404).json({ error: 'Agent type not found.' });
  return null;
}

/**
 * GET /api/admin/agent-types/:agentType/models — the stages this agent type
 * runs, each with its model (null = follows the platform-wide model) and its
 * backup, the pickable options and the cache lifetime.
 */
export const adminGetAgentTypeModels: RequestHandler = async (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  res.json(await agentTypeModelsResponse(agentType));
};

/** The judge tab of one agent type: its saved mode, and the models its `message_judge` stage resolves to. */
async function agentTypeJudgeResponse(agentType: string) {
  const [mode, models] = await Promise.all([getMessageJudgeMode(agentType), agentTypeModelsResponse(agentType)]);
  const stage = models.stages.find((s) => s.purpose === 'message_judge');
  return describeAgentTypeJudge(agentType, mode, { model: stage?.model ?? models.defaultModel, backupModel: stage?.backup ?? null });
}

/**
 * GET /api/admin/agent-types/:agentType/judge — the message judge of one agent
 * type: its mode (off, record only, blocking), the model it runs on, and the
 * judgments with their Hebrew texts and their questions (openspec
 * `admin-agent-type-page`, "The screen has a judge tab").
 */
export const adminGetAgentTypeJudge: RequestHandler = async (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  res.json(await agentTypeJudgeResponse(agentType));
};

const JudgeModeSchema = z.object({ mode: z.enum(JUDGE_MODES) }).strict();

/**
 * PUT /api/admin/agent-types/:agentType/judge — the mode of the message judge
 * of this agent type (openspec `message-judge`, "Each agent type has a judge
 * mode"). Applies to every accountant and client of this agent type and to no
 * other, from the next planner run, no restart. Any other value is refused.
 */
export const adminSetAgentTypeJudgeMode: RequestHandler = async (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  const parsed = JudgeModeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'The judge mode must be off, record_only or blocking.' });
    return;
  }
  await saveMessageJudgeMode(agentType, parsed.data.mode);
  logger.info('message judge mode changed', { adminUserId: req.realUserId, agentType, mode: parsed.data.mode });
  res.json(await agentTypeJudgeResponse(agentType));
};

const CacheTtlSchema = z.object({ cacheTtl: z.enum(CACHE_TTL_OPTIONS) }).strict();

/**
 * PUT /api/admin/agent-types/:agentType/models/cache-ttl: the lifetime the
 * Anthropic requests of this agent type ask the prompt cache for, '5m' or
 * '1h'. Applies from the next Anthropic call, no restart. Any other value is
 * refused.
 */
export const adminSetAgentTypeCacheTtl: RequestHandler = async (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  const parsed = CacheTtlSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'The cache lifetime must be 5m or 1h.' });
    return;
  }
  await saveAnthropicCacheTtl(agentType, parsed.data.cacheTtl);
  logger.info('anthropic cache lifetime changed', { adminUserId: req.realUserId, agentType, cacheTtl: parsed.data.cacheTtl });
  res.json(await agentTypeModelsResponse(agentType));
};

/** The error the model routes answer when a primary and a backup would share a provider (openspec `llm-model-settings`). */
const sameProviderError = (purpose: LlmCallPurpose) =>
  `The backup of ${purpose} must be from a different provider than its model.`;

/**
 * Among `purposes` of one agent type, the first stage whose stored backup
 * shares a provider with `primary` — the model about to become that stage's
 * primary. Null when the change is free of conflicts.
 */
async function backupConflictingStage(agentType: string, primary: string, purposes: readonly LlmCallPurpose[]): Promise<LlmCallPurpose | null> {
  const backups = await getPurposeBackupModels(agentType);
  return purposes.find((p) => backups[p] !== null && backupConflict(primary, backups[p]!)) ?? null;
}

/** The body of a per-stage save, or null after answering 400: a known model and a stage this agent type runs. */
function parsePurposeModel(agentType: string, req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) {
  const parsed = PurposeModelSchema.safeParse(req.body);
  const ok =
    parsed.success &&
    (parsed.data.model === null || availableModelOptions().includes(parsed.data.model)) &&
    llmStagesOfAgentType(agentType).includes(parsed.data.purpose);
  if (!ok) {
    res.status(400).json({ error: 'Unknown model or call type.' });
    return null;
  }
  return parsed.data;
}

/**
 * PUT /api/admin/agent-types/:agentType/models/purpose — pin one stage of this
 * agent type to a model, or with model: null let it follow the platform-wide
 * model again. Applies to every accountant and client of this agent type and
 * to no other. Refused when the new primary would share a provider with the
 * stage's backup (the admin changes or clears the backup first).
 */
export const adminSetAgentTypePurposeModel: RequestHandler = async (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  const data = parsePurposeModel(agentType, req, res);
  if (!data) return;
  // With model: null the stage follows the platform-wide model, so that is the primary to check.
  const nextPrimary = data.model ?? (await getGeminiModelState()).model;
  if (await backupConflictingStage(agentType, nextPrimary, [data.purpose])) {
    res.status(400).json({ error: sameProviderError(data.purpose) });
    return;
  }
  await savePurposeModel(agentType, data.purpose, data.model);
  logger.info('llm per-call model changed', { adminUserId: req.realUserId, agentType, ...data });
  res.json(await agentTypeModelsResponse(agentType));
};

/**
 * PUT /api/admin/agent-types/:agentType/models/purpose/backup — set the backup
 * model of one stage of this agent type, the one that takes the call when the
 * primary does not answer, or with model: null clear it. The backup must be
 * from another provider than the stage's effective primary (openspec
 * `llm-model-settings`).
 */
export const adminSetAgentTypePurposeBackupModel: RequestHandler = async (req, res) => {
  const agentType = knownAgentTypeOr404(req, res);
  if (!agentType) return;
  const data = parsePurposeModel(agentType, req, res);
  if (!data) return;
  if (data.model !== null && backupConflict(await getGeminiModel(data.purpose, agentType), data.model)) {
    res.status(400).json({ error: sameProviderError(data.purpose) });
    return;
  }
  await savePurposeBackupModel(agentType, data.purpose, data.model);
  logger.info('llm per-call backup model changed', { adminUserId: req.realUserId, agentType, ...data });
  res.json(await agentTypeModelsResponse(agentType));
};

const BudgetSchema = z
  .object({
    platformDailyUsd: z.number().min(0).max(100_000),
    instanceDailyUsd: z.number().min(0).max(100_000),
  })
  .strict();

/** GET /api/admin/llm-budget — the daily spend ceilings and today's priced spend. */
export const adminGetLlmBudget: RequestHandler = async (_req, res) => {
  res.json(await getBudgetState());
};

/** PUT /api/admin/llm-budget — set the ceilings (0 = unlimited). Every further call is refused once one is reached. */
export const adminSetLlmBudget: RequestHandler = async (req, res) => {
  const parsed = BudgetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Budgets must be non-negative USD amounts.' });
    return;
  }
  await saveBudgetSettings(parsed.data);
  logger.info('llm budget changed', { adminUserId: req.realUserId, ...parsed.data });
  res.json(await getBudgetState());
};

const MessageTimingSchema = z
  .object({
    quietSeconds: z.number().int().min(0).max(7 * 24 * 3600),
    maxWaitSeconds: z.number().int().min(0).max(7 * 24 * 3600),
    afterSendDelaySeconds: z.number().int().min(0).max(7 * 24 * 3600),
  })
  .strict();

/** GET /api/admin/message-timing — the effective waits of the conversation (openspec `admin-timing-settings`). */
export const adminGetMessageTiming: RequestHandler = async (_req, res) => {
  res.json(await getMessageTiming());
};

/** PUT /api/admin/message-timing — save the three waits; applies from the next decision, no restart. */
export const adminSetMessageTiming: RequestHandler = async (req, res) => {
  const parsed = MessageTimingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Every value must be a whole number of seconds.' });
    return;
  }
  try {
    await saveMessageTiming(parsed.data);
  } catch (err) {
    if (err instanceof MessageTimingError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }
  logger.info('message timing changed', { adminUserId: req.realUserId, ...parsed.data });
  res.json(await getMessageTiming());
};

/**
 * GET /api/admin/tied-rows-repair — the last or running repair of rows that
 * have a file attached and were never checked, and how many rows of how many
 * clients a press would check now (openspec `tied-rows-repair`).
 */
export const adminGetTiedRowsRepair: RequestHandler = async (_req, res) => {
  res.json(await tiedRowsRepairStatus());
};

const TIED_ROWS_REPAIR_REFUSALS: Record<RepairStartRefusal, string> = {
  kill_switch: 'The platform kill switch is on.',
  already_running: 'A repair is already running.',
  nothing_to_check: 'No row has an attached file that was never checked.',
};

/**
 * POST /api/admin/tied-rows-repair — start the repair. It answers at once
 * (202) and the walk continues in the background; no planner run follows it
 * and no client is messaged. Refused (409) while the kill switch is on, while
 * a repair is running, and when there is nothing to check.
 */
export const adminStartTiedRowsRepair: RequestHandler = async (req, res) => {
  const admin = await users.getById(req.realUserId!);
  const started = await startTiedRowsRepair({ id: req.realUserId!, name: admin?.name ?? admin?.email ?? req.realUserId! });
  if (!started.ok) {
    res.status(409).json({ error: TIED_ROWS_REPAIR_REFUSALS[started.reason], code: started.reason });
    return;
  }
  res.status(202).json(await tiedRowsRepairStatus());
};

/** PUT /api/admin/model — switch every LLM call, for every accountant and client, to this model. */
export const adminSetModel: RequestHandler = async (req, res) => {
  const parsed = ModelSchema.safeParse(req.body);
  // A known-but-unavailable model (GPT without OPENAI_API_KEY) is rejected the
  // same way as an unknown one — it was never offered in the options list.
  if (!parsed.success || !availableModelOptions().includes(parsed.data.model)) {
    res.status(400).json({ error: 'Unknown model.' });
    return;
  }
  // The platform-wide model is the primary of every stage, of every agent type,
  // without its own; none of their backups may share its provider.
  for (const type of listAgentTypes()) {
    const overrides = await getPurposeModels(type.id);
    const following = llmStagesOfAgentType(type.id).filter((p) => overrides[p] === null);
    const conflicting = await backupConflictingStage(type.id, parsed.data.model, following);
    if (conflicting) {
      res.status(400).json({ error: sameProviderError(conflicting) });
      return;
    }
  }
  await saveGeminiModel(parsed.data.model);
  logger.info('llm model changed', { adminUserId: req.realUserId, model: parsed.data.model });
  res.json({ ...(await getGeminiModelState()), options: availableModelOptions() });
};

const AuditQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(7),
  limit: z.coerce.number().int().min(1).max(2000).default(500),
});

/**
 * GET /api/admin/audit-events?days=N&limit=M — the newest audit rows of the
 * last N days. Raw cube, one endpoint: the audit page filters/groups
 * client-side, like the LLM-usage page.
 */
export const adminAuditEvents: RequestHandler = async (req, res) => {
  const parsed = AuditQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid range.' });
    return;
  }
  const since = new Date(Date.now() - parsed.data.days * 86_400_000);
  const rows = await auditEvents.listSince(since, parsed.data.limit);
  res.json({
    events: rows.map((r) => ({
      id: r.id,
      occurredAt: r.occurred_at,
      actorType: r.actor_type,
      actorEmail: r.actor_email,
      agentInstanceId: r.agent_instance_id,
      agentType: r.agent_type,
      instanceName: r.instance_name,
      clientId: r.client_id,
      clientName: r.client_name,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      severity: r.severity,
      suspectedInjection: r.suspected_injection,
      detail: r.detail,
    })),
  });
};

function alertJson(a: anomalyAlerts.AnomalyAlertRow) {
  return {
    id: a.id,
    createdAt: a.created_at,
    rule: a.rule,
    scopeKey: a.scope_key,
    severity: a.severity,
    title: a.title,
    detail: a.detail,
    status: a.status,
    notifiedAt: a.notified_at,
    ackedAt: a.acked_at,
  };
}

/** GET /api/admin/alerts — recent (30d) + all still-open anomaly alerts, and the open count for the dashboard badge. */
export const adminListAlerts: RequestHandler = async (_req, res) => {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [alerts, openCount] = await Promise.all([anomalyAlerts.listSince(since), anomalyAlerts.countOpen()]);
  res.json({ alerts: alerts.map(alertJson), openCount });
};

/** POST /api/admin/alerts/:id/ack — mark an open alert as seen/handled. */
export const adminAckAlert: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const alert = id.success ? await anomalyAlerts.ack(id.data, req.realUserId!) : null;
  if (!alert) {
    res.status(404).json({ error: 'Alert not found or already acknowledged.' });
    return;
  }
  res.json({ alert: alertJson(alert) });
};

/** GET /api/admin/whitelist — every whitelisted email, newest first. */
export const adminListWhitelist: RequestHandler = async (_req, res) => {
  const entries = await whitelist.listAll();
  res.json({
    entries: entries.map((e) => ({
      email: e.email,
      name: e.name,
      hebrewName: e.hebrew_name,
      signedUp: e.signed_up,
      createdAt: e.created_at,
    })),
  });
};

/** POST /api/admin/whitelist — grant a paying accountant access by email. */
export const adminAddToWhitelist: RequestHandler = async (req, res) => {
  const parsed = WhitelistAddSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  if (await users.isAdminEmailInDb(email)) {
    res.status(400).json({ error: 'Admin accounts already have access.' });
    return;
  }
  const entry = await whitelist.add(email, parsed.data.name ?? null, parsed.data.hebrewName ?? null);
  if (!entry) {
    res.status(409).json({ error: 'This email is already whitelisted.' });
    return;
  }
  // Activation creates the account right away (an invited row — no Google
  // identity until first sign-in claims it), so the admin can configure the
  // accountant's agents, addresses and WhatsApp numbers before they ever log in.
  const invited = await users.createInvited(email, parsed.data.name ?? null);
  logger.info('whitelist entry added', { adminUserId: req.realUserId, email, invitedUserId: invited?.id });
  res.status(201).json({
    entry: { email: entry.email, name: entry.name, hebrewName: entry.hebrew_name, createdAt: entry.created_at },
  });
};

/**
 * PATCH /api/admin/whitelist/:email — set the Hebrew name agents sign with.
 * Lives on the whitelist entry, so it can be edited before first sign-in and
 * survives the Google profile re-sync.
 */
export const adminSetWhitelistHebrewName: RequestHandler = async (req, res) => {
  const email = z.string().email().safeParse(req.params.email);
  const parsed = WhitelistHebrewNameSchema.safeParse(req.body);
  if (!email.success || !parsed.success) {
    res.status(400).json({ error: 'Enter a valid Hebrew name.' });
    return;
  }
  if (!(await whitelist.setHebrewName(email.data, parsed.data.hebrewName))) {
    res.status(404).json({ error: 'Email not found in the whitelist.' });
    return;
  }
  logger.info('whitelist hebrew name set', { adminUserId: req.realUserId, email: email.data.toLowerCase() });
  res.json({ ok: true });
};

const AdminGrantSchema = z.object({ email: z.string().email().max(320) }).strict();

/** GET /api/admin/admins — everyone with admin access, oldest first. */
export const adminListAdmins: RequestHandler = async (_req, res) => {
  const admins = await users.listAdmins();
  res.json({
    admins: admins.map((a) => ({ id: a.id, email: a.email, name: a.name, createdAt: a.created_at })),
  });
};

/**
 * POST /api/admin/admins — grant admin access to an existing account by email.
 * The account must have signed in at least once (there is no invite flow);
 * granting an unknown email would otherwise hand admin power to whoever
 * registers it later.
 */
export const adminGrantAdmin: RequestHandler = async (req, res) => {
  const parsed = AdminGrantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  if (await users.isAdminEmailInDb(email)) {
    res.status(409).json({ error: 'This account is already an admin.' });
    return;
  }
  const user = await users.setAdminByEmail(email, true);
  if (!user) {
    res.status(404).json({ error: 'No account with this email — they must sign in once first.' });
    return;
  }
  logger.warn('admin access granted', { adminUserId: req.realUserId, targetUserId: user.id, targetEmail: user.email });
  res.status(201).json({ admin: { id: user.id, email: user.email, name: user.name, createdAt: user.created_at } });
};

/**
 * DELETE /api/admin/accountants/:userId — permanently delete an accountant's
 * account. FK cascades take everything they own: agent instances (whole-account
 * deletion is the one sanctioned way an agent_instances row dies — "disable,
 * don't delete" applies to live accounts), clients, conversations, documents,
 * tokens. The whitelist entry goes with it, so the person disappears from the
 * roster entirely; re-adding the email issues a fresh invite.
 */
export const adminDeleteAccountant: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  if (!userId.success) {
    res.status(404).json({ error: 'Accountant not found.' });
    return;
  }
  const target = await users.getById(userId.data);
  if (!target) {
    res.status(404).json({ error: 'Accountant not found.' });
    return;
  }
  if (target.is_admin) {
    res.status(400).json({ error: 'Cannot delete an admin account — revoke admin access first.' });
    return;
  }
  // Their WhatsApp numbers survive the cascade (still owned on Twilio) and
  // return to the available pool — rename them so the pool doesn't keep
  // showing the deleted account's agent labels.
  const senders = await waSenders.listForUser(userId.data);
  await users.deleteById(userId.data);
  await whitelist.remove(target.email.toLowerCase());
  for (const sender of senders) await markNumberAsPooled(sender.phone_number);
  logger.warn('accountant account deleted', { adminUserId: req.realUserId, targetUserId: target.id, targetEmail: target.email });
  res.json({ ok: true });
};

/** DELETE /api/admin/admins/:userId — revoke admin access; never your own, never the last admin's. */
export const adminRevokeAdmin: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  if (!userId.success) {
    res.status(404).json({ error: 'Admin not found.' });
    return;
  }
  if (userId.data === req.realUserId) {
    res.status(400).json({ error: 'You cannot revoke your own admin access.' });
    return;
  }
  const target = await users.getById(userId.data);
  if (!target || !target.is_admin) {
    res.status(404).json({ error: 'Admin not found.' });
    return;
  }
  if ((await users.countAdmins()) <= 1) {
    res.status(409).json({ error: 'Cannot remove the last admin.' });
    return;
  }
  await users.setAdminById(userId.data, false);
  logger.warn('admin access revoked', { adminUserId: req.realUserId, targetUserId: target.id, targetEmail: target.email });
  res.json({ ok: true });
};

/** DELETE /api/admin/whitelist/:email — revoke access; takes effect on their next request. */
export const adminRemoveFromWhitelist: RequestHandler = async (req, res) => {
  const email = z.string().email().safeParse(req.params.email);
  if (!email.success || !(await whitelist.remove(email.data))) {
    res.status(404).json({ error: 'Email not found in the whitelist.' });
    return;
  }
  logger.info('whitelist entry removed', { adminUserId: req.realUserId, email: email.data.toLowerCase() });
  res.json({ ok: true });
};

/**
 * GET /api/admin/site-access — the site-access screen (openspec
 * `admin-site-access`): every monitored site × product with its built badge,
 * access counts, health and last access, derived from document_fetch_sessions.
 */
export const adminSiteAccess: RequestHandler = async (_req, res) => {
  res.json(await loadSiteAccessReport());
};

const SiteRouteSchema = z.object({ route: z.enum(['proxy', 'direct']) }).strict();

const SITE_ROUTE_REFUSALS = {
  unknown_provider: 'Unknown site.',
  no_proxy: 'No proxy is configured for this site.',
} as const;

/**
 * PUT /api/admin/site-access/routes/:provider — the outbound route of one
 * site's website fetch, through the proxy or directly (openspec
 * `admin-fetch-proxy-toggle`). Applies from that site's next login; a refused
 * change leaves the stored choice as it was.
 */
export const adminSetSiteRoute: RequestHandler = async (req, res) => {
  const provider = z.string().min(1).max(60).safeParse(req.params.provider);
  const parsed = SiteRouteSchema.safeParse(req.body);
  if (!provider.success || !parsed.success) {
    res.status(400).json({ error: 'The route must be "proxy" or "direct".' });
    return;
  }
  const saved = await saveSiteRoute(provider.data, parsed.data.route);
  if (!saved.ok) {
    res.status(400).json({ error: SITE_ROUTE_REFUSALS[saved.refusal] });
    return;
  }
  logger.info('fetch route changed', { adminUserId: req.realUserId, provider: provider.data, route: parsed.data.route });
  res.json({ routes: saved.routes });
};
