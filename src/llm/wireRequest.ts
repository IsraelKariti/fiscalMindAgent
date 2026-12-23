/**
 * What a provider adapter actually sends, computed from the same pure
 * translators the adapters use (openspec `conversation-trace`, "the call
 * record keeps the request as the provider received it"). Pure: no env, DB
 * or network imports, so the tests can pin the sent shapes.
 *
 * The Gemini SDK sends the request exactly as declared, so Gemini has no
 * sent copy (null). Anthropic and OpenAI get their schema / tools from here
 * (one source), and the retry loop stores the result as `request.sent` of the
 * llm_calls row and records the changes as the `translate_request` trace step.
 */

import { DEFAULT_CACHE_TTL, type CacheTtl } from './cost.js';
import { emptySchemaChanges, schemaChanged, toAnthropicSchema, type SchemaChanges } from './anthropicSchema.js';
import { declaredToolsOf } from './requestLog.js';
import { toAnthropicTools, toOpenAiTools } from './toolTransport.js';

/**
 * How a stage's input text is cut into blocks for a provider that caches only
 * where a request marks a block end (Anthropic; openspec
 * `planner-prompt-caching`). `cuts` are the character offsets where a new
 * block starts, ascending; `cacheBoundaries` are the indexes of the blocks
 * that end a reusable start of the input, ascending, at most two (the
 * planner's earlier conversation, then its stable sections — openspec
 * `planner-per-run-cache-mark`); empty when there is none. The text is one
 * string for every provider.
 */
export interface InputBlocks {
  cuts: number[];
  cacheBoundaries: number[];
}

/** The most boundaries a stage may declare: with the instructions mark and the moving mark that is the provider's four. */
export const MAX_INPUT_BOUNDARIES = 2;

/** The lifetime of the mark that moves along a tool loop: its turns are seconds apart and nothing after it is reused by a later call. */
export const LOOP_CACHE_TTL: CacheTtl = '5m';

/** One prompt-cache mark of an Anthropic request: where it sits and the lifetime it asks for. */
export interface CacheMark {
  /** 'system': the instructions (covers the tools too). 'input': the block of the input at `block`. 'last_message': the last block of the newest message of the request. */
  at: 'system' | 'input' | 'last_message';
  /** The index of the marked input block ('input' only). */
  block?: number;
  ttl: CacheTtl;
}

/** The input text as its blocks: cut at every valid offset, never an empty block. */
export function splitInputBlocks(contents: string, blocks: InputBlocks | undefined): string[] {
  if (!blocks || contents === '') return [contents];
  const parts: string[] = [];
  let from = 0;
  for (const cut of blocks.cuts) {
    if (!Number.isInteger(cut) || cut <= from || cut >= contents.length) continue;
    parts.push(contents.slice(from, cut));
    from = cut;
  }
  parts.push(contents.slice(from));
  return parts;
}

/**
 * The cache marks an Anthropic request carries, in request order (openspec
 * `llm-call-cache-usage`); none for any other provider. One source for the
 * adapter (what it sends) and the call row's sent copy (what it says).
 *
 *  - the instructions, with the admin's lifetime — every request that has them;
 *  - the end of each reusable start of the input, with the admin's lifetime —
 *    the ones the stage declared (`inputBlocks.cacheBoundaries`, at most two);
 *  - the end of the newest message, always 5 minutes — a tool-loop stage only:
 *    the next turn of the same run reads everything this turn sent.
 *
 * At most four marks (the provider's limit), and a longer lifetime never
 * follows a shorter one: admin, admin, admin, 5 minutes.
 */
export function cacheMarksOf(provider: string, request: TranslatableRequest): CacheMark[] {
  if (provider !== 'anthropic') return [];
  const marks: CacheMark[] = [];
  const systemTtl = sentCacheTtlOf(provider, request);
  if (systemTtl) marks.push({ at: 'system', ttl: systemTtl });
  const boundaries = request.inputBlocks?.cacheBoundaries;
  if (typeof request.contents === 'string' && Array.isArray(boundaries)) {
    const count = splitInputBlocks(request.contents, request.inputBlocks).length;
    let previous = -1;
    let sent = 0;
    for (const boundary of boundaries) {
      if (sent >= MAX_INPUT_BOUNDARIES) break;
      // Ascending, and at least one block after it: the newest part of the input is never a reusable start.
      if (!Number.isInteger(boundary) || boundary <= previous || boundary >= count - 1) continue;
      marks.push({ at: 'input', block: boundary, ttl: request.cacheTtl ?? DEFAULT_CACHE_TTL });
      previous = boundary;
      sent += 1;
    }
  }
  if (request.continuation) marks.push({ at: 'last_message', ttl: LOOP_CACHE_TTL });
  return marks;
}

