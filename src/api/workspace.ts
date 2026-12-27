import { profileFor } from '../agents/shared/collectorProfile.js';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import * as clients from '../db/queries/clients.js';
import * as clientDocuments from '../db/queries/clientDocuments.js';
import * as dashboard from '../db/queries/dashboard.js';
import * as clientFiles from '../db/queries/clientFiles.js';
import * as messages from '../db/queries/messages.js';
import * as llmCalls from '../db/queries/llmCalls.js';
import * as agentMailboxes from '../db/queries/agentMailboxes.js';
import * as waSenders from '../db/queries/waSenders.js';
import { normalizeE164 } from '../util/phone.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import * as teamQuestions from '../db/queries/teamQuestions.js';
import * as users from '../db/queries/users.js';
import { withClientLock } from '../db/withClientLock.js';
import {
  onClientUpdated,
  onInstanceClientsUpdated,
  publishClientUpdated,
  publishInstanceClientsUpdated,
} from '../events/clientEvents.js';
import { pauseFutureMessage } from '../orchestration/pauseFutureMessage.js';
import { removeFutureMessage } from '../orchestration/removeFutureMessage.js';
import { queuedReplanUntil } from '../orchestration/requestReplan.js';
import { resumeFutureMessage } from '../orchestration/resumeFutureMessage.js';
import { retryFailedSend } from '../orchestration/retryFailedSend.js';
import { sendFutureMessageNow } from '../orchestration/sendFutureMessageNow.js';
import { reviewWaitState } from '../orchestration/reviewWait.js';
import { setFutureMessage } from '../orchestration/setFutureMessage.js';
import { isHeldFirstMessageClient } from '../orchestration/heldFirstMessage.js';
import { getAgentType, listAgentTypes } from '../agents/registry.js';
import { syncMondayDocumentsStatus } from '../agents/shared/mondayStatusSync.js';
import { resolveSenderMailbox } from '../agents/instanceEmail.js';
import { capitalClientTaxYear, defaultTaxYear } from '../agents/shared/taxYear.js';
import { applyFormIntake, type FormAnswer } from '../agents/declarationOfCapital/formIntake.js';
import { logger } from '../util/logger.js';
import { recordAudit } from '../audit/audit.js';
import { draftFirstMessage } from './draftFirstMessage.js';
import { streamFile } from './fileStream.js';
import { streamFilesZip, zipDownloadName, zipEntriesFor } from './filesZip.js';
import { downloadBlob } from '../storage/blob.js';
import { DueDateSchema } from './schemas.js';
import { attachOpenTeamQuestion, attachRosterCost, toTeamQuestion, toWorkspaceClient, toWorkspaceMessage } from './workspaceSerialize.js';
import { canSeeDeleted, clientScope, isViewingAs } from './viewAs.js';
import { can } from './permissions/access.js';
import { clientFor, partFor } from './permissions/workspaceReplies.js';
import { accountantName } from '../agents/declarationOfCapital/teamQuestions.js';

