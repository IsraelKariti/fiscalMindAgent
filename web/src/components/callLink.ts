/**
 * The call link: every LLM call has its own address,
 * `<origin>/#/llm-calls/<llm_calls row id>` — the admin call browser's
 * drill-down address, which App also opens while impersonating. Independent
 * of client / agent / accountant. Pure (no React, no window) so it is
 * unit-tested from the root test suite; callers pass `window.location.origin`.
 * Mirrors stepLink.ts.
 */

import { fullPriceInputTokens } from './tokens.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function callLinkOf(callId: string, origin: string): string {
  return `${origin}/#/llm-calls/${encodeURIComponent(callId)}`;
}

/**
 * True when the hash names one call (`#/llm-calls/<something>`). The bare
 * `#/llm-calls` is the admin call browser, not a call link: while
 * impersonating there is no browser to show, so it must fall through.
 */
export function isCallHash(hash: string): boolean {
  return /^#\/llm-calls\/./.test(hash);
}

/** The call id of a `#/llm-calls/<uuid>` hash (trailing slash tolerated), or null for any other or malformed hash. */
export function parseCallHash(hash: string): string | null {
  const match = /^#\/llm-calls\/([^/]+)\/?$/.exec(hash);
  if (!match) return null;
  let id: string;
  try {
    id = decodeURIComponent(match[1]!);
  } catch {
    // A stray "%" makes decodeURIComponent throw.
    return null;
  }
  return UUID.test(id) ? id : null;
}

/**
 * What "copy details" puts on the clipboard: the link on the first line, then
 * the whole call as formatted JSON — every field the modal holds (metadata,
 * the exact request, the raw response), nothing picked or dropped.
 * Self-contained on purpose — the reader (Claude, given a call from
 * production) may have no access to the site or its database.
 * One field is added: `fullPriceInputTokens`, right after the stored
 * `inputTokens` total, so the reader sees how many tokens the input price
 * applied to (openspec `llm-call-cache-usage`).
 */
export function callDetailsText(call: { id: string }, origin: string): string {
  return `${callLinkOf(call.id, origin)}\n\n${JSON.stringify(withFullPriceInput(call), null, 2)}`;
}

/** The call with `fullPriceInputTokens` after `inputTokens`; unchanged when it carries no token counts. */
function withFullPriceInput(call: { id: string }): Record<string, unknown> {
  const fields = call as Record<string, unknown>;
  const { inputTokens, cachedTokens, cacheWriteTokens } = fields;
  if (typeof inputTokens !== 'number' || typeof cachedTokens !== 'number') return fields;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = value;
    if (key === 'inputTokens') {
      out.fullPriceInputTokens = fullPriceInputTokens({ inputTokens, cachedTokens, cacheWriteTokens: typeof cacheWriteTokens === 'number' ? cacheWriteTokens : 0 });
    }
  }
  return out;
}

/**
 * The parameters of one tool call as the call box shows them: indented JSON,
 * with the names beside the ids (`withNamedIds`).
 */
export function toolCallArgsText(args: unknown, names: CallNames | undefined): string {
  return JSON.stringify(withNamedIds(args, names), null, 2);
}

/**
 * What the copy button of a tool call box copies (openspec
 * `planner-answer-tools`): the tool name on the first line, then the
 * parameters as the box shows them. So a pasted call says which tool the
 * parameters were sent to.
 */
export function toolCallCopyText(name: string, args: unknown, names: CallNames | undefined): string {
  return `${name}\n${toolCallArgsText(args, names)}`;
}

/** The names behind a call's ids, as the single-call endpoint serves them: the client's checklist items and received files. */
export interface CallNames {
  documents: Record<string, string>;
  files: Record<string, string>;
}

/**
 * A tool call's arguments with the names beside the ids (openspec
 * `conversation-trace`): every top-level `*_id` key whose value is a known
 * document or file id gains a `*_name` key right after it, every `*_ids` list
 * gains `*_names` (an unknown id keeps its id so positions match). Ids are
 * never removed, renamed or rewritten; an unknown id (a message id, a deleted
 * file) gains nothing. Pure, so it is unit-tested from the root suite.
 */
