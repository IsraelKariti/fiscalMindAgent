import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import * as clients from '../../db/queries/clients.js';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import * as clientAnswers from '../../db/queries/clientAnswers.js';
import * as users from '../../db/queries/users.js';
import { profileOrCapital } from '../shared/collectorProfile.js';
import { capitalClientTaxYear } from '../shared/taxYear.js';
import { answersView } from '../annualReport/answersView.js';
import { answersPdfName, buildAnswersPdf } from '../annualReport/answersPdf.js';
import { withClientLock } from '../../db/withClientLock.js';
import { recordAudit } from '../../audit/audit.js';
import { clientScope, isViewingAs } from '../../api/viewAs.js';
import { removeFutureMessage } from '../../orchestration/removeFutureMessage.js';
import { setFutureMessage } from '../../orchestration/setFutureMessage.js';
import { resumeFutureMessage } from '../../orchestration/resumeFutureMessage.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { DueDateSchema } from '../../api/schemas.js';
import { toWorkspaceClient } from '../../api/workspaceSerialize.js';
import { registerClientSourceRoutes } from '../shared/clientSourcesRoutes.js';
import { syncMondayDocumentsStatus } from '../shared/mondayStatusSync.js';
import { accountantDisplayName } from './closingMessage.js';
import { sendGoalCompleteEmail } from './notifyAccountant.js';
import { sendClosingMessage } from './plan.js';
import { goalTransitionAfterChange } from './goalCompletion.js';
import { InstanceSettingsSchema, parseSettings } from './settings.js';
import { createTestClient } from './testClient.js';
import { backfillTaxAdvisors } from './taxAdvisorBackfill.js';
import { TestClientSchema } from './testClientSchema.js';
import { normalizeIdNumber } from './verifyChecks.js';
import { logger } from '../../util/logger.js';
import type { ClientRow, DocumentStatus } from '../../db/types.js';

/** Express 4 does not catch rejected async handlers; route errors through next() so they 500 instead of hanging. */
function wrap(handler: RequestHandler): RequestHandler {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

/** The client and its intake answers for the two read routes of the answers tab, or the reason there is nothing to read. */
async function readAnswers(req: Request): Promise<{ client: ClientRow; taxYear: number; view: ReturnType<typeof answersView> } | { error: string }> {
  const { questions } = profileOrCapital(req.agentInstance!.agent_type);
  if (questions.length === 0) return { error: 'This agent has no intake questions.' };
  const id = uuidParam(req.params.id);
  // An admin viewing as also sees a deleted client's answers (openspec `soft-delete-clients`).
  const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, { includeDeleted: isViewingAs(req), ...clientScope(req) }) : null;
  if (!client) return { error: 'Client not found.' };
  const taxYear = capitalClientTaxYear(client, new Date());
  return { client, taxYear, view: answersView(questions, await clientAnswers.listForClient(client.id), taxYear, client.questionnaire_approved_at) };
}

const DocumentCreateSchema = z
  .object({
    name: z.string().min(1).max(200),
    description: z.string().max(2000).nullable().optional(),
  })
  .strict();

const DocumentPatchSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().max(2000).nullable().optional(),
    status: z.enum(['pending', 'collected', 'not_required', 'approved']).optional(),
  })
  .strict();

/**
 * Which statuses an accountant may move a row FROM, per requested status.
 * 'unresolved' and 'claimed' are never set by hand (seeding / the agent own
 * them); 'approved' by hand exists only as the dead-end override — a document
 * that was actually received (collected, or claimed physical delivery the
 * accountant vouches for).
 */
const MANUAL_TRANSITIONS: Record<string, DocumentStatus[]> = {
  // 'retired' is agent-set only (requirements-ladder retirement), but the
  // accountant may reopen such a row to pending if the retirement was wrong.
  // 'stated' is agent-set only (a cost the client stated in the chat, openspec
  // `chat-stated-cost`); the accountant may return it to pending.
  pending: ['unresolved', 'not_required', 'claimed', 'collected', 'approved', 'stated', 'retired'],
  collected: ['pending', 'claimed'],
  not_required: ['unresolved', 'pending', 'claimed'],
  approved: ['collected', 'claimed'],
};

/**
 * Re-derives goal_status from the documents list after a manual change and keeps the follow-up
 * loop consistent: goal done -> mark complete and cancel any pending send; a document (re)opened
 * on a complete client -> reopen the goal and have the agent draft the next chase email.
 * While the goal stays pending, an already-scheduled message is left alone — the updated list is
 * picked up when the next message is drafted.
 *
 * Done = every row approved/stated/not_required/retired, with no confirmation
 * from the client (openspec `declaration-completion`).
 */