/** Express 4 does not catch rejected async handlers; route errors through next() so they 500 instead of hanging. */
function wrap(handler: RequestHandler): RequestHandler {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

const ClientPatchSchema = z
  .object({
    name: z.string().min(1).optional(),
    occupation: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    company: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
  })
  .strict();

const WhatsAppToggleSchema = z
  .object({
    enabled: z.boolean(),
    /** Required when enabling unless the client already has a stored wa_phone. */
    phone: z.string().optional(),
  })
  .strict();

const PauseToggleSchema = z.object({ paused: z.boolean() }).strict();

/** Closing a team question (openspec `team-questions`): an answer (text required), or "handled outside" with an optional note. */
const CloseTeamQuestionSchema = z
  .object({
    how: z.enum(['answered', 'handled_outside']),
    text: z.string().max(5000).optional(),
  })
  .strict();

const DocumentCreateSchema = z
  .object({
    name: z.string().min(1).max(200),
    description: z.string().max(2000).nullable().optional(),
  })
  .strict();

const ClientCreateSchema = z
  .object({
    name: z.string().min(1),
    email: z.string().email(),
    // Optional; any usable number turns the WhatsApp channel on by default.
    phone: z.string().nullable().optional(),
    documents: z.array(DocumentCreateSchema).max(50).default([]),
    // Optional collection deadline; the agent paces its follow-ups toward it.
    dueDate: DueDateSchema.nullable().optional(),
  })
  .strict();

/** Postgres rejects non-UUID ids with an error (→ 500); pre-validate so they 404 like other misses. */
function uuidParam(value: string | undefined): string | null {
  return value && z.string().uuid().safeParse(value).success ? value : null;
}

/**
 * The agent workspace API: one agent instance's clients, files, conversation
 * and dashboard. Carries no auth of its own — it is mounted (via
 * resolveAgentInstance, which sets req.agentInstance) with the caller's auth
 * in front:
 *   - /api/agents/:agentId/*             (session cookie)
 *   - /api/monday/app/agents/:agentId/*  (monday sessionToken)
 */
export const workspaceRouter = Router();

// Slightly wider than the 8 Monday-based weeks the activity chart shows, so the
// oldest visible week is always fully covered regardless of timezone.
const ACTIVITY_WINDOW_DAYS = 70;

workspaceRouter.get(
  '/dashboard',
  wrap(async (req, res) => {
    const [clientSummaries, activity, filesTotal] = await Promise.all([
      dashboard.listClientSummariesForInstance(req.agentInstance!.id),
      dashboard.listMessageActivityForInstance(req.agentInstance!.id, ACTIVITY_WINDOW_DAYS),
      dashboard.countFilesForInstance(req.agentInstance!.id),
    ]);
    res.json({ clients: clientSummaries, activity, filesTotal });
  }),
);

// `?deleted=1` lists the instance's soft-deleted clients (openspec
// `soft-delete-clients`) — only for an admin viewing as the accountant; the
// accountant's own session gets 403, so deleted clients never reach them.
workspaceRouter.get(
  '/clients',
  wrap(async (req, res) => {
    if (req.query['deleted'] === '1') {
      if (!canSeeDeleted(req)) {
        res.status(403).json({ error: 'Deleted clients are visible to an administrator only.' });
        return;
      }
      res.json({ clients: await withRosterCost(req, await withOpenTeamQuestion((await clients.listDeletedForInstance(req.agentInstance!.id)).map(toWorkspaceClient))) });
      return;
    }
    // The admin's view-as also lists the admin's test clients (openspec `admin-test-client`).
    res.json({
      clients: await withRosterCost(req, await withOpenTeamQuestion((await clients.listForInstance(req.agentInstance!.id, { ...clientScope(req), order: 'lastMessage' })).map(toWorkspaceClient))),
    });
  }),
);

/** Every roster row carries its open team question, when one waits (openspec `team-questions`): the sidebar badge and the "for me" chip. */
async function withOpenTeamQuestion<T extends { id: string }>(rows: T[]) {
  return attachOpenTeamQuestion(rows, await teamQuestions.listOpenByClientIds(rows.map((r) => r.id)));
}

/**
 * Admin roster cost (openspec `admin-roster-cost`): only an admin's view-as
 * session gets each listed client's lifetime LLM spend; the accountant, a staff
 * viewer and the monday embed get the rows exactly as before.
 */
async function withRosterCost<T extends { id: string }>(req: Parameters<RequestHandler>[0], rows: T[]) {
  // A limited admin sees the cost and each client's details only with their permissions (openspec `granular-permissions`).
  const limited = rows.map((row) => clientFor(req, row));
  return attachRosterCost(limited, isViewingAs(req) && can(req, 'see.cost') ? await llmCalls.costByClient(rows.map((r) => r.id)) : null);
}

/**
 * The client a READ route shows: live, or — for an admin viewing as — also a
 * deleted one (read-only view). Write routes keep the plain live read, so
 * every change to a deleted client answers "not found".
 */
async function readableClient(req: Parameters<RequestHandler>[0], id: string | null) {
  return id ? clients.getByIdForInstance(id, req.agentInstance!.id, { includeDeleted: canSeeDeleted(req), ...clientScope(req) }) : null;
}

// SSE stream of "this instance's client roster changed" ticks (import scan, daily
// auto-enroll, add/delete from another tab, and a message sent or received — the
// list is ordered by the last message, openspec `client-list-order`), relayed from
// Redis pub/sub so changes made by the worker process arrive too. The events carry no data — the browser
// refetches the list — so a dropped connection loses nothing.
workspaceRouter.get(
  '/events',
  wrap(async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const unsubscribe = onInstanceClientsUpdated(req.agentInstance!.id, () => res.write('data: updated\n\n'));
    // Comment-only heartbeat so idle proxies (ngrok, Azure ingress) don't cut the stream.
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);
    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  }),
);

