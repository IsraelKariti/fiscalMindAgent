import { z } from 'zod';
import { describeLlmStages } from '../llm/llmStages.js';
import { listAgentTypes } from '../agents/registry.js';
import { llmStagesOfAgentType } from '../agents/shared/collectorProfile.js';
import { turnUsagesOf } from '../llm/turnUsage.js';
import { cacheMapViewOfCallRow, type CacheMapView } from '../llm/cacheBlockMap.js';
import { SENT_BODY_PURPOSES } from '../llm/requestLog.js';
import {
  cacheTtlOfBody,
  executeJudgment,
  executeRerun,
  judgmentReasonOf,
  JUDGMENT_VERDICTS,
  originalAnswerOfTurn,
  rerunEligibility,
  rerunModelsFor,
  type JudgmentVerdict,
  type RerunAnswer,
  type RerunDeps,
} from '../llm/callRerun.js';
import { sendAnthropicBody } from '../llm/anthropic.js';
import { checksOfComparison, pairChecksSummaries, toPairChecksSummary } from './answerChecksAdmin.js';
import { usageFromResponse } from '../llm/generate.js';
import { availableModelOptions } from '../llm/modelSettings.js';
import { getPricingForModel } from '../llm/pricing.js';
import { recordAudit } from '../audit/audit.js';
import * as llmCallReruns from '../db/queries/llmCallReruns.js';
import type { RequestHandler } from 'express';
import * as agentInstances from '../db/queries/agentInstances.js';
import * as auditEvents from '../db/queries/auditEvents.js';
import * as clientDocuments from '../db/queries/clientDocuments.js';
import * as clients from '../db/queries/clients.js';
import * as clientFiles from '../db/queries/clientFiles.js';
import * as messages from '../db/queries/messages.js';
import * as llmCalls from '../db/queries/llmCalls.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import * as users from '../db/queries/users.js';
import type { ClientRow, MessageRow } from '../db/types.js';
import { streamFile } from './fileStream.js';
import { resend } from '../resend/client.js';
import { emailDeliveryStatus, isBlockedSendId } from '../resend/deliveryStatus.js';
import { logger } from '../util/logger.js';
import { resolveCallFile, resolveStepFile } from './stepFile.js';

/** The steps that scheduled a draft: the message tools of both planner tool lists, and `send_reply` of the trails before the per-tool steps. */
const MESSAGE_STEP_ACTIONS: ReadonlySet<string> = new Set([
  'send_reply',
  'send_whatsapp_text',
  'send_whatsapp_template',
  'send_free_text_whatsapp_message_to_client',
  'send_approved_whatsapp_template_to_client',
]);

/**
 * Admin-only LLM observability surface (049): the per-call log browser (the
 * exact input each call sent) and the conversation viewer. Everything mounts
 * behind requireAdmin; none of it is ever exposed to the accountant-facing
 * workspace.
 */

function toAdminClient(c: ClientRow) {
  return {
    id: c.id,
    name: c.name,
    emailAddress: c.email_address,
    waPhone: c.wa_phone,
    goalStatus: c.goal_status,
    paused: c.paused,
    adminPaused: c.admin_paused,
    createdAt: c.created_at,
    /** Soft-deleted (openspec `soft-delete-clients`): still listed, so its calls and conversation stay reachable. */
    deletedAt: c.deleted_at,
  };
}

function toAdminMessage(m: MessageRow) {
  return {
    id: m.id,
    direction: m.direction,
    status: m.status,
    channel: m.channel,
    subject: m.subject,
    body: m.body,
    isTemplate: Boolean(m.wa_content_sid),
    reasoning: m.reasoning,
    reviewStatus: m.review_status,
    heldAt: m.held_at,
    sentAt: m.sent_at,
    createdAt: m.created_at,
  };
}

