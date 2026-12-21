import { cacheWriteRate, computeCost, type CacheTtl, type CostRates, type CostUsage } from './cost.js';
import { providerForModel } from './modelCatalog.js';
import { SENT_BODY_PURPOSES } from './requestLog.js';

/**
 * The rerun of one stored planner turn on another model (openspec
 * `admin-model-comparison`): which calls can be rerun, on which models, the
 * request that is sent, the answer as it is stored, and the rerun itself
 * (`executeRerun`). No env, no DB and no network import: what a rerun reads
 * and writes comes in as `RerunDeps`, so the tests pin the rules — first of
 * all that the request differs from the stored one in the model name only.
 */

/** Why a call cannot be rerun, in the order the conditions are checked. */
export type RerunRefusal = 'not_planner' | 'no_stored_request' | 'provider_not_supported';

/** The providers whose stored request body the rerun can send again. */
const RERUN_PROVIDERS: ReadonlySet<string> = new Set(['anthropic']);

/**
 * Whether a call can be rerun, and how many of its turns store a request. A
 * call qualifies when its stage keeps the sent bodies (the planner), it stores
 * at least one, and its provider is one the rerun can send to.
 */
export function rerunEligibility(call: { purpose: string; provider: string; sentBodies: unknown[] | null }): { ok: true; turns: number } | { ok: false; reason: RerunRefusal } {
  if (!SENT_BODY_PURPOSES.has(call.purpose)) return { ok: false, reason: 'not_planner' };
  const bodies = Array.isArray(call.sentBodies) ? call.sentBodies : [];
  if (bodies.length === 0) return { ok: false, reason: 'no_stored_request' };
  if (!RERUN_PROVIDERS.has(call.provider)) return { ok: false, reason: 'provider_not_supported' };
  return { ok: true, turns: bodies.length };
}

/** The models a call of this provider can be rerun on: the available models of the same provider, in list order. */
export function rerunModelsFor(provider: string, available: readonly string[]): string[] {
  return available.filter((model) => providerForModel(model) === provider);
}

/**
 * The request of a rerun: the stored body of the turn with the model name
 * replaced, and nothing else touched — the instructions, tools, messages,
 * cache marks and output limit are the ones the first call sent. Null when the
 * stored body is not an object (nothing to send).
 */
export function rerunBodyOf(storedBody: unknown, model: string): Record<string, unknown> | null {
  if (typeof storedBody !== 'object' || storedBody === null || Array.isArray(storedBody)) return null;
  return { ...(storedBody as Record<string, unknown>), model };
}

/** The slice of an adapter answer the rerun reads: the text the model wrote and its tool calls. */
export interface RerunAnswer {
  text?: string;
  functionCalls?: { id?: string; name?: string; args?: unknown }[];
}

/**
 * A rerun's answer in the format `llm_calls.response` holds for a tool-call
 * answer, so one reader serves both sides of the comparison: the text of the
 * turn first (`{ turn, text }`), then every call (`{ name, args, id, turn }`).
 * Not `responseForLog`: on a single adapter answer it drops the text written
 * beside the calls (the tool loop adds the texts of its turns later).
 */
export function rerunResponseOf(answer: RerunAnswer, turn: number): string {
  const items: Record<string, unknown>[] = [];
  const text = typeof answer.text === 'string' ? answer.text : '';
  if (text.trim() !== '') items.push({ turn, text });
  for (const call of answer.functionCalls ?? []) {
    items.push({ name: call.name ?? '', args: call.args ?? {}, ...(typeof call.id === 'string' ? { id: call.id } : {}), turn });
  }
  return JSON.stringify(items);
}

/** The cache lifetime a stored Anthropic body asks for on its instructions; null when it carries no mark. Used only when the provider's usage has no per-lifetime split. */
export function cacheTtlOfBody(body: unknown): CacheTtl | null {
  const system = (body as { system?: unknown } | null)?.system;
  const first = Array.isArray(system) ? (system[0] as { cache_control?: { ttl?: unknown } } | undefined) : undefined;
  if (!first?.cache_control) return null;
  return first.cache_control.ttl === '1h' ? '1h' : '5m';
}

/** The call a rerun starts from, as the database gives it. */
export interface RerunCall {
  purpose: string;
  provider: string;
  model: string;
  sent_bodies: unknown[] | null;
}