// This agent's dedicated sender address (read-only; admins assign it at
// activation or on the agent page — null for agent types that don't email
// clients or pre-mandatory-email instances that never got an address).
workspaceRouter.get(
  '/email-sender',
  wrap(async (req, res) => {
    const sender = await agentMailboxes.getByInstanceId(req.agentInstance!.id);
    res.json({ assigned: sender !== null, emailAddress: sender?.email_address ?? null });
  }),
);

// This agent's dedicated WhatsApp sender number (read-only; admins assign it).
workspaceRouter.get(
  '/wa-sender',
  wrap(async (req, res) => {
    const sender = await waSenders.getByInstanceId(req.agentInstance!.id);
    res.json({ assigned: sender !== null, phoneNumber: sender?.phone_number ?? null });
  }),
);

workspaceRouter.post(
  '/clients',
  wrap(async (req, res) => {
    const parsed = ClientCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid client fields.', details: parsed.error.flatten() });
      return;
    }
    const { name, email, phone, documents, dueDate } = parsed.data;

    // Email-capable agents can't take clients without a sender address —
    // the first email could never send. Admins assign the address.
    if (
      getAgentType(req.agentInstance!.agent_type).emailSuffix &&
      !(await resolveSenderMailbox(req.agentInstance!.id, req.userId!))
    ) {
      res.status(409).json({ error: 'This agent has no email address yet — an administrator must assign one.' });
      return;
    }
    // WhatsApp-only agents (declaration of capital) key clients by phone —
    // a client without a usable number could never be contacted. The UI hides
    // manual creation for these types; this guards direct API calls.
    if (getAgentType(req.agentInstance!.agent_type).whatsappOnly === true) {
      const waPhone = phone ? normalizeE164(phone) : null;
      if (!waPhone) {
        res.status(400).json({ error: 'This agent messages clients on WhatsApp only — a valid phone number is required.' });
        return;
      }
      if (await clients.getByWaPhoneForInstance(req.agentInstance!.id, waPhone)) {
        res.status(409).json({ error: 'A client with this phone number already exists.' });
        return;
      }
    }
    if (await clients.getByEmailAddressForInstance(req.agentInstance!.id, email)) {
      res.status(409).json({ error: 'A client with this email already exists.' });
      return;
    }

    // Catalog-seeded types (declaration of capital): the year normally comes
    // from the client's monday board row at kickoff; this manual-creation edge
    // path (the UI hides the button for these types) has no row, so the last
    // concluded year is stamped per client — there is no instance-level year.
    const manualSeedYear = defaultTaxYear(new Date());
    const catalogSeeded = getAgentType(req.agentInstance!.agent_type).seedClientDocuments !== undefined;
    const client = await clients.insert({
      userId: req.userId!,
      agentInstanceId: req.agentInstance!.id,
      name,
      emailAddress: email,
      phone: phone || null,
      agentFields: {
        ...(dueDate ? { due_date: dueDate } : {}),
        ...(catalogSeeded ? { tax_year: manualSeedYear } : {}),
      },
    });
    // The hardcoded catalog is the only checklist supply — request-body
    // documents are ignored and every client starts with the full type list as
    // 'unresolved' intake rows.
    const seedDocuments = getAgentType(req.agentInstance!.agent_type).seedClientDocuments?.(manualSeedYear);
    if (seedDocuments) {
      for (const doc of seedDocuments) {
        await clientDocuments.insert({
          clientId: client.id,
          name: doc.name,
          description: doc.description,
          typeKey: doc.typeKey,
          status: 'unresolved',
        });
      }
    } else {
      for (const doc of documents) {
        await clientDocuments.insert({ clientId: client.id, name: doc.name, description: doc.description ?? null });
      }
    }
    // Respond before the LLM drafts the first message — the drafting takes seconds, and the
    // conversation tab shows a "drafting…" placeholder until the scheduled message appears.
    // Only follow-up agents initiate; an immediate_reply agent (customer service)
    // never drafts first, so kicking it off would leave the client in "drafting…" forever.
    if (getAgentType(req.agentInstance!.agent_type).conversationModel === 'scheduled_follow_up') {
      draftFirstMessage(client.id);
    }
    publishInstanceClientsUpdated(req.agentInstance!.id);
    res.status(201).json({ client: toWorkspaceClient(client) });
  }),
);