/** GET /api/admin/agents/:agentInstanceId/clients — the instance's clients (deleted ones last, flagged) with their last activity. */
export const adminListInstanceClients: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.agentInstanceId);
  const instance = id.success ? await agentInstances.getById(id.data) : null;
  if (!instance) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  // Admin surface: the admin's test clients are listed too.
  const list = [...(await clients.listForInstance(instance.id, { includeTest: true })), ...(await clients.listDeletedForInstance(instance.id))];
  const ids = list.map((c) => c.id);
  const [lastAt, cost] = await Promise.all([messages.lastMessageAtByClient(ids), llmCalls.costByClient(ids)]);
  res.json({
    clients: list.map((c) => ({ ...toAdminClient(c), lastMessageAt: lastAt.get(c.id) ?? null, cost: cost.get(c.id) ?? 0 })),
  });
};

/**
 * GET /api/admin/clients/:clientId/conversation — the full thread the agent is
 * having with one client (scheduled drafts and held rows included), plus the
 * context line (accountant, instance).
 */
export const adminGetClientConversation: RequestHandler = async (req, res) => {
  const clientId = z.string().uuid().safeParse(req.params.clientId);
  // Display read: a deleted client's conversation stays readable (openspec `soft-delete-clients`).
  const client = clientId.success ? await clients.getAnyById(clientId.data) : null;
  if (!client) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }
  const [instance, accountant, thread, calls, steps, job] = await Promise.all([
    client.agent_instance_id ? agentInstances.getById(client.agent_instance_id) : null,
    client.user_id ? users.getById(client.user_id) : null,
    messages.listFullThreadForClient(client.id),
    // The whole trail, not a page: a capped list drops the oldest calls and
    // steps, so the first messages of a long thread showed no trace at all.
    llmCalls.list({ clientId: client.id }),
    auditEvents.listForClient(client.id),
    scheduledJobs.getForClient(client.id),
  ]);
  // A replan discards the pending draft (removeFutureMessage drops its job but
  // keeps the row), so any unsent outbound row other than the live job's
  // draft is a discarded one. Its send step and the planner
  // call that drafted it are flagged so the timeline can drop them too — a
  // planning step whose only output was thrown away is noise. (A call whose
  // cycle also applied state changes is kept, see below.)
  const liveDraftId = job?.bullmq_job_id.split(':')[2] ?? null;
  const discardedDraftIds = new Set(
    thread
      .filter((m) => m.direction === 'outbound' && (m.status === 'draft' || m.status === 'held') && m.id !== liveDraftId)
      .map((m) => m.id),
  );
  const discardedStepIds = new Set<string>();
  const discardedCallIds = new Set<string>();
  // A call's row is written fire-and-forget after the answer returns, so it
  // can land AFTER the pipeline's own send_reply step for that answer — match
  // by the call's START (row time minus duration), which always precedes it.
  const generateCalls = calls
    .filter((c) => c.purpose === 'planner')
    .map((c) => ({ id: c.id, startedAt: c.created_at.getTime() - (c.duration_ms ?? 0) }))
    .sort((a, b) => a.startedAt - b.startedAt);
  for (const s of steps) {
    // Only the step that scheduled the draft.
    if (!MESSAGE_STEP_ACTIONS.has(s.action)) continue;
    // The key is `draftId`; a step stored before the rename carries it as `emailId`.
    const stored = s.detail['draftId'] ?? s.detail['emailId'];
    const messageId = typeof stored === 'string' ? stored : null;
    if (!messageId || !discardedDraftIds.has(messageId)) continue;
    discardedStepIds.add(s.id);
    // The call that drafted it: the last planner started before the step.
    const call = generateCalls.filter((c) => c.startedAt <= s.occurred_at.getTime()).pop();
    if (!call) continue;
    // The same call also decides the apply_* state changes, and those survive
    // the replan — keep the call visible when its cycle applied anything, or
    // the apply_* rows would show with no LLM stage that decided them.
    const applied = steps.some(
      (a) =>
        a.action.startsWith('apply_') &&
        a.occurred_at.getTime() >= call.startedAt &&
        a.occurred_at.getTime() <= s.occurred_at.getTime(),
    );
    if (!applied) discardedCallIds.add(call.id);
  }
  res.json({
    client: toAdminClient(client),
    agentInstanceId: instance?.id ?? null,
    agentType: instance?.agent_type ?? null,
    instanceName: instance?.name ?? null,
    accountantEmail: accountant?.email ?? null,
    accountantName: accountant?.hebrew_name ?? accountant?.name ?? null,
    messages: thread.map((m) => ({ ...toAdminMessage(m), discarded: discardedDraftIds.has(m.id) })),
    // The same conversation as the pipeline saw it: every LLM call and every
    // code step (gates, apply_*, send_reply) so the viewer can interleave them
    // with the messages into one timeline.
    calls: calls.map((c) => ({ ...toAdminCall(c), discarded: discardedCallIds.has(c.id) })),
    steps: steps.map((e) => ({ ...toAdminStep(e), discarded: discardedStepIds.has(e.id) })),
  });
};