/** One tool as the provider received it, in one shape for every provider (the modal reads this). */
export interface SentTool {
  name: string;
  description: string;
  parameters: unknown;
  strict: boolean;
}

/** The parts of the request the adapter changed before sending, as stored in `llm_calls.request.sent`. */
export interface SentRequest {
  provider: 'anthropic' | 'openai';
  /** The answer schema as sent (a stage that answers with one JSON object). */
  responseJsonSchema?: unknown;
  /** The tool set as sent (a tool-call stage). */
  tools?: SentTool[];
  /** Whether the provider enforces the schema / tools word for word. */
  strict: boolean;
  /** Declared request fields the adapter left out. */
  omitted: string[];
  /** The prompt-cache mark the adapter put on the system instructions (Anthropic); absent when it sent none. */
  cacheControl?: { type: 'ephemeral'; ttl: CacheTtl };
  /** Every prompt-cache mark the adapter sent, in request order (Anthropic); absent when it sent none. */
  cacheMarks?: CacheMark[];
}

/**
 * The cache lifetime this request asks the provider for, or null when it
 * carries no cache request (openspec `llm-call-cache-usage`): only an
 * Anthropic request with system instructions is marked — the mark caches the
 * tools and the instructions, the fixed start of the request. One source for
 * the adapter (what it sends), the sent copy and the call row (what they say).
 */
export function sentCacheTtlOf(provider: string, request: TranslatableRequest): CacheTtl | null {
  if (provider !== 'anthropic') return null;
  const system = request.config?.systemInstruction;
  if (typeof system !== 'string' || system === '') return null;
  return request.cacheTtl ?? DEFAULT_CACHE_TTL;
}

/** The sent copy plus what changed, for the `translate_request` trace step. */
export interface Translation {
  sent: SentRequest;
  changes: SchemaChanges;
  /** The schema or tool parameter schemas differ from the declared ones. */
  schemaChanged: boolean;
  /** The tools were marked strict (tool-call stages only). */
  toolsStrict: boolean;
}

/** Structural view of a Gemini-shaped request — what the translators need. */
export interface TranslatableRequest {
  model: string;
  /** The admin's cache lifetime at call time (llmCall.ts sets it); absent = the default. */
  cacheTtl?: CacheTtl;
  /** The input (a string for the stages that cut it into blocks). */
  contents?: unknown;
  /** The block cuts of the input and the end of its reusable start; absent = one block, nothing marked. */
  inputBlocks?: InputBlocks;
  /** The loop rule of a tool-loop stage; its presence is what makes the newest message carry a mark. */
  continuation?: unknown;
  config?: {
    systemInstruction?: unknown;
    temperature?: unknown;
    responseJsonSchema?: unknown;
    tools?: unknown;
  };
}

/**
 * The translation a provider adapter applies to this request, or null when
 * the provider sends it as declared (Gemini).
 */
export function translationOf(provider: string, request: TranslatableRequest): Translation | null {
  if (provider !== 'anthropic' && provider !== 'openai') return null;
  const cfg = request.config ?? {};
  const changes = emptySchemaChanges();
  const omitted = cfg.temperature !== undefined ? ['temperature'] : [];
  const tools = declaredToolsOf(cfg);
  const sent: SentRequest = { provider, strict: true, omitted };
  let toolsStrict = false;

  if (provider === 'anthropic') {
    const cacheTtl = sentCacheTtlOf(provider, request);
    if (cacheTtl) sent.cacheControl = { type: 'ephemeral', ttl: cacheTtl };
    const marks = cacheMarksOf(provider, request);
    if (marks.length > 0) sent.cacheMarks = marks;
    if (cfg.responseJsonSchema !== undefined) sent.responseJsonSchema = toAnthropicSchema(cfg.responseJsonSchema, changes);
    if (tools.length > 0) {
      // Tools go out without `strict` (toAnthropicTools): the schema is a
      // guide, not an enforced grammar — the stage's validation gates the calls.
      sent.tools = toAnthropicTools(tools, changes).map((t) => ({
        name: t.name,
        description: t.description ?? '',
        parameters: t.input_schema,
        strict: t.strict === true,
      }));
      sent.strict = false;
    }
  } else {
    // OpenAI: the answer schema goes out unchanged (strict mode accepts it);
    // tools gain additionalProperties:false and the strict flag.
    if (cfg.responseJsonSchema !== undefined) sent.responseJsonSchema = cfg.responseJsonSchema;
    if (tools.length > 0) {
      sent.tools = toOpenAiTools(tools, changes).map((t) => ({
        name: String(t.name),
        description: String(t.description ?? ''),
        parameters: t.parameters,
        strict: t.strict === true,
      }));
      toolsStrict = true;
    }
  }
  return { sent, changes, schemaChanged: schemaChanged(changes), toolsStrict };
}