export function withNamedIds(args: unknown, names: CallNames | undefined): unknown {
  if (!names || typeof args !== 'object' || args === null || Array.isArray(args)) return args;
  const nameOf = (id: unknown): string | null =>
    typeof id === 'string' ? (names.documents[id] ?? names.files[id] ?? null) : null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
    out[key] = value;
    if (key.endsWith('_id')) {
      const name = nameOf(value);
      if (name !== null) out[`${key.slice(0, -3)}_name`] = name;
    } else if (key.endsWith('_ids') && Array.isArray(value) && value.some((id) => nameOf(id) !== null)) {
      out[`${key.slice(0, -4)}_names`] = value.map((id) => nameOf(id) ?? id);
    }
  }
  return out;
}

const UUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * The call id of a pasted text (openspec `admin-model-comparison`): a call
 * link from any host, or a bare id. It is the last id found in the text — the
 * call id closes a call link — in lower case; null when the text holds none.
 * The same rule as `npm run call`.
 */
export function callIdOfText(text: string): string | null {
  return text.match(UUID_ANYWHERE)?.pop()?.toLowerCase() ?? null;
}

/**
 * The turn the model comparison screen opens a call on: the turn of the call's
 * newest saved run, so the admin lands on what was compared last; the first
 * turn when nothing is saved.
 */
export function initialTurnOf(runs: readonly { turn: number; createdAt: string }[]): number {
  let newest: { turn: number; createdAt: string } | null = null;
  for (const run of runs) {
    if (!newest || Date.parse(run.createdAt) > Date.parse(newest.createdAt)) newest = run;
  }
  return newest?.turn ?? 1;
}

/**
 * What the model comparison screen shows when a call opens: the run the
 * address names and that run's turn, when the call has such a run; otherwise
 * the turn of `initialTurnOf` and no named run (the newest run of the turn is
 * shown). A run id of another call, or of no run, is ignored.
 */
export function initialShownOf(runs: readonly { id: string; turn: number; createdAt: string }[], runId: string | null): { turn: number; runId: string | null } {
  const named = runId ? runs.find((run) => run.id === runId) : undefined;
  return named ? { turn: named.turn, runId: named.id } : { turn: initialTurnOf(runs), runId: null };
}

const COMPARE_LINK = new RegExp(`#/compare/(${UUID_ANYWHERE.source})(?:/(${UUID_ANYWHERE.source}))?`, 'i');

/**
 * What a text pasted into the model comparison field asks to open. A
 * comparison link (`<site>/#/compare/<callId>` or `.../<callId>/<runId>`, from
 * any host) names its call and, when it has one, its saved run. Any other
 * text is read by `callIdOfText`: a call link or a bare id, with no run.
 * Null when the text holds no id.
 */
export function compareTargetOfText(text: string): { callId: string; runId: string | null } | null {
  const link = text.match(COMPARE_LINK);
  if (link) return { callId: link[1]!.toLowerCase(), runId: link[2]?.toLowerCase() ?? null };
  const callId = callIdOfText(text);
  return callId ? { callId, runId: null } : null;
}

/**
 * The number of each saved run among the runs of the same turn and model of
 * one call, by the time they ran (the oldest is 1), and how many there are —
 * "run 2 of 3". The same rule as the server's list (`NUMBERED_RUNS`); here it
 * is computed from the runs the screen holds, so a run saved in this visit is
 * numbered at once. `runs` are the runs of ONE call.
 */
export function runNumbersOf(runs: readonly { id: string; turn: number; model: string; createdAt: string }[]): Map<string, { number: number; total: number }> {
  const groups = new Map<string, { id: string; createdAt: string }[]>();
  for (const run of runs) {
    const key = `${run.turn}|${run.model}`;
    groups.set(key, [...(groups.get(key) ?? []), run]);
  }
  const numbers = new Map<string, { number: number; total: number }>();
  for (const group of groups.values()) {
    const byTime = [...group].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
    byTime.forEach((run, i) => numbers.set(run.id, { number: i + 1, total: byTime.length }));
  }
  return numbers;
}