/**
 * GET /api/admin/clients/:clientId/llm-calls — every LLM call of one client
 * (payloads excluded, newest first) for the admin cost tab (openspec
 * `admin-cost-tab`). Lighter than the conversation endpoint, which also loads
 * the thread and every code step. A deleted or test client is readable too.
 */
export const adminGetClientLlmCalls: RequestHandler = async (req, res) => {
  const clientId = z.string().uuid().safeParse(req.params.clientId);
  const client = clientId.success ? await clients.getAnyById(clientId.data) : null;
  if (!client) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }
  const calls = await llmCalls.list({ clientId: client.id });
  res.json({ calls: calls.map(toAdminCall) });
};

/** One audit row as a trace step — the shape both the conversation and the single-step endpoint emit. */
function toAdminStep(e: auditEvents.AuditEventListRow) {
  return {
    id: e.id,
    occurredAt: e.occurred_at,
    actorType: e.actor_type,
    action: e.action,
    targetType: e.target_type,
    targetId: e.target_id,
    severity: e.severity,
    suspectedInjection: e.suspected_injection,
    detail: e.detail,
  };
}

/**
 * GET /api/admin/audit-events/:id — one code step by id, for the step link
 * (#/steps/:id). No `discarded` flag: that is computed from the whole thread
 * and only decides whether the timeline hides a row.
 */
export const adminGetAuditEvent: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const row = id.success ? await auditEvents.getById(id.data) : null;
  if (!row) {
    res.status(404).json({ error: 'Step not found.' });
    return;
  }
  res.json({ step: toAdminStep(row) });
};

/**
 * GET /api/admin/audit-events/:id/email-status — the delivery status of one
 * accountant notification (openspec `conversation-trace`), read live from the
 * mail provider when the step modal opens. Keyed by the step id; answers only
 * for an `email.accountant_sent` row. `blocked` = the outbound fence kept the
 * send in (no provider call); `unavailable` = an old row without a provider id,
 * or the provider could not be asked.
 */
export const adminGetStepEmailStatus: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const row = id.success ? await auditEvents.getById(id.data) : null;
  if (!row || row.action !== 'email.accountant_sent') {
    res.status(404).json({ error: 'Step is not an accountant email.' });
    return;
  }
  const resendId = row.detail['resendId'];
  if (typeof resendId !== 'string' || resendId === '') {
    res.json({ status: 'unavailable' });
    return;
  }
  if (isBlockedSendId(resendId)) {
    res.json({ status: 'blocked' });
    return;
  }
  try {
    const { data, error } = await resend.emails.get(resendId);
    if (error || !data) throw new Error(`${error?.name ?? 'unknown'} ${error?.message ?? ''}`);
    res.json(emailDeliveryStatus(data.last_event));
  } catch (err) {
    logger.warn('accountant email status unavailable', { stepId: row.id, resendId, err: String(err) });
    res.json({ status: 'unavailable' });
  }
};

