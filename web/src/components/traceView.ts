// The view picker of the admin trace (openspec `conversation-trace`, "A view
// picker chooses the trace rows of the conversation"): one choice out of four,
// each adding rows to the one before it. No browser or React import, so a unit
// test can load it (tests/traceView.test.ts).
import type { TraceToggles } from './timelineRows.js';

/** The options of the picker, in the order it shows them. */
export const TRACE_VIEWS = ['none', 'planner', 'calls', 'steps'] as const;
/**
 * `none`: the messages only. `planner`: the planner's call rows. `calls`: every
 * LLM call row. `steps`: every LLM call row and every code step row.
 */
export type TraceView = (typeof TRACE_VIEWS)[number];

/** The stored choice of the picker, per browser. */
export const TRACE_VIEW_KEY = 'fm.conversationTrace.view';
/**
 * The keys of the three checkboxes the picker replaced. They are read once, in
 * a browser that holds no choice of the picker, and never written.
 */
const OLD_KEYS = {
  calls: 'fm.conversationTrace.calls',
  plannerCalls: 'fm.conversationTrace.plannerCalls',
  steps: 'fm.conversationTrace.steps',
} as const;

const isTraceView = (value: string | null): value is TraceView => (TRACE_VIEWS as readonly string[]).includes(value ?? '');

/**
 * The options the picker offers a viewer: an option is offered only with the
 * permission of the rows it adds (`see.llm_calls` for the call rows,
 * `see.code_steps` for the step rows).
 */
export function offeredViews(canCalls: boolean, canSteps: boolean): TraceView[] {
  return TRACE_VIEWS.filter((view) => view === 'none' || (view === 'steps' ? canSteps : canCalls));
}

/**
 * The choice a browser remembers. A browser with no choice of the picker starts
 * on the option that shows the most of what its three old checkboxes showed,
 * so an admin keeps his view; with none of them, on `none`.
 */
export function readTraceView(storage: Pick<Storage, 'getItem'>): TraceView {
  try {
    const stored = storage.getItem(TRACE_VIEW_KEY);
    if (isTraceView(stored)) return stored;
    if (storage.getItem(OLD_KEYS.steps) === '1') return 'steps';
    if (storage.getItem(OLD_KEYS.calls) === '1') return 'calls';
    if (storage.getItem(OLD_KEYS.plannerCalls) === '1') return 'planner';
    return 'none';
  } catch {
    return 'none';
  }
}

/** The option the picker is on: the remembered one, or `none` when the viewer is not offered it. */
export function shownView(stored: TraceView, offered: readonly TraceView[]): TraceView {
  return offered.includes(stored) ? stored : 'none';
}

/**
 * The rows a view shows, as `mergeTrace` reads them. `steps` shows the call
 * rows too, for a viewer who may see them: a viewer with the code steps alone
 * gets the step rows and no call row.
 */
export function traceToggles(view: TraceView, canCalls: boolean, canSteps: boolean): Required<TraceToggles> {
  switch (view) {
    case 'planner':
      return { calls: false, steps: false, plannerCalls: canCalls };
    case 'calls':
      return { calls: canCalls, steps: false, plannerCalls: false };
    case 'steps':
      return { calls: canCalls, steps: canSteps, plannerCalls: false };
    default:
      return { calls: false, steps: false, plannerCalls: false };
  }
}
