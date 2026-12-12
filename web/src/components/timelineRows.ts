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
  | { kind: 'step'; at: number; step: AdminConversationStep }
  | { kind: 'draft'; at: number; message: AdminConversationMessage };

export type TimelineRow = { kind: 'message'; at: number; message: Message; index: number } | TraceEntry;

const ROW_RANK = { step: 0, call: 1, message: 2, draft: 2 } as const;

/** The stage (`llm_calls.purpose`) of the planner's calls — the ones the planner calls toggle shows on their own. */
export const PLANNER_PURPOSE = 'planner';

export interface TraceToggles {
  /** Every LLM call row, the planner's included. */
  calls: boolean;
  steps: boolean;
  /** The planner's call rows alone (openspec `trace-planner-calls-toggle`). */
  plannerCalls?: boolean;
}

/**
 * Merges the thread with the trace rows the toggles ask for.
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
      rows.push({ kind: 'call', at: Date.parse(call.createdAt) - (call.durationMs ?? 0), call });
    }
  if (show.steps)
    for (const step of trace.steps) {
      if (step.discarded && !anyCalls) continue;
      rows.push({ kind: 'step', at: Date.parse(step.occurredAt), step });
    }
  if (anyCalls)
    for (const message of trace.messages) {
      if (message.discarded !== true) continue;
      rows.push({ kind: 'draft', at: Date.parse(message.createdAt), message });
    }
  return rows.sort((a, b) => a.at - b.at || ROW_RANK[a.kind] - ROW_RANK[b.kind]);
}