/** The received file a step is about (its audit row targets a document_file), or null. */
const stepFileOf = (stepId: string | undefined) =>
  resolveStepFile(stepId, { getStep: auditEvents.getById, getFile: clientFiles.getById });

/** The received file an LLM call read (llm_calls.client_file_id), or null. */
const callFileOf = (callId: string | undefined) =>
  resolveCallFile(callId, { getCall: llmCalls.getFileRef, getFile: clientFiles.getById });

type FileOf = (id: string | undefined) => Promise<Awaited<ReturnType<typeof clientFiles.getById>>>;

/** Name and type of the file a row is about, for a detail modal's document pane; 404 when there is none. */
function fileMetaHandler(fileOf: FileOf): RequestHandler {
  return async (req, res) => {
    const file = await fileOf(req.params.id);
    if (!file) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.json({
      file: {
        id: file.id,
        filename: file.filename,
        label: file.label,
        parentFileId: file.parent_file_id,
        contentType: file.content_type,
      },
    });
  };
}

/** The file itself, streamed under the admin session. */
function fileServeHandler(fileOf: FileOf, disposition: 'attachment' | 'inline'): RequestHandler {
  return async (req, res) => {
    const file = await fileOf(req.params.id);
    if (!file) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    await streamFile(res, file, disposition);
  };
}

/**
 * GET /api/admin/audit-events/:id/file — name and type of the file a step
 * checked, for the step detail modal's document pane. Keyed by the step id so
 * it works wherever the step opens (a step link needs no impersonation).
 */
export const adminGetStepFile: RequestHandler = fileMetaHandler(stepFileOf);

/** GET /api/admin/audit-events/:id/file/view | /download — the file itself, streamed under the admin session. */
export const adminServeStepFile = (disposition: 'attachment' | 'inline'): RequestHandler => fileServeHandler(stepFileOf, disposition);

/**
 * GET /api/admin/llm-calls/:id/file — name and type of the file an LLM call
 * read, for the call detail modal's document pane. Keyed by the call id, like
 * the step endpoints: the browser never names a file id.
 */
export const adminGetCallFile: RequestHandler = fileMetaHandler(callFileOf);

/** GET /api/admin/llm-calls/:id/file/view | /download — the file itself, streamed under the admin session. */
export const adminServeCallFile = (disposition: 'attachment' | 'inline'): RequestHandler => fileServeHandler(callFileOf, disposition);