workspaceRouter.get(
  '/clients/:id',
  wrap(async (req, res) => {
    const client = await readableClient(req, uuidParam(req.params.id));
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    // The pending BullMQ job id embeds the draft message id: send_email:<clientId>:<messageId>.
    const job = await scheduledJobs.getForClient(client.id);
    let nextScheduled = null;
    if (job) {
      const draftId = job.bullmq_job_id.split(':')[2];
      const draft = draftId ? await messages.getById(draftId) : null;
      nextScheduled = {
        scheduledFor: job.scheduled_for,
        sendFailedAt: job.send_failed_at,
        // Admin review (openspec `review-wait-visibility`): every viewer learns
        // from this same read that the draft waits for the admin.
        ...reviewWaitState(draft),
        channel: draft?.channel ?? 'email',
        subject: draft?.subject ?? null,
        body: draft?.body ?? null,
        reasoning: draft?.reasoning ?? null,
        // A fixed text (openspec `weekly-reminder`): there is nothing to redraft.
        fixedReminder: draft?.plan_trigger === 'weekly_reminder' || draft?.plan_trigger === 'questionnaire',
      };
    }

    // One reply, several items: a limited admin who views as the accountant
    // gets each part only with the permission that shows it (openspec
    // `granular-permissions`); everyone else gets all of it.
    res.json({
      client: clientFor(req, toWorkspaceClient(client)),
      // The waiting draft is part of the conversation.
      nextScheduled: partFor(req, 'see.conversation', nextScheduled, null),
      // The queued planner run (openspec `turn-activity-states`): a timer wait
      // shows nothing on the page, which refetches when it is due.
      planWaitUntil: nextScheduled ? null : ((await queuedReplanUntil(client.id))?.toISOString() ?? null),
      documents: can(req, 'see.documents') ? await clientDocuments.listForClient(client.id) : [],
      // The agent's questions to the team, newest first (openspec `team-questions`): the questions tab.
      teamQuestions: can(req, 'see.team_questions') ? (await teamQuestions.listForClient(client.id)).map(toTeamQuestion) : [],
    });
  }),
);