async function onDocumentsChanged(clientId: string): Promise<void> {
  const [client, docs] = await Promise.all([clients.getById(clientId), clientDocuments.listForClient(clientId)]);
  if (!client) return;
  const transition = goalTransitionAfterChange(docs, client.goal_status);

  if (transition === 'complete') {
    await clients.updateGoalStatus(clientId, 'complete');
    // Report the finished collection back to the board row's documents status column.
    void syncMondayDocumentsStatus(clientId);
    await withClientLock(clientId, () => removeFutureMessage(clientId, 'goal_changed'));
    // The fixed closing message (openspec `declaration-completion`): sent only
    // inside an open 24h window; silently skipped otherwise (never a template).
    await sendClosingMessage(client, new Date());
    sendGoalCompleteEmail(client).catch((err) => logger.error('goal-complete notification failed', err, { clientId }));
  } else if (transition === 'reopen') {
    await clients.updateGoalStatus(clientId, 'pending');
    // The goal reopened — the board must not keep claiming the documents are in.
    void syncMondayDocumentsStatus(clientId);
    await withClientLock(clientId, async () => {
      await removeFutureMessage(clientId, 'goal_changed');
      await setFutureMessage(clientId, 'goal_reopened');
    });
  }
}

/** Postgres rejects non-UUID ids with an error (→ 500); pre-validate so they 404 like other misses. */
function uuidParam(value: string | undefined): string | null {
  return value && z.string().uuid().safeParse(value).success ? value : null;
}

const DueDatePutSchema = z.object({ dueDate: DueDateSchema.nullable() }).strict();