const CallsQuerySchema = z.object({
  agentInstanceId: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  purpose: z.string().max(40).optional(),
  model: z.string().max(80).optional(),
  before: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

function toAdminCall(r: Omit<llmCalls.LlmCallRow, 'request' | 'response' | 'raw_usage'> & { client_name?: string | null }) {
  return {
    id: r.id,
    createdAt: r.created_at,
    userId: r.user_id,
    agentInstanceId: r.agent_instance_id,
    clientId: r.client_id,
    clientName: 'client_name' in r ? (r.client_name ?? null) : null,
    clientFileId: r.client_file_id,
    clientFileName: r.client_filename,
    purpose: r.purpose,
    provider: r.provider,
    model: r.model,
    status: r.status,
    error: r.error,
    attempts: r.attempts,
    durationMs: r.duration_ms,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    thinkingTokens: r.thinking_tokens,
    cachedTokens: r.cached_tokens,
    inputPricePerToken: r.input_price_per_token,
    outputPricePerToken: r.output_price_per_token,
    thinkingPricePerToken: r.thinking_price_per_token,
    cachedPricePerToken: r.cached_price_per_token,
    // Cache-write tokens, their rate and the lifetime the call asked for (openspec `llm-call-cache-usage`).
    cacheWriteTokens: r.cache_write_tokens,
    cacheWritePricePerToken: r.cache_write_price_per_token,
    // Per lifetime: one call can write with both (openspec `planner-message-caching`).
    cacheWrite5mTokens: r.cache_write_5m_tokens,
    cacheWrite1hTokens: r.cache_write_1h_tokens,
    cacheWrite5mPricePerToken: r.cache_write_5m_price_per_token,
    cacheWrite1hPricePerToken: r.cache_write_1h_price_per_token,
    cacheTtl: r.cache_ttl,
    cost: r.cost,
    appVersion: r.app_version,
    // The last 4 characters of the dedicated Anthropic key the call was sent on (openspec `accountant-anthropic-key`); null for the generic key.
    dedicatedKeyHint: r.dedicated_key_hint,
    fallbackFromModel: r.fallback_from_model,
    fallbackFromProvider: r.fallback_from_provider,
    fallbackReason: r.fallback_reason,
  };
}

/**
 * GET /api/admin/llm-calls — newest-first page of calls (payloads excluded),
 * filterable by instance/client/purpose/model. Keyset pagination:
 * pass the last row's createdAt back as ?before= for the next page.
 */
export const adminListLlmCalls: RequestHandler = async (req, res) => {
  const parsed = CallsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid filters.' });
    return;
  }
  const rows = await llmCalls.list(parsed.data);
  res.json({
    calls: rows.map(toAdminCall),
    nextBefore: rows.length === parsed.data.limit ? (rows[rows.length - 1]?.created_at ?? null) : null,
  });
};

/** GET /api/admin/llm-stages — every LLM stage as the code defines it (prompt templates, query layout, schema, resolved model). */
export const adminListLlmStages: RequestHandler = async (_req, res) => {
  res.json({ stages: await describeLlmStages(listAgentTypes().map((t) => ({ id: t.id, stages: llmStagesOfAgentType(t.id) }))) });
};

/**
 * GET /api/admin/llm-calls/:id/payload — the request body of every model turn
 * of a planner call, exactly as it was handed to the provider (openspec
 * `llm-call-modal-raw-payload`). Loaded when the call modal's raw-request
 * section opens. `bodies: null` = the call stored none (recorded before the
 * bodies were kept, or nothing was sent). A call of another stage has no such
 * section: 404.
 */
export const adminGetLlmCallPayload: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const row = id.success ? await llmCalls.getSentBodies(id.data) : null;
  if (!row || !SENT_BODY_PURPOSES.has(row.purpose)) {
    res.status(404).json({ error: 'Call not found.' });
    return;
  }
  res.json({ provider: row.provider, bodies: Array.isArray(row.sent_bodies) && row.sent_bodies.length > 0 ? row.sent_bodies : null });
};

/** The longest a rerun waits for the provider: under the 230 s limit of the Azure front end, so the route answers first. */
const RERUN_TIMEOUT_MS = 180_000;

/** A saved rerun as the comparison screen reads it: the field names of a call, so the same token tiles show both sides. */
function toAdminRerun(r: llmCallReruns.LlmCallRerunRow) {
  return {
    id: r.id,
    createdAt: r.created_at,
    callId: r.call_id,
    turn: r.turn,
    fromModel: r.from_model,
    model: r.model,
    response: r.response,
    durationMs: r.duration_ms,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    thinkingTokens: r.thinking_tokens,
    cachedTokens: r.cached_tokens,
    cacheWriteTokens: r.cache_write_5m_tokens + r.cache_write_1h_tokens,
    cacheWrite5mTokens: r.cache_write_5m_tokens,
    cacheWrite1hTokens: r.cache_write_1h_tokens,
    inputPricePerToken: r.input_price_per_token,
    outputPricePerToken: r.output_price_per_token,
    thinkingPricePerToken: r.thinking_price_per_token,
    cachedPricePerToken: r.cached_price_per_token,
    cacheWrite5mPricePerToken: r.cache_write_5m_price_per_token,
    cacheWrite1hPricePerToken: r.cache_write_1h_price_per_token,
    cost: r.cost,
    judgment: toAdminJudgment(r),
  };
}

