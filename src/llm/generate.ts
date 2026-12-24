import { ApiError, type GenerateContentResponse } from '@google/genai';
import { APP_VERSION } from '../config/appVersion.js';
import Anthropic from '@anthropic-ai/sdk';
import { genaiClient } from './client.js';
import { providerForModel } from './modelSettings.js';
import { cacheWriteRowFields, computeCost, getPricingForModel, type CacheTtl } from './pricing.js';
import { geminiBodyOf, requestForLog, responseForLog, sentBodiesForRow, SENT_BODY_PURPOSES, type ToolContinuation } from './requestLog.js';
import type { TranscriptItem } from './toolLoop.js';
import { geminiContentsOf, geminiTranscriptContents } from './toolTransport.js';
import { generateContentAnthropic } from './anthropic.js';
import { generateContentOpenAI, OpenAiApiError } from './openai.js';
import * as llmCalls from '../db/queries/llmCalls.js';
import { assertWithinBudget, LlmBudgetExceededError, noteSpend } from './budget.js';
import { restoreStepOf, sentCacheTtlOf, traceStepLinksOf, traceStepsEnabled, translateStepOf, translationOf, type InputBlocks, type Translation } from './wireRequest.js';
import { recordAudit } from '../audit/audit.js';
import { resolveAnthropicKeys, setKeyAside } from './anthropicKeys.js';
import { requestCacheBlockMap } from './cacheBlockMapRequest.js';
import { runAttempts } from './keyAttempts.js';
import { dedicatedKeyRejectionOf, isKeyHeld, keyHoldReason, type AccountantKeyState } from './outageRules.js';
import { ProviderHeldError } from './providerOutage.js';
import { keySwitchStepOf } from './wireRequest.js';
import { appendFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { logger } from '../util/logger.js';

// Transient LLM-API failures: rate limit, server error, overloaded ("high demand"),
// timeout, and Gemini's 499 CANCELLED ("The operation was cancelled."), which the
// preview models return for a slow request that the server gave up on.
const RETRYABLE_STATUSES = new Set([429, 499, 500, 503, 504]);
const MAX_ATTEMPTS = 5;
const BASE_DELAY_MS = 2_000;

/**
 * Per-attempt deadline. Without it each attempt inherits undici's 300s default
 * headers timeout, so a dead socket (connection made, server never answers)
 * hangs the drafting pipeline for 5 minutes per attempt. The SDK enforces this
 * by aborting the fetch, which surfaces as an AbortError.
 */
const ATTEMPT_TIMEOUT_MS = 60_000;

/**
 * Transport-level failures (the request never got an HTTP response): undici
 * wraps them all in a bare `TypeError: fetch failed` — e.g. a stale keep-alive
 * socket reset by Google's edge after an idle gap, or a DNS/TLS blip. Always
 * safe to retry, since the server never saw the request.
 */
function isNetworkError(err: unknown): boolean {
  return err instanceof TypeError && err.message.includes('fetch failed');
}

/**
 * Our ATTEMPT_TIMEOUT_MS firing: the Gemini SDK aborts the fetch (DOMException
 * named AbortError); the OpenAI path uses AbortSignal.timeout, which rejects
 * with TimeoutError. We never pass a caller abortSignal, so any abort seen
 * here is the timeout — retry on a fresh connection.
 */
function isTimeoutAbort(err: unknown): boolean {
  return err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type GeminiRequest = Parameters<typeof genaiClient.models.generateContent>[0];

/**
 * A Gemini-shaped request plus, for a tool-call stage, the loop rule the call
 * record stores (requestLog.ts `ToolContinuation`) and the transcript of the
 * turns so far (toolLoop.ts): model turns, tool results and corrective notes,
 * replayed after the prompt by every adapter in its own shape.
 */
export type LlmRequest = GeminiRequest & {
  continuation?: ToolContinuation;
  transcript?: readonly TranscriptItem[];
  /**
   * The admin's Anthropic cache lifetime at call time (openspec
   * `llm-model-settings`), set by runLlmCall; absent = the default. Only an
   * Anthropic request with system instructions uses it (wireRequest.ts,
   * sentCacheTtlOf).
   */
  cacheTtl?: CacheTtl;
  /**
   * The block cuts of a string input and the end of its reusable start
   * (openspec `planner-prompt-caching`), set by the planner. Only the
   * Anthropic adapter reads it (wireRequest.ts, cacheMarksOf); every other
   * provider gets the same text as one piece.
   */
  inputBlocks?: InputBlocks;
};

/**
 * Attribution for the per-call llm_calls row (049). Call sites that pass it
 * get every call recorded — exact input, response, tokens by kind, and prices
 * at call time; call sites that don't stay counters-only (llmUsage.add).
 */
export interface LlmCallLogContext {
  userId: string | null;
  agentInstanceId: string | null;
  clientId: string | null;
  /**
   * The received file the call reads, when it reads exactly one (splitting,
   * classification, extraction) — the admin trace names the file on the
   * stage chip. Omit for calls that read no single file.
   */
  clientFileId?: string | null;
  /**
   * The planning cycle the call belongs to (openspec
   * `discarded-message-analytics`): the draft the cycle schedules carries the
   * same id, so a draft's cost is the sum of its cycle's rows. Planner only.
   */
  planRunId?: string | null;
  /**
   * The client message the call reads, when it screens one (the
   * `injection_detection_llm` call on a message's text) — the admin trace
   * shows the call in that message's block (openspec
   * `conversation-step-blocks`). Omit for every other call.
   */
  messageId?: string | null;
  /**
   * The turn of the planner run the call belongs to, when the call is not the
   * planner's own: the `message_judge` call names the turn whose message it
   * judges, so the admin trace shows it under the line of that turn (openspec
   * `conversation-step-blocks`). Omit for every other call.
   */
  planTurn?: number | null;
  /**
   * The id of the call's llm_calls row. Callers leave it out: the call path
   * makes it before the request is sent (withCallId), so the code steps it
   * records around the call (`translate_request`, `restore_answer`,
   * `fallback_model`, `api_key_switch`) can name the call they belong to.
   */
  callId?: string;
  /** e.g. 'planner' | 'questionnaire_schema_mapping' | 'file_content_extraction' | 'file_classification'. */
  purpose: string;
  /**
   * Set on the backup model's call only (openspec `fallbacks-dashboard`):
   * the primary model the call replaced, its provider, and why the primary
   * did not serve the call ('status 400', 'timeout', 'network', 'error',
   * or 'provider held' when the primary was never tried). The row carries
   * it as the fallback mark the admin fallbacks page counts.
   */
  fallbackFrom?: { model: string; provider: string; reason: string } | null;
  /**
   * Where the row goes. Default: the llm_calls table. `{ file }` appends the
   * same row (camelCase, plus `ts`) as one JSON line to that path and never
   * touches Postgres — the evals harness uses it so a run leaves no trace in
   * production observability.
   */
  sink?: 'db' | { file: string };
}

/**
 * The log of one call with the id of its row set: the given id, else the one
 * the log already carries (a tool loop's later turns, a backup the loop
 * serves), else a fresh one. Never changes the caller's object.
 */
export function withCallId<L extends LlmCallLogContext>(log: L, callId?: string): L {
  if (callId) return { ...log, callId };
  return log.callId ? log : { ...log, callId: randomUUID() };
}

/** One llm_calls row as written to a file sink (the DB columns, camelCase). */
export type LlmCallFileRow = llmCalls.InsertLlmCall & { ts: string };

/**
 * Persists one llm_calls row for a finished generateWithRetry invocation
 * (success or final failure). Fire-and-forget from the retry loop: a logging
 * failure must never fail — or delay — the call itself.
 */
export async function recordLlmCall(
  log: LlmCallLogContext,
  request: LlmRequest,
  provider: string,
  translation: Translation | null,
  startedAt: number,
  attempts: number,
  outcome: { response: GenerateContentResponse; traceSteps: boolean } | { error: unknown; /** The bodies of the turns sent before the failure (a tool loop). */ sentBodies?: unknown[] },
  /** The last 4 characters of the accountant's dedicated Anthropic key the call was sent on; null for the generic key and other providers. */
  keyHint: string | null = null,
): Promise<void> {
  try {
    const usage =
      'response' in outcome
        ? usageFromResponse(outcome.response)
        : { inputTokens: 0, outputTokens: 0, thinkingTokens: 0, cachedTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 };
    const pricing = await getPricingForModel(request.model);
    // The lifetime the request asked the cache for, from what was sent: a
    // later change of the admin setting never rewrites the row.
    const cacheTtl = sentCacheTtlOf(provider, request);
    const row: llmCalls.InsertLlmCall = {
      userId: log.userId,
      agentInstanceId: log.agentInstanceId,
      clientId: log.clientId,
      clientFileId: log.clientFileId ?? null,
      planRunId: log.planRunId ?? null,
      // Only a screen call of a client message names one; the key is left out of every other row.
      ...(log.messageId ? { messageId: log.messageId } : {}),
      ...(log.planTurn ? { planTurn: log.planTurn } : {}),
      appVersion: APP_VERSION,
      purpose: log.purpose,
      provider,
      model: request.model,
      fallbackFromModel: log.fallbackFrom?.model ?? null,
      fallbackFromProvider: log.fallbackFrom?.provider ?? null,
      fallbackReason: log.fallbackFrom?.reason ?? null,
      dedicatedKeyHint: keyHint,
      status: 'response' in outcome ? 'ok' : 'error',
      error:
        'error' in outcome
          ? (outcome.error instanceof Error ? outcome.error.message : String(outcome.error)).slice(0, 2000)
          : null,
      attempts,
      durationMs: Date.now() - startedAt,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      thinkingTokens: usage.thinkingTokens,
      cachedTokens: usage.cachedTokens,
      // One call can write with both lifetimes (the moving mark is always 5 minutes): a count and a rate for each.
      ...cacheWriteRowFields(pricing, usage, cacheTtl),
      cacheTtl,
      rawUsage: 'response' in outcome ? rawUsageOf(outcome.response) : null,
      // The request body of every turn as sent (openspec `llm-call-modal-raw-payload`): planner rows of the table only, never the harness file.
      sentBodies: !log.sink || log.sink === 'db' ? sentBodiesForRow(log.purpose, outcome) : null,
      inputPricePerToken: pricing?.inputCostPerToken ?? null,
      outputPricePerToken: pricing?.outputCostPerToken ?? null,
      thinkingPricePerToken: pricing?.thinkingCostPerToken ?? null,
      cachedPricePerToken: pricing?.cachedCostPerToken ?? null,
      cost: pricing ? computeCost(pricing, usage) : null,
      request: requestForLog(request, translation ? (translation.sent as unknown as Record<string, unknown>) : null),
      response: 'response' in outcome ? responseForLog(outcome.response) : null,
    };
    if (log.sink && log.sink !== 'db') {
      const line: LlmCallFileRow = { ts: new Date().toISOString(), ...row };
      await appendFile(log.sink.file, `${JSON.stringify(line)}\n`, 'utf8');
      return;
    }
    noteSpend(log.agentInstanceId, row.cost);
    // The row takes the id the call path made before the call, so the code steps recorded around the call already name it.
    const callId = await llmCalls.insert(row, log.callId);
    // The cache map of the call is worked out in the background (openspec `planner-cache-block-map`); this never throws and is not awaited.
    void requestCacheBlockMap(callId, row);
    // The adapter put nulls back into the answer (Anthropic, schema stages):
    // the second code step of the translation, timestamped after the call row.
    const restoreStep = 'response' in outcome && outcome.traceSteps ? restoreStepOf(outcome.response, provider, log.purpose, request.model) : null;
    if (restoreStep) {
      recordAudit({ actorType: 'system', severity: 'info', agentInstanceId: log.agentInstanceId, clientId: log.clientId, ...traceStepLinksOf(log, callId), ...restoreStep });
    }
  } catch (err) {
    logger.error('llm call logging failed', err, { purpose: log.purpose, clientId: log.clientId });
  }
}

/** Exponential backoff with jitter: ~2s, 4s, 8s, 16s between the 5 attempts. */
export async function generateWithRetry(
  request: LlmRequest,
  log?: LlmCallLogContext,
): Promise<GenerateContentResponse> {
  return (await generateWithRetryDetailed(request, log)).response;
}

/**
 * Why a call failed, for the fallback step and the log: the HTTP status the
 * provider answered, or 'timeout' / 'network' when it never answered, or
 * 'error' for anything else, plus the error text.
 */
export function failureReasonOf(err: unknown): { kind: number | 'timeout' | 'network' | 'error'; message: string } {
  const status =
    err instanceof ApiError || err instanceof OpenAiApiError
      ? err.status
      : err instanceof Anthropic.APIError && typeof err.status === 'number'
        ? err.status
        : null;
  const message = err instanceof Error ? err.message : String(err);
  if (status !== null) return { kind: status, message };
  if (isTimeoutAbort(err)) return { kind: 'timeout', message };
  if (isNetworkError(err) || err instanceof Anthropic.APIConnectionError) return { kind: 'network', message };
  return { kind: 'error', message };
}

/**
 * True when the provider failed to serve the call — an API error of any
 * status, a timeout, or a transport failure — i.e. the primary "did not
 * answer" and a backup model may take over (openspec `llm-model-settings`).
 * False for the budget stop (nothing was sent) and for any other error.
 */
export function isProviderFailure(err: unknown): boolean {
  if (err instanceof LlmBudgetExceededError) return false;
  return (
    err instanceof ApiError ||
    err instanceof OpenAiApiError ||
    err instanceof Anthropic.APIError ||
    err instanceof Anthropic.APIConnectionError ||
    isNetworkError(err) ||
    isTimeoutAbort(err)
  );
}

/**
 * generateWithRetry plus how many provider round trips the answer took.
 * `maxAttempts` caps the loop (default MAX_ATTEMPTS); a stage with a backup
 * model gives its primary only 2, one attempt and one retry, before falling
 * back (llmCall.ts · runWithBackup).
 */
export interface RetryOptions {
  /** Write the llm_calls row for this exchange (default). The tool loop records one row for all its turns itself. */
  record?: boolean;
  /** Record the `translate_request` trace step (default). The tool loop records it on its first turn only. */
  translateStep?: boolean;
}

/**
 * The Anthropic keys of a call (openspec `accountant-anthropic-key`): the
 * dedicated keys of the call's accountant, read fresh, when the request goes
 * to Anthropic for an accountant and is logged to the database. Every other
 * call — another provider, the evals harness (file sink), the provider probe
 * (no accountant) — uses the generic key.
 */
export async function keysForCall(provider: string, log: LlmCallLogContext | undefined): Promise<AccountantKeyState> {
  if (provider !== 'anthropic' || !log?.userId || (log.sink && log.sink !== 'db')) return { dedicated: false };
  return resolveAnthropicKeys(log.userId);
}

export async function generateWithRetryDetailed(
  request: LlmRequest,
  log?: LlmCallLogContext,
  maxAttempts: number = MAX_ATTEMPTS,
  opts: RetryOptions = {},
): Promise<{ response: GenerateContentResponse; attempts: number; provider: string; keyHint: string | null }> {
  const record = opts.record !== false;
  // The id of the call's row, made now: the steps below are written before the row exists.
  if (log) log = withCallId(log);
  const timedRequest: LlmRequest = {
    ...request,
    config: {
      ...request.config,
      httpOptions: { timeout: ATTEMPT_TIMEOUT_MS, ...request.config?.httpOptions },
    },
  };
  // The Gemini SDK gets the request without the loop keys, the transcript
  // replayed as turns after the prompt (toolTransport.ts); the adapters read
  // the transcript themselves.
  const { continuation: _continuation, cacheTtl: _cacheTtl, inputBlocks: _inputBlocks, transcript, ...providerRequest } = timedRequest;
  void _continuation;
  void _cacheTtl;
  void _inputBlocks;
  const geminiRequest: GeminiRequest =
    transcript && transcript.length > 0
      ? { ...providerRequest, contents: [...geminiContentsOf(providerRequest.contents), ...geminiTranscriptContents(transcript)] }
      : providerRequest;
  // GPT/Claude models ride the same retry loop but are served by their own
  // APIs; each translation layer keeps the request/response Gemini-shaped.
  const provider = providerForModel(timedRequest.model);
  // Budget kill switch (budget.ts): a production call (DB-logged) is refused
  // before it is sent once today's ceiling is reached. Harness calls (file
  // sink) carry their own cap and are exempt.
  if (log && (!log.sink || log.sink === 'db')) {
    await assertWithinBudget({ purpose: log.purpose, agentInstanceId: log.agentInstanceId, clientId: log.clientId });
  }
  // What the provider adapter changes before sending (null for Gemini). The
  // sent copy lands in the call row; the changes are a code step of the
  // client's trace, recorded once per call (every attempt sends the same
  // request) and only for a DB-logged call of a client (openspec
  // `conversation-trace`, "adapter translations are code steps").
  const translation = translationOf(provider, timedRequest);
  const traceSteps = traceStepsEnabled(log);
  const translateStep = traceSteps && opts.translateStep !== false ? translateStepOf(translation, log!.purpose, timedRequest.model) : null;
  if (translateStep) {
    recordAudit({ actorType: 'system', severity: 'info', agentInstanceId: log!.agentInstanceId, clientId: log!.clientId, ...traceStepLinksOf(log), ...translateStep });
  }
  const startedAt = Date.now();
  const statusOf = (err: unknown): number | null =>
    err instanceof ApiError || err instanceof OpenAiApiError
      ? err.status
      : err instanceof Anthropic.APIError && typeof err.status === 'number'
        ? err.status
        : null;
  // An accountant with dedicated Anthropic keys is served by those keys only
  // (openspec `accountant-anthropic-key`); the attempt loop walks them.
  const keys = await keysForCall(provider, log);
  // The body of the newest attempt, as handed to the provider (openspec `llm-call-modal-raw-payload`).
  // Kept only for a stage whose row stores it, so no other answer or error carries a copy of its request.
  const keepsBody = log !== undefined && SENT_BODY_PURPOSES.has(log.purpose);
  let sentBody: unknown;
  const noteBody = (body: unknown) => {
    if (keepsBody) sentBody = body;
  };
  const outcome = await runAttempts<GenerateContentResponse>({
    keys,
    maxAttempts,
    send: (key) => {
      // The rule that cannot bend: never the generic key for such an accountant.
      if (keys.dedicated && !key) throw new Error('a call of an accountant with dedicated Anthropic keys was about to use the generic key');
      if (provider === 'openai') return generateContentOpenAI(timedRequest, noteBody);
      if (provider === 'anthropic') return generateContentAnthropic(timedRequest, key?.apiKey, noteBody);
      noteBody(geminiBodyOf(geminiRequest));
      return genaiClient.models.generateContent(geminiRequest);
    },
    isRetryable: (err) => {
      const apiStatus = statusOf(err);
      return (
        (apiStatus !== null && RETRYABLE_STATUSES.has(apiStatus)) ||
        isNetworkError(err) ||
        isTimeoutAbort(err) ||
        // The Anthropic SDK wraps transport failures/timeouts in its own classes.
        err instanceof Anthropic.APIConnectionError
      );
    },
    rejectionOf: dedicatedKeyRejectionOf,
    setAside: (key, kind, message) => (keys.dedicated ? setKeyAside(keys.userId, key.slot, key.hint, kind, message) : Promise.resolve()),
    onKeyChange: (from, to, kind, message) => {
      logger.warn('LLM call moved to the accountant\'s other dedicated key', {
        purpose: log?.purpose,
        clientId: log?.clientId ?? null,
        from: `${from.slot} ····${from.hint}`,
        to: `${to.slot} ····${to.hint}`,
        kind,
      });
      if (traceSteps) {
        recordAudit({
          actorType: 'system',
          severity: 'warning',
          agentInstanceId: log!.agentInstanceId,
          clientId: log!.clientId,
          ...traceStepLinksOf(log),
          ...keySwitchStepOf(log!.purpose, timedRequest.model, from, to, kind, message),
        });
      }
    },
    backoff: async (attempt, err) => {
      const delayMs = Math.round(BASE_DELAY_MS * 2 ** attempt * (0.5 + Math.random() * 0.5));
      logger.warn('LLM call failed, retrying', {
        status: statusOf(err) ?? (isTimeoutAbort(err) ? 'timeout' : 'network'),
        cause: err instanceof Error && err.cause instanceof Error ? err.cause.message : undefined,
        attempt,
        delayMs,
      });
      await sleep(delayMs);
    },
    heldError: (kind, message) => {
      // No usable key: the stage holds its work, as under a provider hold, for this accountant only.
      const reason = kind ? { kind, message } : isKeyHeld(keys) ? keyHoldReason(keys) : { kind: 'auth' as const, message };
      return new ProviderHeldError('anthropic', reason.kind, reason.message, keys.dedicated ? keys.userId : null);
    },
  });
  const keyHint = outcome.key?.hint ?? null;
  if (!outcome.ok) {
    // The last attempt's body rides on the error, for the row of a call that failed for good.
    if (sentBody !== undefined && typeof outcome.error === 'object' && outcome.error !== null) (outcome.error as { sentBody?: unknown }).sentBody = sentBody;
    // attempts 0: refused before any request (no usable key) — nothing was sent, so there is no call to record.
    if (log && record && outcome.attempts > 0) void recordLlmCall(log, timedRequest, provider, translation, startedAt, outcome.attempts, { error: outcome.error }, keyHint);
    throw outcome.error;
  }
  const response = outcome.value;
  // The body of the attempt that was answered rides on the answer, like the raw usage.
  if (sentBody !== undefined) (response as { sentBodies?: unknown[] }).sentBodies = [sentBody];
  // DB sink: fire-and-forget (logging never delays the call). File sink
  // (the evals harness): awaited, so a process that exits right after its
  // last answer still has every row on disk. The restore step (the nulls
  // the adapter put back) is recorded inside, after the call row, so the
  // trace reads translate → call → restore.
  if (log && record) {
    const recorded = recordLlmCall(log, timedRequest, provider, translation, startedAt, outcome.attempts, { response, traceSteps }, keyHint);
    if (log.sink && log.sink !== 'db') await recorded;
    else void recorded;
  }
  return { response, attempts: outcome.attempts, provider, keyHint };
}

export interface GeminiUsage {
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  /** Prompt-cache read tokens — a SUBSET of inputTokens, billed at the cached rate. */
  cachedTokens: number;
  /** Prompt-cache write tokens per lifetime: SUBSETS of inputTokens, billed at the cache-write rates (openspec `llm-call-cache-usage`). */
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
}

/** The adapters' own fields on usageMetadata (anthropic.ts, the tool loop's summed answer). */
interface CacheUsageFields {
  cacheWrite5mTokenCount?: number;
  cacheWrite1hTokenCount?: number;
}

/**
 * The provider's usage block(s) of an answer, unchanged: what the adapter or
 * the tool loop put on `rawUsage`, else Gemini's own usageMetadata (the
 * Gemini SDK answer is the provider's answer). Null when there is none.
 */
export function rawUsageOf(response: GenerateContentResponse): unknown[] | null {
  const raw = (response as { rawUsage?: unknown }).rawUsage;
  if (Array.isArray(raw)) return raw.length > 0 ? raw : null;
  return response.usageMetadata ? [response.usageMetadata] : null;
}

/** candidatesTokenCount is the visible output only; thinking tokens are
 *  reported separately (and bill at the output rate). cachedContentTokenCount
 *  is included in promptTokenCount on every provider's translation layer. */
export function usageFromResponse(response: GenerateContentResponse): GeminiUsage {
  const meta = response.usageMetadata;
  return {
    inputTokens: meta?.promptTokenCount ?? 0,
    outputTokens: meta?.candidatesTokenCount ?? 0,
    thinkingTokens: meta?.thoughtsTokenCount ?? 0,
    cachedTokens: meta?.cachedContentTokenCount ?? 0,
    cacheWrite5mTokens: (meta as CacheUsageFields | undefined)?.cacheWrite5mTokenCount ?? 0,
    cacheWrite1hTokens: (meta as CacheUsageFields | undefined)?.cacheWrite1hTokenCount ?? 0,
  };
}