/** The sent copy alone, for the call log; null when the provider sends the request as declared. */
export function sentRequestOf(provider: string, request: TranslatableRequest): SentRequest | null {
  return translationOf(provider, request)?.sent ?? null;
}

/**
 * The nullable fields an adapter filled with null on the way back, attached
 * by the Anthropic adapter to its Gemini-shaped response as `restoredFields`;
 * null when the adapter changed nothing in the answer (Gemini, OpenAI, and
 * tool-call answers).
 */
export function restoredFieldsOf(response: unknown): string[] | null {
  const fields = (response as { restoredFields?: unknown } | null)?.restoredFields;
  return Array.isArray(fields) ? fields.map(String) : null;
}

/** The `translate_request` step's detail: plain lists the step modal renders as labelled rows. */
export function translationStepDetail(translation: Translation, purpose: string, model: string): Record<string, unknown> {
  const { sent, changes } = translation;
  return {
    provider: sent.provider,
    purpose,
    model,
    schema_changed: translation.schemaChanged,
    null_removed: changes.nullRemoved,
    required_dropped: changes.requiredDropped,
    keywords_stripped: changes.keywordsStripped.map((k) => `${k.path}: ${k.keyword}`),
    additional_properties_forced: changes.additionalPropertiesForced,
    omitted: sent.omitted,
    tools_strict: translation.toolsStrict,
  };
}

/** One of the per-call code steps, as the call path records it (actor and severity added there). */
export interface TraceStep {
  action: 'translate_request' | 'restore_answer' | 'fallback_model' | 'api_key_switch';
  detail: Record<string, unknown>;
}

/** A model and its provider, as the fallback step names the two sides of a switch. */
export interface StepModel {
  model: string;
  provider: string;
}

/** Why the primary failed: the provider's HTTP status, 'timeout' / 'network' when it never answered, 'error' otherwise. */
export interface FailureReason {
  /** 'held': the primary's provider is under an outage hold (openspec `llm-provider-outage`); no request was sent to it. */
  kind: number | 'timeout' | 'network' | 'error' | 'held';
  message: string;
}

const FALLBACK_MESSAGE_CAP = 500;

/** The reason text the fallback step and the backup row's fallback mark carry: 'status 400', 'timeout', 'network', 'error' or 'provider held'. */
export function failureReasonLabel(reason: FailureReason): string {
  if (typeof reason.kind === 'number') return `status ${reason.kind}`;
  return reason.kind === 'held' ? 'provider held' : reason.kind;
}

/**
 * The `fallback_model` step (openspec `llm-model-settings`): the primary
 * model did not answer and the same request goes to the stage's backup on
 * another provider. Flat detail, so the step modal renders it as rows.
 */
export function fallbackStepOf(purpose: string, from: StepModel, reason: FailureReason, to: StepModel): TraceStep {
  return {
    action: 'fallback_model',
    detail: {
      purpose,
      from_model: from.model,
      from_provider: from.provider,
      to_model: to.model,
      to_provider: to.provider,
      failure_reason: failureReasonLabel(reason),
      failure_error: reason.message.slice(0, FALLBACK_MESSAGE_CAP),
    },
  };
}

/**
 * The `api_key_switch` step (openspec `accountant-anthropic-key`): Anthropic
 * refused one of the accountant's dedicated keys and the same request went on
 * the accountant's other key. Only the 4-character endings of the keys are
 * named. Flat detail, so the step modal renders it as rows.
 */