/** The judgment of a saved run as the screen reads it; null while the run is not judged yet. */
function toAdminJudgment(r: { judgment_verdict: JudgmentVerdict | null; judgment_reason: string | null; judged_at: Date | null }) {
  return r.judgment_verdict ? { verdict: r.judgment_verdict, reason: r.judgment_reason ?? '', judgedAt: r.judged_at } : null;
}

/**
 * GET /api/admin/llm-calls/:id/rerun-options — whether the model comparison
 * screen can send this call again, how many of its turns store a request, and
 * the models it can be sent to (openspec `admin-model-comparison`). Never
 * returns a request body.
 */
export const adminGetLlmCallRerunOptions: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const row = id.success ? await llmCalls.getSentBodies(id.data) : null;
  if (!row) {
    res.status(404).json({ error: 'Call not found.' });
    return;
  }
  const eligibility = rerunEligibility({ purpose: row.purpose, provider: row.provider, sentBodies: row.sent_bodies });
  if (!eligibility.ok) {
    res.json({ rerunnable: false, reason: eligibility.reason });
    return;
  }
  res.json({ rerunnable: true, turns: eligibility.turns, models: rerunModelsFor(row.provider, availableModelOptions()) });
};

const RerunBodySchema = z.object({ model: z.string().min(1).max(80), turn: z.number().int().min(1).max(1000) });

/**
 * What a rerun reads and writes for real: the stored call, the model list, the
 * Anthropic send on the platform's own key (never an accountant's dedicated
 * key — the rerun is the admin's experiment), the price list, the reruns table
 * and the audit trail. The audit event carries no client id, so it stays out
 * of the client's conversation trace.
 */
function rerunDeps(adminUserId: string | null): RerunDeps<llmCallReruns.LlmCallRerunRow> {
  return {
    getCall: (callId) => llmCalls.getSentBodies(callId),
    availableModels: () => availableModelOptions(),
    send: async (body) => {
      const response = await sendAnthropicBody(body as unknown as Parameters<typeof sendAnthropicBody>[0], { timeoutMs: RERUN_TIMEOUT_MS, cacheTtl: cacheTtlOfBody(body) });
      return { answer: response as RerunAnswer, usage: usageFromResponse(response) };
    },
    pricing: (model) => getPricingForModel(model),
    save: (run) => llmCallReruns.insert(run),
    audit: ({ callId, ...detail }) =>
      recordAudit({ actorType: 'admin', action: 'admin.llm_call_rerun', actorUserId: adminUserId, targetType: 'llm_call', targetId: callId, detail }),
    now: () => Date.now(),
  };
}

/**
 * POST /api/admin/llm-calls/:id/rerun — sends the stored request of one turn
 * of a planner call again with only the model changed, saves the answer and
 * returns it (openspec `admin-model-comparison`). The work is `executeRerun`
 * (callRerun.ts): no tool runs, nothing reaches the client, no `llm_calls`
 * row is written. 409 names why the call cannot be rerun; 400 a model or a
 * turn outside what the call offers; 502 carries the provider's error text.
 */
export const adminRerunLlmCall: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: 'Call not found.' });
    return;
  }
  const parsed = RerunBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'A model and a turn are required.' });
    return;
  }
  const adminUserId = req.realUserId ?? null;
  const outcome = await executeRerun(rerunDeps(adminUserId), { callId: id.data, ...parsed.data, adminUserId });
  if (outcome.status === 200) {
    logger.info('llm call rerun', { adminUserId, callId: id.data, turn: parsed.data.turn, model: parsed.data.model, rerunId: outcome.run.id });
    res.json({ run: toAdminRerun(outcome.run) });
    return;
  }
  if (outcome.status === 404) res.status(404).json({ error: 'Call not found.' });
  else if (outcome.status === 409) res.status(409).json({ error: 'This call cannot be rerun.', reason: outcome.reason });
  else res.status(outcome.status).json({ error: outcome.error });
};

/** GET /api/admin/llm-calls/:id/reruns — every saved rerun of one call, all its turns, newest first. */
export const adminListLlmCallReruns: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: 'Call not found.' });
    return;
  }
  res.json({ runs: (await llmCallReruns.listForCall(id.data)).map(toAdminRerun) });
};