/** An answered rerun as it is saved: the call-log names and convention (cached and cache-write tokens are subsets of the input tokens). */
export interface RerunToSave extends Required<CostUsage> {
  callId: string;
  turn: number;
  fromModel: string;
  model: string;
  response: string;
  durationMs: number;
  inputPricePerToken: number | null;
  outputPricePerToken: number | null;
  thinkingPricePerToken: number | null;
  cachedPricePerToken: number | null;
  cacheWrite5mPricePerToken: number | null;
  cacheWrite1hPricePerToken: number | null;
  cost: number | null;
  createdBy: string | null;
}

/** What the audit trail is told about a rerun that reached the provider. */
export interface RerunAuditDetail {
  callId: string;
  turn: number;
  fromModel: string;
  model: string;
  ok: boolean;
  rerunId?: string;
  inputTokens?: number;
  outputTokens?: number;
  cost?: number | null;
  error?: string;
}

/** Everything a rerun touches outside itself. The route passes the real ones; the tests pass stubs. */
export interface RerunDeps<Run extends { id: string }> {
  getCall(callId: string): Promise<RerunCall | null>;
  /** The models the deployment can call (the app's model list, filtered by the keys it has). */
  availableModels(): readonly string[];
  /** Sends the body to the provider once and returns the answer with its token counts. Throws when the provider does not answer. */
  send(body: Record<string, unknown>): Promise<{ answer: RerunAnswer; usage: Required<CostUsage> }>;
  /** The chosen model's prices now; null when the price list has no entry. */
  pricing(model: string): Promise<CostRates | null>;
  save(run: RerunToSave): Promise<Run>;
  audit(detail: RerunAuditDetail): void;
  now(): number;
}

/** How a rerun request ended: the saved run, or why nothing was saved. */
export type RerunOutcome<Run> =
  | { status: 200; run: Run }
  | { status: 404 }
  | { status: 409; reason: RerunRefusal }
  | { status: 400; error: string }
  | { status: 502; error: string };

/** The longest provider error text a rerun reports. */
const MAX_ERROR_TEXT = 500;

/**
 * One rerun, start to end (openspec `admin-model-comparison`): check that the
 * call can be rerun, that the model is one of the offered ones and that the
 * turn is stored; send the stored body with the model replaced, once; price
 * the answer; save it; tell the audit trail. A refused request sends nothing,
 * saves nothing and is not audited. A provider failure saves nothing and is
 * audited. It has no path to a tool, a message or the planner: its only
 * effects are the ones in `deps`.
 */
export async function executeRerun<Run extends { id: string }>(
  deps: RerunDeps<Run>,
  input: { callId: string; model: string; turn: number; adminUserId: string | null },
): Promise<RerunOutcome<Run>> {
  const call = await deps.getCall(input.callId);
  if (!call) return { status: 404 };
  const eligibility = rerunEligibility({ purpose: call.purpose, provider: call.provider, sentBodies: call.sent_bodies });
  if (!eligibility.ok) return { status: 409, reason: eligibility.reason };
  if (!rerunModelsFor(call.provider, deps.availableModels()).includes(input.model)) return { status: 400, error: 'This model cannot be chosen for this call.' };
  const body = Number.isInteger(input.turn) && input.turn >= 1 && input.turn <= eligibility.turns ? rerunBodyOf(call.sent_bodies![input.turn - 1], input.model) : null;
  if (!body) return { status: 400, error: 'This call does not store the request of that turn.' };

  const about = { callId: input.callId, turn: input.turn, fromModel: call.model, model: input.model };
  const startedAt = deps.now();
  let sent: { answer: RerunAnswer; usage: Required<CostUsage> };
  try {
    sent = await deps.send(body);
  } catch (err) {
    const error = (err instanceof Error ? err.message : String(err)).slice(0, MAX_ERROR_TEXT);
    deps.audit({ ...about, ok: false, error });
    return { status: 502, error };
  }
  const durationMs = deps.now() - startedAt;
  const pricing = await deps.pricing(input.model);
  const cost = pricing ? computeCost(pricing, sent.usage) : null;
  const run = await deps.save({
    ...about,
    response: rerunResponseOf(sent.answer, input.turn),
    durationMs,
    ...sent.usage,
    inputPricePerToken: pricing?.inputCostPerToken ?? null,
    outputPricePerToken: pricing?.outputCostPerToken ?? null,
    thinkingPricePerToken: pricing?.thinkingCostPerToken ?? null,
    cachedPricePerToken: pricing?.cachedCostPerToken ?? null,
    cacheWrite5mPricePerToken: pricing ? cacheWriteRate(pricing, '5m') : null,
    cacheWrite1hPricePerToken: pricing ? cacheWriteRate(pricing, '1h') : null,
    cost,
    createdBy: input.adminUserId,
  });
  deps.audit({ ...about, ok: true, rerunId: run.id, inputTokens: sent.usage.inputTokens, outputTokens: sent.usage.outputTokens, cost });
  return { status: 200, run };
}