export function keySwitchStepOf(
  purpose: string,
  model: string,
  from: { slot: string; hint: string },
  to: { slot: string; hint: string },
  kind: string,
  message: string,
): TraceStep {
  return {
    action: 'api_key_switch',
    detail: {
      purpose,
      model,
      from_key: `${from.slot} ····${from.hint}`,
      to_key: `${to.slot} ····${to.hint}`,
      failure_reason: kind,
      failure_error: message.slice(0, FALLBACK_MESSAGE_CAP),
    },
  };
}

/** The fallback mark of a backup call's row (openspec `fallbacks-dashboard`): the primary it replaced and why. */
export interface FallbackMark {
  model: string;
  provider: string;
  reason: string;
}

/**
 * The backup call's log context: the caller's context plus the fallback mark,
 * so the backup's llm_calls row names the primary it replaced; the primary's
 * own row (already written) stays unmarked. No context (an unlogged call) →
 * nothing to mark.
 */
export function fallbackLogOf<L extends { fallbackFrom?: FallbackMark | null }>(
  log: L | undefined,
  from: StepModel,
  reason: FailureReason,
): L | undefined {
  if (!log) return undefined;
  return { ...log, fallbackFrom: { model: from.model, provider: from.provider, reason: failureReasonLabel(reason) } };
}

/** What the retry loop knows about the call's logging: the client, the sink and the file the call reads. */
export interface TraceStepLog {
  clientId: string | null;
  sink?: 'db' | { file: string };
  clientFileId?: string | null;
  /** The id of the call's llm_calls row, made before the call is sent. */
  callId?: string | null;
}

/**
 * The audit target of the code steps recorded around one call
 * (`translate_request`, `restore_answer`, `fallback_model`,
 * `api_key_switch`): the received file the call reads, when it reads one
 * (openspec `conversation-trace`, "the adapter steps of a per-file call
 * record that file"). A call that reads no single file gives no target.
 */
export function traceStepTargetOf(log: Pick<TraceStepLog, 'clientFileId'> | undefined): { targetType: 'document_file'; targetId: string } | Record<string, never> {
  return log?.clientFileId ? { targetType: 'document_file', targetId: log.clientFileId } : {};
}

/**
 * What a code step recorded around one call says about where it belongs
 * (openspec `conversation-trace`, "the adapter steps record their LLM call"):
 * the file target of traceStepTargetOf, plus the id of the call's row, so the
 * admin trace can hold the step under the row of its call. `callId` names
 * another call than the log's own: the `fallback_model` step is written from
 * the primary's log and belongs to the backup's call.
 */
export function traceStepLinksOf(
  log: Pick<TraceStepLog, 'clientFileId' | 'callId'> | undefined,
  callId: string | null | undefined = log?.callId,
): { targetType?: 'document_file'; targetId?: string; llmCallId?: string } {
  return { ...traceStepTargetOf(log), ...(callId ? { llmCallId: callId } : {}) };
}

/**
 * The translation steps are trace rows of a client, so they need a client id
 * and the DB sink; the evals harness (file sink) and client-less calls get
 * none.
 */
export function traceStepsEnabled(log: TraceStepLog | undefined): boolean {
  return Boolean(log && log.clientId && (!log.sink || log.sink === 'db'));
}

/** The `translate_request` step of a call, or null when the provider sends the request as declared. */
export function translateStepOf(translation: Translation | null, purpose: string, model: string): TraceStep | null {
  if (!translation) return null;
  return { action: 'translate_request', detail: translationStepDetail(translation, purpose, model) };
}

/** The `restore_answer` step of a call, or null when the adapter changed nothing in the answer. */
export function restoreStepOf(response: unknown, provider: string, purpose: string, model: string): TraceStep | null {
  const filled = restoredFieldsOf(response);
  if (!filled) return null;
  return { action: 'restore_answer', detail: { provider, purpose, model, filled } };
}

/**
 * Every translation step one call records, in trace order (the call row sits
 * between the two). The decision table the tests pin: Anthropic schema stage
 * → both; OpenAI → translate only; Gemini → none; no client or file sink → none.
 */
export function traceStepsOf(
  provider: string,
  request: TranslatableRequest,
  log: TraceStepLog | undefined,
  purpose: string,
  response: unknown,
): TraceStep[] {
  if (!traceStepsEnabled(log)) return [];
  const steps: TraceStep[] = [];
  const translate = translateStepOf(translationOf(provider, request), purpose, request.model);
  if (translate) steps.push(translate);
  const restore = restoreStepOf(response, provider, purpose, request.model);
  if (restore) steps.push(restore);
  return steps;
}