// SSE stream of "something about this client changed" ticks (reply stored, pending send
// canceled, new draft scheduled, goal completed), relayed from Redis pub/sub so transitions
// made by the worker process arrive too. The events carry no data — the browser refetches —
// so a dropped connection loses nothing the fallback poll won't recover.
workspaceRouter.get(
  '/clients/:id/events',
  wrap(async (req, res) => {
    const client = await readableClient(req, uuidParam(req.params.id));
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const unsubscribe = onClientUpdated(client.id, () => res.write('data: updated\n\n'));
    // Comment-only heartbeat so idle proxies (ngrok, Azure ingress) don't cut the stream.
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);
    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  }),
);

workspaceRouter.patch(
  '/clients/:id',
  wrap(async (req, res) => {
    const parsed = ClientPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid client fields.', details: parsed.error.flatten() });
      return;
    }
    const id = uuidParam(req.params.id);
    let client = id ? await clients.updateDetailsForInstance(id, req.agentInstance!.id, parsed.data) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    // WhatsApp is on by default: giving the client a phone number opens the
    // channel right away (unless they opted out or already have one stored).
    const waPhone = parsed.data.phone ? normalizeE164(parsed.data.phone) : null;
    if (waPhone) {
      const enabled = await clients.autoEnableWhatsApp(client.id, waPhone);
      if (enabled) {
        client = enabled;
        // Channel availability changed — let the agent re-decide the pending message.
        if (enabled.goal_status === 'pending') {
          await withClientLock(enabled.id, async () => {
            await removeFutureMessage(enabled.id, 'channel_changed');
            await setFutureMessage(enabled.id, 'channel_changed');
          });
        }
      }
    }
    res.json({ client: toWorkspaceClient(client) });
  }),
);

// WhatsApp opt-in toggle. Enabling asserts the accountant obtained the
// client's consent (recorded via wa_opted_in_at/by); disabling must also stop
// any already-scheduled WhatsApp draft, so both directions re-plan the next
// message under the client lock.
workspaceRouter.put(
  '/clients/:id/whatsapp',
  wrap(async (req, res) => {
    const parsed = WhatsAppToggleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Expected { enabled: boolean, phone?: string }.' });
      return;
    }
    const id = uuidParam(req.params.id);
    const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    let updated;
    if (parsed.data.enabled) {
      if (!(await waSenders.getByInstanceId(req.agentInstance!.id))) {
        res.status(409).json({ error: 'No WhatsApp number is assigned to this agent yet.' });
        return;
      }
      const rawPhone = parsed.data.phone ?? client.wa_phone;
      const waPhone = rawPhone ? normalizeE164(rawPhone) : null;
      if (!waPhone) {
        res.status(400).json({ error: 'A valid phone number is required to enable WhatsApp (e.g. 050-1234567 or +972501234567).' });
        return;
      }
      try {
        updated = await clients.enableWhatsApp(client.id, { waPhone, optedInBy: req.userId! });
      } catch (err) {
        // 23505 = unique_violation on (agent_instance_id, wa_phone): another of this
        // agent's clients already uses this number.
        if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
          res.status(409).json({ error: 'Another client of yours already uses this phone number.' });
          return;
        }
        throw err;
      }
    } else {
      updated = await clients.disableWhatsApp(client.id);
    }
    if (!updated) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    // Channel availability changed — let the agent re-decide the pending message.
    if (updated.goal_status === 'pending') {
      await withClientLock(updated.id, async () => {
        await removeFutureMessage(updated.id, 'channel_changed');
        await setFutureMessage(updated.id, 'channel_changed');
      });
    }
    res.json({ client: toWorkspaceClient(updated) });
  }),
);