const SavedRunsQuerySchema = z.object({ before: z.coerce.date().optional(), judged: z.enum(['true', 'false']).optional() });
const SAVED_RUNS_PAGE = 50;

/**
 * GET /api/admin/llm-call-reruns — the saved reruns, newest first, one entry
 * per run, 50 per page; pass the last entry's `createdAt` back as ?before=
 * for the next page. ?judged=false keeps the runs that wait for a judgment
 * (what a judging session asks for). No answers in this list.
 */
export const adminListRerunCalls: RequestHandler = async (req, res) => {
  const parsed = SavedRunsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid filters.' });
    return;
  }
  const judged = parsed.data.judged === undefined ? undefined : parsed.data.judged === 'true';
  const rows = await llmCallReruns.listRuns({ before: parsed.data.before, limit: SAVED_RUNS_PAGE, judged });
  res.json({
    runs: rows.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      callId: r.call_id,
      turn: r.turn,
      callTurns: r.call_turns,
      callCreatedAt: r.call_created_at,
      clientName: r.client_name,
      fromModel: r.from_model,
      model: r.model,
      runNumber: r.run_number,
      runsOnModel: r.runs_on_model,
      judgment: toAdminJudgment(r),
    })),
    nextBefore: rows.length === SAVED_RUNS_PAGE ? (rows[rows.length - 1]?.created_at ?? null) : null,
  });
};

/**
 * GET /api/admin/llm-call-reruns/summary — the judgments counted per pair of
 * original model and rerun model, over every saved run (not only the page the
 * list shows), the pair of the newest run first. "Not judged yet" is
 * `total - equal - different`. Each pair also carries `checks`, the line of
 * its rule checks (openspec `model-comparison-checks`): how many of its runs
 * are checked, and in how many answers each model failed at least one check.
 */
export const adminGetRerunSummary: RequestHandler = async (_req, res) => {
  const [rows, checks] = await Promise.all([llmCallReruns.judgmentSummary(), pairChecksSummaries()]);
  res.json({
    pairs: rows.map((r) => ({
      fromModel: r.from_model,
      model: r.model,
      total: r.total,
      equal: r.equal,
      different: r.different,
      checks: toPairChecksSummary(checks.get(`${r.from_model} ${r.model}`), r.total),
    })),
  });
};

/**
 * GET /api/admin/llm-call-reruns/:runId — one comparison by the id of its
 * saved run, in one answer: the run (answer, tokens, cost, its number among
 * the runs of its call, turn and model, its judgment), what names its call,
 * and `original` — the original answer of the same turn, in the format of the
 * run's answer (openspec `admin-model-comparison`). It is what a Claude Code
 * session reads for a pasted comparison link (#/compare/<callId>/<runId>).
 * `checks` holds the saved rule checks of the two answers (openspec
 * `model-comparison-checks`), each side null while it has none.
 * No prompt here: GET /api/admin/llm-calls/:id has what the model was asked.
 */
export const adminGetLlmCallRerun: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.runId);
  const row = id.success ? await llmCallReruns.getComparison(id.data) : null;
  if (!row) {
    res.status(404).json({ error: 'Run not found.' });
    return;
  }
  res.json({
    run: { ...toAdminRerun(row), runNumber: row.run_number, runsOnModel: row.runs_on_model },
    call: { id: row.call_id, createdAt: row.call_created_at, clientName: row.client_name, model: row.from_model, turns: row.call_turns },
    original: originalAnswerOfTurn(row.call_response, row.turn),
    checks: await checksOfComparison({ callId: row.call_id, turn: row.turn, runId: row.id }),
  });
};

const JudgmentBodySchema = z.object({ verdict: z.enum(JUDGMENT_VERDICTS), reason: z.unknown() });

