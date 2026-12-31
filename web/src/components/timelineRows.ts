import type { AdminConversation, AdminConversationMessage, AdminConversationStep, Message, LlmCallSummary } from '../api.js';

/**
 * Admin-only trace rows woven between the messages: the LLM calls and the
 * audited code steps (gates, apply_*, send_reply) of this client, as served
 * by the admin conversation endpoint, plus the drafts a re-plan threw away
 * (openspec `conversation-trace`, "Discarded drafts are shown with the LLM
 * calls"). Ties on the same instant break steps → calls → messages, so a
 * cycle reads inbound, regex, scan, decide, validate_message, apply_*,
 * send_reply, outbound.
 */
export type TraceEntry =
  | { kind: 'call'; at: number; call: LlmCallSummary }
  /** `order` breaks a tie between two steps of the same instant (placedSteps): the check of the calls first, the summary of the turn last. */
  | { kind: 'step'; at: number; step: AdminConversationStep; order?: number }
  | { kind: 'draft'; at: number; message: AdminConversationMessage };

export type TimelineRow = { kind: 'message'; at: number; message: Message; index: number } | TraceEntry;

const ROW_RANK = { step: 0, call: 1, message: 2, draft: 2 } as const;

/** The stage (`llm_calls.purpose`) of the planner's calls — the ones the view picker shows on their own (its "planner calls" option). */
export const PLANNER_PURPOSE = 'planner';

export interface TraceToggles {
  /** Every LLM call row, the planner's included. */
  calls: boolean;
  steps: boolean;
  /** The planner's call rows alone (openspec `trace-planner-calls-toggle`). */
  plannerCalls?: boolean;
}

/** The check of the calls of one planner turn, written before the steps of the calls (openspec `code-gates`). */
export const TOOL_CALLS_STEP = 'validate_tool_calls';
/** The full list of the checks of one planner turn, written at the end of the turn. */
export const TURN_SUMMARY_STEP = 'validate_message';

/** The checks of a turn summary that another row of the turn can show: the check of the calls, and one entry per call. */
const SHOWN_ELSEWHERE = new Set(['tool_calls', 'business_rules']);

type CheckEntry = { key: string; passed: boolean | null };

/** The detail of a step; a row with none (it has nothing to say about a turn) reads as empty. */
const detailOf = (step: Pick<AdminConversationStep, 'detail'>): Record<string, unknown> => step.detail ?? {};

function checksOf(step: Pick<AdminConversationStep, 'detail'>): CheckEntry[] {
  const list = detailOf(step)['checks'];
  if (!Array.isArray(list)) return [];
  return list.flatMap((c): CheckEntry[] => {
    if (typeof c !== 'object' || c === null) return [];
    const { key, passed } = c as { key?: unknown; passed?: unknown };
    return typeof key === 'string' ? [{ key, passed: typeof passed === 'boolean' ? passed : null }] : [];
  });
}

/** The run and the turn a step recorded, as one key; null when it recorded either one not. */
function turnKeyOf(step: AdminConversationStep): string | null {
  const turn = detailOf(step)['turn'];
  return step.planRunId && typeof turn === 'number' && Number.isInteger(turn) ? `${step.planRunId}:${turn}` : null;
}

/** What the other rows of one planner turn are: whether it has a row of the check of the calls, its tool-call steps, and when its rows start and end. */
export interface TurnFacts {
  hasToolCallsRow: boolean;
  toolSteps: number;
  /** The start of the earliest and the latest row of the turn, the two check rows of the turn left out; ±Infinity when it has no other row. */
  firstAt: number;
  lastAt: number;
}

/** When a call started: its row is written when the answer arrives, so the start is the end less the duration. */
const callStart = (call: LlmCallSummary): number => Date.parse(call.createdAt) - (call.durationMs ?? 0);

/**
 * The facts of every planner turn of a conversation, by run and turn. A call
 * that recorded its turn (the call of the message judge) is a row of the turn
 * too.
 */
export function turnFactsOf(steps: readonly AdminConversationStep[], calls: readonly LlmCallSummary[] = []): Map<string, TurnFacts> {
  const facts = new Map<string, TurnFacts>();
  const of = (key: string): TurnFacts => {
    const f = facts.get(key) ?? { hasToolCallsRow: false, toolSteps: 0, firstAt: Infinity, lastAt: -Infinity };
    facts.set(key, f);
    return f;
  };
  const span = (f: TurnFacts, at: number) => {
    f.firstAt = Math.min(f.firstAt, at);
    f.lastAt = Math.max(f.lastAt, at);
  };
  for (const step of steps) {
    const key = turnKeyOf(step);
    if (key === null) continue;
    const f = of(key);
    if (step.action === TOOL_CALLS_STEP) f.hasToolCallsRow = true;
    else if (step.action !== TURN_SUMMARY_STEP) {
      if (typeof detailOf(step)['tool'] === 'string') f.toolSteps += 1;
      span(f, Date.parse(step.occurredAt));
    }
  }
  for (const call of calls) {
    if (call.planRunId && typeof call.planTurn === 'number') span(of(`${call.planRunId}:${call.planTurn}`), callStart(call));
  }
  return facts;
}