/** The agent's required-documents CRUD and due-date editing, composed into the workspace router. */
export function buildRouter(): Router {
  const router = Router();

  // Client-import sources (boards/sheets).
  registerClientSourceRoutes(router, { schema: InstanceSettingsSchema, parse: parseSettings });

  // The admin's hand-filled test client (openspec `admin-test-client`): only
  // while viewing as the accountant — the accountant's own session is refused.
  router.post(
    '/clients/test',
    wrap(async (req, res) => {
      if (!isViewingAs(req)) {
        res.status(403).json({ error: 'Test clients can be created by an administrator only.' });
        return;
      }
      const parsed = TestClientSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid test client fields.', details: parsed.error.flatten() });
        return;
      }
      const result = await createTestClient(req.agentInstance!, req.realUserId!, parsed.data);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ client: toWorkspaceClient(result.client) });
    }),
  );

  // The admin's one-press advisor re-read (openspec `client-tax-advisor`,
  // change `backfill-tax-advisor`): every remembered monday row of the agent,
  // view-as only — the accountant's own session is refused.
  router.post(
    '/clients/tax-advisor-backfill',
    wrap(async (req, res) => {
      if (!isViewingAs(req)) {
        res.status(403).json({ error: 'Tax advisors can be re-read by an administrator only.' });
        return;
      }
      const result = await backfillTaxAdvisors(req.agentInstance!, req.realUserId!);
      if (!result.ok) {
        res.status(409).json({ error: 'The accountant has no monday connection.', reason: result.error });
        return;
      }
      const { ok: _ok, ...counts } = result;
      res.json(counts);
    }),
  );

  // Sets or clears the collection due date. Editing it always clears both
  // overdue markers (a new deadline may notify again when it passes); if the
  // agent had stopped because the old deadline passed, editing the date is the
  // accountant's signal to hand the client back — unpause and re-plan.
  router.put(
    '/clients/:id/due-date',
    wrap(async (req, res) => {
      const parsed = DueDatePutSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid due date.', details: parsed.error.flatten() });
        return;
      }
      const id = uuidParam(req.params.id);
      const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
      if (!client) {
        res.status(404).json({ error: 'Client not found.' });
        return;
      }
      // A new date hands an overdue-stopped or declined client back to the agent.
      const wasHandedOff = clients.isHandedOff(client);
      let updated = await clients.setDueDate(client.id, req.agentInstance!.id, parsed.data.dueDate);
      if (!updated) {
        res.status(404).json({ error: 'Client not found.' });
        return;
      }
      if (wasHandedOff) {
        updated = (await clients.setPaused(client.id, false)) ?? updated;
        await withClientLock(client.id, () => resumeFutureMessage(client.id));
        // The dot turns blue again — mirror it to the documents status column.
        void syncMondayDocumentsStatus(client.id);
      }
      publishClientUpdated(client.id);
      res.json({ client: toWorkspaceClient(updated) });
    }),
  );

  router.get(
    '/clients/:id/documents',
    wrap(async (req, res) => {
      const id = uuidParam(req.params.id);
      // Read route: an admin viewing as also sees a deleted client's list (openspec `soft-delete-clients`).
      const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, { includeDeleted: isViewingAs(req), ...clientScope(req) }) : null;
      if (!client) {
        res.status(404).json({ error: 'Client not found.' });
        return;
      }
      res.json({ documents: await clientDocuments.listForClient(client.id) });
    }),
  );

  // The client's answers to the intake questions of the agent type (openspec
  // `client-answers-tab`): the question list in its fixed order, each with the
  // stored answer or none. 404 for a type that has no questions.
  router.get(
    '/clients/:id/answers',
    wrap(async (req, res) => {
      const read = await readAnswers(req);
      if ('error' in read) {
        res.status(404).json({ error: read.error });
        return;
      }
      res.json(read.view);
    }),
  );

  // The same answers as a PDF file (openspec `questionnaire-pdf`). Made from
  // the stored answers at every download and kept nowhere; built whole before
  // the first header, so a failure is an error answer and not a broken file.
  router.get(
    '/clients/:id/answers.pdf',
    wrap(async (req, res) => {
      const read = await readAnswers(req);
      if ('error' in read) {
        res.status(404).json({ error: read.error });
        return;
      }
      const { client, taxYear, view } = read;
      const idNumber = client.agent_fields['id_number'];
      const file = await buildAnswersPdf({
        office: accountantDisplayName(await users.getById(req.agentInstance!.user_id)),
        clientName: client.name,
        idNumber: typeof idNumber === 'string' ? normalizeIdNumber(idNumber) || null : null,
        phone: client.wa_phone,
        taxYear,
        approvedAt: client.questionnaire_approved_at,
        madeAt: new Date(),
        answers: view.answers,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(answersPdfName(client.name, taxYear))}`);
      res.end(Buffer.from(file));
    }),
  );

  router.post(
    '/clients/:id/documents',
    wrap(async (req, res) => {
      const parsed = DocumentCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid document fields.', details: parsed.error.flatten() });
        return;
      }
      const id = uuidParam(req.params.id);
      const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
      if (!client) {
        res.status(404).json({ error: 'Client not found.' });
        return;
      }
      const document = await clientDocuments.insert({
        clientId: client.id,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
      });
      await onDocumentsChanged(client.id);
      res.status(201).json({ document });
    }),
  );

  router.patch(
    '/clients/:id/documents/:docId',
    wrap(async (req, res) => {
      const parsed = DocumentPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid document fields.', details: parsed.error.flatten() });
        return;
      }
      const id = uuidParam(req.params.id);
      const docId = uuidParam(req.params.docId);
      const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
      const current = client && docId ? await clientDocuments.getForClient(docId, client.id) : null;
      if (!current) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      const requested = parsed.data.status;
      if (requested && requested !== current.status) {
        if (!MANUAL_TRANSITIONS[requested]?.includes(current.status)) {
          res.status(400).json({ error: `Cannot change a "${current.status}" document to "${requested}".` });
          return;
        }
      }
      // Returning a chat-stated cost to pending drops the statement from the row
      // (it stays in the audit trail), so the agent asks again from a clean row.
      // A manual "not required" drops any quote too: the row then carries no
      // client words, which is what marks it as settled by hand (openspec
      // `split-not-required-by-source`); a quote that created the row as
      // "required" must not read as the reason it is not required.
      const clearEvidence =
        (parsed.data.status === 'pending' && current.status === 'stated') || parsed.data.status === 'not_required';
      const document = await clientDocuments.updateForClient(current.id, client!.id, {
        ...parsed.data,
        ...(clearEvidence ? { resolutionEvidence: null } : {}),
      });
      if (!document) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      if (parsed.data.status) {
        // The human half of the claimed→collected flow (or a manual reopen) —
        // audited so a compromised session flipping statuses leaves a trail.
        // realUserId over userId: while impersonating, the actor is the admin.
        recordAudit({
          actorType: 'accountant',
          action: 'document.status_changed',
          actorUserId: req.realUserId ?? req.userId ?? null,
          agentInstanceId: req.agentInstance!.id,
          clientId: client!.id,
          targetType: 'client_document',
          targetId: document.id,
          detail: { clientName: client!.name, name: document.name, status: parsed.data.status },
        });
      }
      await onDocumentsChanged(client!.id);
      res.json({ document });
    }),
  );

  router.delete(
    '/clients/:id/documents/:docId',
    wrap(async (req, res) => {
      const id = uuidParam(req.params.id);
      const docId = uuidParam(req.params.docId);
      const client = id ? await clients.getByIdForInstance(id, req.agentInstance!.id, clientScope(req)) : null;
      const removed = client && docId ? await clientDocuments.removeForClient(docId, client.id) : false;
      if (!removed) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      await onDocumentsChanged(client!.id);
      res.json({ ok: true });
    }),
  );

  return router;
}