/**
 * PUT /api/admin/llm-call-reruns/:runId/judgment — writes the judgment of one
 * saved run, `{ verdict: 'equal' | 'different', reason }`, in place of any
 * earlier one, and returns the run (openspec `admin-model-comparison`). This
 * route is the only writer of a judgment: the app never computes one; a Claude
 * Code session that works in the admin's session calls it. The work is
 * `executeJudgment` (callRerun.ts): nothing is sent to a model and nothing
 * changes for a client. 404 for a run that does not exist, 400 for a verdict
 * outside the two values and for a missing, empty or too long reason.
 */
export const adminJudgeLlmCallRerun: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.runId);
  if (!id.success) {
    res.status(404).json({ error: 'Run not found.' });
    return;
  }
  const parsed = JudgmentBodySchema.safeParse(req.body);
  const reason = parsed.success ? judgmentReasonOf(parsed.data.reason) : null;
  if (!parsed.success || reason === null) {
    res.status(400).json({ error: "A verdict ('equal' or 'different') and a reason of 1 to 2000 characters are required." });
    return;
  }
  const adminUserId = req.realUserId ?? null;
  const outcome = await executeJudgment(
    {
      setJudgment: (runId, judgment) => llmCallReruns.setJudgment(runId, judgment),
      // No client id, so the event stays out of the client's conversation trace.
      audit: ({ callId, ...detail }) =>
        recordAudit({ actorType: 'admin', action: 'admin.llm_call_rerun_judged', actorUserId: adminUserId, targetType: 'llm_call', targetId: callId, detail }),
    },
    { runId: id.data, verdict: parsed.data.verdict, reason, adminUserId },
  );
  if (outcome.status === 404) {
    res.status(404).json({ error: 'Run not found.' });
    return;
  }
  logger.info('llm call rerun judged', { adminUserId, rerunId: id.data, verdict: parsed.data.verdict });
  res.json({ run: toAdminRerun(outcome.run) });
};

/** The cache map of a call as the call page shows it; null when the call gets none. */
async function cacheMapOfCall(callId: string): Promise<CacheMapView | null> {
  const row = await llmCalls.getCacheMapRow(callId);
  return row ? cacheMapViewOfCallRow(row) : null;
}

/** GET /api/admin/llm-calls/:id — one call with the exact request payload and the raw response. */
export const adminGetLlmCall: RequestHandler = async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const row = id.success ? await llmCalls.getById(id.data) : null;
  if (!row) {
    res.status(404).json({ error: 'Call not found.' });
    return;
  }
  const client = row.client_id ? await clients.getAnyById(row.client_id) : null;
  res.json({
    call: {
      ...toAdminCall(row),
      clientName: client?.name ?? null,
      // Which parts of the first turn were read from the prompt cache (openspec `planner-cache-block-map`); null when the call gets no cache map.
      cacheMap: await cacheMapOfCall(row.id),
      request: row.request,
      response: row.response,
      // The provider's usage block(s) as returned, one per model turn; null when none was recorded.
      rawUsage: row.raw_usage,
      // The token counts of every model turn, worked out from the raw usage (openspec `token-tiles-cost-and-per-turn`).
      turnUsage: turnUsagesOf(row.provider, row.raw_usage, row.cache_ttl),
      names: await callNames(row.client_id),
    },
  });
};

/**
 * The names behind the ids a tool-call answer mentions (openspec
 * `conversation-trace`, "names beside ids"): the client's checklist items and
 * received files, id → name, so the call modal labels `document_id` /
 * `file_id` arguments without another request. Empty for a call with no client.
 */
async function callNames(clientId: string | null): Promise<{ documents: Record<string, string>; files: Record<string, string> }> {
  if (!clientId) return { documents: {}, files: {} };
  const [documents, files] = await Promise.all([clientDocuments.listForClient(clientId), clientFiles.listForClient(clientId)]);
  return {
    documents: Object.fromEntries(documents.map((d) => [d.id, d.name])),
    files: Object.fromEntries(files.map((f) => [f.id, f.label ?? f.filename])),
  };
}