/**
 * The keys of a turn summary's checks that no other row of the turn shows
 * (openspec `conversation-trace`): everything but `tool_calls` and
 * `business_rules`, in the order of the list, each key once. The row shows
 * them after its result.
 */
export function summaryKeys(step: Pick<AdminConversationStep, 'action' | 'detail'>): string[] {
  if (step.action !== TURN_SUMMARY_STEP) return [];
  return [...new Set(checksOf(step).map((c) => c.key).filter((key) => !SHOWN_ELSEWHERE.has(key)))];
}

/**
 * Whether the trace shows a step (openspec `conversation-trace`, "The
 * validate_message row of a turn is shown only when it says something new").
 * Every step is shown but a turn summary whose checks are all shown by other
 * rows of its turn: a `tool_calls` check that passed, or any `tool_calls`
 * check when the turn has its own row of that check; and a `business_rules`
 * check when the turn has a tool-call row. A summary that recorded no run or
 * no turn, or no check at all, is shown as it is.
 */
export function showsTurnSummary(step: AdminConversationStep, facts: ReadonlyMap<string, TurnFacts>): boolean {
  if (step.action !== TURN_SUMMARY_STEP) return true;
  const key = turnKeyOf(step);
  const checks = checksOf(step);
  if (key === null || checks.length === 0) return true;
  const turn = facts.get(key);
  return checks.some((c) => {
    if (c.key === 'tool_calls') return !(c.passed === true || turn?.hasToolCallsRow === true);
    if (c.key === 'business_rules') return !((turn?.toolSteps ?? 0) > 0);
    return true;
  });
}

/**
 * The code steps the trace shows, each with the instant it sorts at. The
 * rows of one turn can be written in the same instant, and the annual report
 * agent writes its steps when the turn is over, so two rows get a fixed
 * place: the check of the calls sorts no later than the first other row of
 * its turn, and a shown turn summary no earlier than the last one.
 */
export function placedSteps(steps: readonly AdminConversationStep[], calls: readonly LlmCallSummary[] = []): Extract<TraceEntry, { kind: 'step' }>[] {
  const facts = turnFactsOf(steps, calls);
  const out: Extract<TraceEntry, { kind: 'step' }>[] = [];
  for (const step of steps) {
    if (!showsTurnSummary(step, facts)) continue;
    const own = Date.parse(step.occurredAt);
    const key = turnKeyOf(step);
    const turn = key === null ? undefined : facts.get(key);
    if (turn && step.action === TOOL_CALLS_STEP) out.push({ kind: 'step', at: Math.min(own, turn.firstAt), step, order: 0 });
    else if (turn && step.action === TURN_SUMMARY_STEP) out.push({ kind: 'step', at: Math.max(own, turn.lastAt), step, order: 2 });
    else out.push({ kind: 'step', at: own, step });
  }
  return out;
}

/** The order of two rows of the same instant and the same kind: a step with a fixed place first or last, the others between. */
export const stepOrderOf = (row: { kind: string; order?: number }): number => (row.kind === 'step' ? (row.order ?? 1) : 1);

/**
 * Merges the thread with the trace rows the view picker asks for (traceView.ts turns its choice into these toggles).
 *
 * A planner call shows while the LLM calls toggle or the planner calls toggle
 * is on; a call of any other stage only while the LLM calls toggle is on.
 *
 * The endpoint flags a draft a re-plan discarded, the `send_reply` step that
 * scheduled it and the `planner` call that wrote it (unless that
 * call's cycle also applied state). With both call toggles off, none of
 * them show — a planning step whose only output was thrown away is noise.
 * With either on, the discarded drafts show as rows of their own, their calls
 * show like any call, and their steps show when the code steps toggle is on
 * as well (a step of a draft the viewer cannot see is noise again).
 */
export function mergeTrace(messages: Message[], trace: AdminConversation | null, show: TraceToggles): TimelineRow[] {
  const rows: TimelineRow[] = messages.map((message, index) => ({
    kind: 'message',
    at: Date.parse(message.sent_at ?? message.created_at),
    message,
    index,
  }));
  if (!trace) return rows;
  const anyCalls = show.calls || show.plannerCalls === true;
  // A call's row is written when the answer arrives (createdAt = end), while
  // its gate is audited right after — order calls by their START so the call
  // precedes the gate that checks it.
  if (anyCalls)
    for (const call of trace.calls) {
      if (!show.calls && call.purpose !== PLANNER_PURPOSE) continue;
      rows.push({ kind: 'call', at: callStart(call), call });
    }
  // A turn summary that only repeats the other rows of its turn is not a row (showsTurnSummary).
  if (show.steps)
    for (const row of placedSteps(trace.steps, trace.calls)) {
      if (row.step.discarded && !anyCalls) continue;
      rows.push(row);
    }
  if (anyCalls)
    for (const message of trace.messages) {
      if (message.discarded !== true) continue;
      rows.push({ kind: 'draft', at: Date.parse(message.createdAt), message });
    }
  return rows.sort((a, b) => a.at - b.at || ROW_RANK[a.kind] - ROW_RANK[b.kind] || stepOrderOf(a) - stepOrderOf(b));
}
