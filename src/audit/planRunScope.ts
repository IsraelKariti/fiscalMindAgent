import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * The planner run the current code runs in (openspec `conversation-step-blocks`,
 * "the code steps of a planner run record the run"). setFutureMessage opens
 * the scope around the agent's planning step with the run's id — the id the
 * run's planner call and its draft already carry — and recordAudit reads it,
 * so every code step written while the run executes records its run without
 * each call site passing the id. Work the run starts and does not wait for
 * (the team question email) keeps the scope, so its steps record the run too.
 *
 * Read by recordAudit only. The llm_calls row of a call takes its run from
 * the call's own log context, never from here: only the calls that are part
 * of writing the run's message record a run — the planner call and the
 * `message_judge` call that reads its message (openspec `message-judge`). The
 * cost screens rely on that: the cost of a draft is the sum of the calls of
 * its run (draftOutcomes.ts), and the cycles of a version are counted on its
 * planner calls only (versionCost.ts).
 */
const scope = new AsyncLocalStorage<string>();

/** Runs `fn` inside the scope of one planner run; everything it awaits, and everything it starts, sees that run. */
export function runInPlanRun<T>(planRunId: string, fn: () => Promise<T>): Promise<T> {
  return scope.run(planRunId, fn);
}

/** The id of the planner run the calling code runs in, or null outside every run. */
export function currentPlanRunId(): string | null {
  return scope.getStore() ?? null;
}