/** How a rerun's answer compares with the original answer of its turn: 'equal' = equal enough, 'different' = not equal. */
export const JUDGMENT_VERDICTS = ['equal', 'different'] as const;
export type JudgmentVerdict = (typeof JUDGMENT_VERDICTS)[number];

/** The longest reason a judgment carries. */
export const MAX_JUDGMENT_REASON = 2000;

/**
 * The reason of a judgment as it is stored: trimmed, 1 to
 * `MAX_JUDGMENT_REASON` characters. Null for anything else (not a text, empty,
 * too long) — the route refuses it and writes nothing.
 */
export function judgmentReasonOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const reason = value.trim();
  return reason.length >= 1 && reason.length <= MAX_JUDGMENT_REASON ? reason : null;
}

/** A saved run as a judgment needs it: which call, turn and models it compares. */
export interface JudgedRun {
  id: string;
  call_id: string;
  turn: number;
  from_model: string;
  model: string;
}

/** What the audit trail is told about a written judgment. The reason text is not copied into the event. */
export interface JudgmentAuditDetail {
  callId: string;
  rerunId: string;
  turn: number;
  fromModel: string;
  model: string;
  verdict: JudgmentVerdict;
}

/** Everything a judgment touches outside itself. The route passes the real ones; the tests pass stubs. */
export interface JudgmentDeps<Run extends JudgedRun> {
  /** Writes the judgment in place of any earlier one and returns the run; null when no run has this id. */
  setJudgment(runId: string, judgment: { verdict: JudgmentVerdict; reason: string; judgedBy: string | null }): Promise<Run | null>;
  audit(detail: JudgmentAuditDetail): void;
}

/** How a judgment request ended: the run with its new judgment, or that no such run exists. */
export type JudgmentOutcome<Run> = { status: 200; run: Run } | { status: 404 };

/**
 * One judgment of a saved run (openspec `admin-model-comparison`): write the
 * verdict and the reason on the run, in place of any earlier judgment, and
 * tell the audit trail. An unknown run writes nothing and is not audited. The
 * app never calls this on its own: the only caller is the admin judgment
 * route, which a Claude Code session uses. It sends nothing to a model and has
 * no path to a client.
 */
export async function executeJudgment<Run extends JudgedRun>(
  deps: JudgmentDeps<Run>,
  input: { runId: string; verdict: JudgmentVerdict; reason: string; adminUserId: string | null },
): Promise<JudgmentOutcome<Run>> {
  const run = await deps.setJudgment(input.runId, { verdict: input.verdict, reason: input.reason, judgedBy: input.adminUserId });
  if (!run) return { status: 404 };
  deps.audit({ callId: run.call_id, rerunId: run.id, turn: run.turn, fromModel: run.from_model, model: run.model, verdict: input.verdict });
  return { status: 200, run };
}

/**
 * The original answer of one turn, cut out of a call's stored answer (which
 * holds all its turns), in the format of a rerun's answer: a JSON list of
 * `{ turn, text }` and `{ name, args, id, turn }` items. An item without a
 * turn belongs to turn 1 (the rule of the call modal). The tool results that
 * the original stores beside its calls are left out: a rerun runs no tool, so
 * only what the model itself wrote is compared. A stored answer that is not
 * such a list (a call of another stage) comes back whole; none is ''.
 */
export function originalAnswerOfTurn(response: string | null, turn: number): string {
  if (response === null) return '';
  let parsed: unknown;
  try {
    parsed = JSON.parse(response);
  } catch {
    return response;
  }
  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== 'object' || item === null || Array.isArray(item))) return response;
  const ofTurn = (parsed as Record<string, unknown>[])
    .filter((item) => (typeof item.turn === 'number' ? item.turn : 1) === turn)
    .map(({ result: _result, ...item }) => item);
  return JSON.stringify(ofTurn);
}