// Soft delete (openspec `soft-delete-clients`): the client leaves the roster
// and keeps everything — messages, documents, files, blobs, document-fetch sessions,
// LLM calls and audit links — for the records and for the admin's read-only
// view. Nothing is wiped from blob storage. The same email / phone may then be
// added again as a brand-new client (the unique indexes cover live rows only).
workspaceRouter.delete(
  '/clients/:id',
  wrap(async (req, res) => {
    const id = uuidParam(req.params.id);
    const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    // Cancel the pending BullMQ send under the client lock so an in-flight
    // draft/send settles first; work that re-reads the client afterwards finds
    // no live row and stops.
    await withClientLock(client.id, () => removeFutureMessage(client.id, 'client_deleted'));
    // False = already deleted meanwhile (a double delete) — "not found", as above.
    if (!(await clients.markDeleted(client.id, req.agentInstance!.id, req.realUserId ?? req.userId ?? null))) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    publishInstanceClientsUpdated(req.agentInstance!.id);
    // realUserId over userId: while viewing as, the actor is the admin.
    recordAudit({
      actorType: 'accountant',
      action: 'client.deleted',
      actorUserId: req.realUserId ?? req.userId ?? null,
      agentInstanceId: req.agentInstance!.id,
      clientId: client.id,
      targetType: 'client',
      targetId: client.id,
      detail: { clientName: client.name, emailAddress: client.email_address, waPhone: client.wa_phone },
    });
    res.json({ ok: true });
  }),
);

workspaceRouter.get(
  '/clients/:id/files',
  wrap(async (req, res) => {
    const client = await readableClient(req, uuidParam(req.params.id));
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    res.json({ files: await clientFiles.listForClient(client.id) });
  }),
);

// The streaming, the inline-type allowlist and the download name live in
// fileStream.ts (shared with the admin step-file routes); this route only
// decides that the file belongs to a client of this instance.
function serveFile(disposition: 'attachment' | 'inline'): RequestHandler {
  return wrap(async (req, res) => {
    const fileId = uuidParam(req.params.fileId);
    const client = await readableClient(req, uuidParam(req.params.id));
    const file = client && fileId ? await clientFiles.getForClient(fileId, client.id) : null;
    if (!file) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    await streamFile(res, file, disposition);
  });
}

// "Download all" (openspec `workspace-documents`): one zip with the client's
// files. Same access rule as a single file; what goes in and how it streams
// lives in filesZip.ts.
workspaceRouter.get(
  '/clients/:id/files.zip',
  wrap(async (req, res) => {
    const client = await readableClient(req, uuidParam(req.params.id));
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    const entries = zipEntriesFor(await clientFiles.listForClient(client.id));
    await streamFilesZip(res, zipDownloadName(client.name), entries, downloadBlob, (entry, err) =>
      logger.error('files zip: a file could not be read — left out', err, { clientId: client.id, fileId: entry.file.id }),
    );
  }),
);

workspaceRouter.get('/clients/:id/files/:fileId/download', serveFile('attachment'));
workspaceRouter.get('/clients/:id/files/:fileId/view', serveFile('inline'));

workspaceRouter.get(
  '/clients/:id/messages',
  wrap(async (req, res) => {
    const client = await readableClient(req, uuidParam(req.params.id));
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    res.json({ messages: (await messages.listForClient(client.id)).map(toWorkspaceMessage) });
  }),
);

// Pause switch for the agent's outreach. Pausing pulls the pending job out of the
// queue but preserves the draft and its scheduled time; the paused flag then keeps
// setFutureMessage from scheduling anything new when replies come in. Resuming restores
// the preserved send as-is when its time is still in the future, and only redrafts
// when that time passed while paused (or a reply obsoleted the draft). The flag is
// flipped before taking the client lock so a send that is mid-flight re-plans into
// the new state.
workspaceRouter.put(
  '/clients/:id/pause',
  wrap(async (req, res) => {
    const parsed = PauseToggleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Expected { paused: boolean }.' });
      return;
    }
    const id = uuidParam(req.params.id);
    const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    const paused = await clients.setPaused(client.id, parsed.data.paused);
    if (!paused) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    let updated = paused;

    if (parsed.data.paused) {
      await withClientLock(updated.id, () => pauseFutureMessage(updated.id));
    } else if (updated.goal_status === 'pending') {
      // Resuming an overdue-stopped or declined client hands it back to the
      // agent: drop the "handed off" markers (the overdue notified stamp stays
      // — no repeat email for the same due date).
      if (typeof updated.agent_fields['overdue_stopped_at'] === 'string' || typeof updated.agent_fields['declined_at'] === 'string') {
        await clients.clearHandedOff(updated.id);
        updated = (await clients.getById(updated.id)) ?? updated;
        // The dot turns blue again — mirror it to the documents status column.
        void syncMondayDocumentsStatus(updated.id);
      }
      // Resuming a never-contacted manual-kickoff client IS its start trigger
      // (the workspace twin of the monday kickoff webhook) — report it to the
      // board row's status column like the webhook does.
      if (
        getAgentType(req.agentInstance!.agent_type).manualKickoff === true &&
        (await messages.listForClient(client.id)).length === 0
      ) {
        // Same pre-resolution the monday kickoff webhook runs: map the stored
        // questionnaire onto the checklist before the first draft is planned,
        // so the opening interview asks only what the form left open. Skipped
        // when a resolution already happened (a re-resume) or nothing is stored.
        const formAnswers = updated.agent_fields['form_answers'];
        if (profileFor(req.agentInstance!.agent_type)?.intake === 'form' && Array.isArray(formAnswers) && formAnswers.length > 0) {
          const docs = await clientDocuments.listForClient(client.id);
          if (docs.length > 0 && docs.every((d) => d.status === 'unresolved')) {
            try {
              await applyFormIntake(updated, formAnswers as FormAnswer[], capitalClientTaxYear(updated, new Date()));
            } catch (err) {
              logger.error('workspace resume: form intake failed — falling back to the full interview', err, { clientId: client.id });
            }
          }
        }
        void syncMondayDocumentsStatus(client.id);
      }
      await withClientLock(client.id, () => resumeFutureMessage(client.id));
    }
    res.json({ client: toWorkspaceClient(updated) });
  }),
);

// Manual retry for a draft that failed (draft_failed_at set) or was abandoned mid-flight
// (crash/restart killed setFutureMessage, leaving a stale drafting_since). The drafting
// stamp is refreshed before responding so the timeline flips straight back to the
// "drafting…" placeholder, then the re-plan runs in the background like client creation;
// a failure lands back in draft_failed_at via setFutureMessage's own bookkeeping.
workspaceRouter.post(
  '/clients/:id/redraft',
  wrap(async (req, res) => {
    const id = uuidParam(req.params.id);
    const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    // A paused never-contacted manual-kickoff client may retry its held first
    // draft (openspec `first-message-approval`); any other paused client has
    // nothing to draft.
    if (client.goal_status !== 'pending' || (client.paused && !(await isHeldFirstMessageClient(client)))) {
      res.status(409).json({ error: 'Nothing to draft — the goal is complete or the client is paused.' });
      return;
    }

    // A failure with no reason is the planner's: what it answered still waits,
    // so the retry runs it again (openspec `weekly-reminder`).
    const retryAnswer = client.draft_failed_at !== null && client.draft_failed_reason === null;
    // "Write now" is this same route on a client whose agent waits by choice.
    const writeNow = client.waiting_since !== null;
    await clients.markDraftingStarted(client.id);
    publishClientUpdated(client.id);
    withClientLock(client.id, async () => {
      await removeFutureMessage(client.id, 'admin_redraft');
      await setFutureMessage(client.id, 'admin_redraft', { retryAnswer, writeNow });
    }).catch((err) => logger.error('manual redraft failed', err, { clientId: client.id }));
    res.status(202).json({ ok: true });
  }),
);

// Closing a question the agent asked the team (openspec `team-questions`): an
// answer for the agent to relay, or "I answered the client myself" with an
// optional note. Open to the accountant, a staff viewer (viewerAccess.ts) and
// an admin viewing as. The first closing stands; a second one is refused. The
// agent is then run once (fire and forget, like a redraft) — setFutureMessage
// returns quietly for a paused, completed or declined client, so the answer is
// stored and nothing is scheduled.
workspaceRouter.post(
  '/clients/:id/team-questions/:questionId/close',
  wrap(async (req, res) => {
    const parsed = CloseTeamQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Expected { how: "answered" | "handled_outside", text? }.' });
      return;
    }
    const text = (parsed.data.text ?? '').trim();
    if (parsed.data.how === 'answered' && text === '') {
      res.status(400).json({ error: 'The answer is empty.', code: 'empty_answer' });
      return;
    }
    const id = uuidParam(req.params.id);
    const questionId = uuidParam(req.params.questionId);
    const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    const question = questionId ? await teamQuestions.getById(questionId) : null;
    if (!question || question.client_id !== client.id) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    // The acting person: the real signed-in user (the admin while viewing as, the staff member for a viewer).
    const actorId = req.realUserId ?? req.userId ?? null;
    const actor = actorId ? await users.getById(actorId) : null;
    const actorName = accountantName(actor);
    const closed = await teamQuestions.close(question.id, client.id, parsed.data.how, text === '' ? null : text, actorId, actorName);
    if (!closed) {
      res.status(409).json({ error: 'This question was already closed.', code: 'already_closed' });
      return;
    }
    recordAudit({
      actorType: isViewingAs(req) ? 'admin' : 'accountant',
      actorUserId: actorId,
      agentInstanceId: client.agent_instance_id,
      clientId: client.id,
      action: 'team_question.closed',
      targetType: 'team_question',
      targetId: closed.id,
      detail: { clientName: client.name, questionId: closed.id, how: closed.closed_how, textLength: text.length, by: actorName, question: closed.question },
    });
    publishClientUpdated(client.id);
    withClientLock(client.id, () => setFutureMessage(client.id, 'team_answer')).catch((err) =>
      logger.error('planner run after a team question closed failed', err, { clientId: client.id, questionId: closed.id }),
    );
    res.json({ question: toTeamQuestion(closed) });
  }),
);

// "Send now": jump the scheduled follow-up's queue delay so the worker sends it right away.
workspaceRouter.post(
  '/clients/:id/send-now',
  wrap(async (req, res) => {
    const id = uuidParam(req.params.id);
    const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    // Read before the lock: the click means the message scheduled now, not one that takes its place while the request waits.
    const seen = await scheduledJobs.getForClient(client.id);
    const result = await withClientLock(client.id, () => sendFutureMessageNow(client.id, seen?.bullmq_job_id ?? null));
    if (result === 'none_scheduled') {
      res.status(409).json({ error: 'There is no scheduled message to send.' });
      return;
    }
    if (result === 'awaiting_review') {
      res.status(409).json({ error: "The message is waiting for the admin's approval — it is sent after the approval.", code: 'awaiting_review' });
      return;
    }
    if (result === 'send_failed') {
      res.status(409).json({ error: 'The last send attempt failed — retry it instead.' });
      return;
    }
    // 'already_sending' also counts as success — the email is going out now either way.
    res.json({ ok: true });
  }),
);

// Retry a scheduled send whose attempt failed (send_failed_at set): re-fires the
// same draft immediately, unlike /redraft which discards it and re-plans.
workspaceRouter.post(
  '/clients/:id/retry-send',
  wrap(async (req, res) => {
    const id = uuidParam(req.params.id);
    const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
    if (!client) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    const result = await withClientLock(client.id, () => retryFailedSend(client.id));
    if (result === 'no_failed_send') {
      res.status(409).json({ error: 'There is no failed send to retry.' });
      return;
    }
    res.json({ ok: true });
  }),
);

// Agent-type-specific routes (e.g. the required-documents CRUD).
// Each router guards on req.agentInstance.agent_type and skips itself otherwise.
for (const definition of listAgentTypes()) {
  if (definition.buildRouter) workspaceRouter.use(definition.buildRouter());
}
