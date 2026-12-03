## Context

See proposal.md for the motivation. The trace toolbar in `web/src/components/Timeline.tsx` holds three checkboxes (`calls`, `steps`, `costs`), each stored in `localStorage` under `fm.conversationTrace.<kind>` through `TRACE_KEYS`, `TRACE_DEFAULTS`, `readTraceToggle` and `toggleTrace`. Which rows show is decided in one pure function, `mergeTrace` in `web/src/components/timelineRows.ts`, covered by `tests/timelineRows.test.ts`. Every call in the payload carries `purpose`; migration 074 renamed all old `generate_message` rows to `planner`, so one value identifies every planner call.

Three places read `showCalls` today: `traceOn` (`showCalls || showSteps`), the `showCalls &&` block that offers the costs checkbox, and `mergeTrace` (call rows, discarded drafts, and the skip of a discarded step).

## Goals / Non-Goals

**Goals:**
- A toggle, always in the toolbar, that shows the `planner` call rows without the other call rows.
- The **LLM calls** toggle keeps meaning "all call rows", so nothing an admin sees today changes until they use the new toggle.
- The row rule stays in `mergeTrace`, so it is unit-tested.

**Non-Goals:**
- A general per-stage filter (a menu of all stages).
- Any change to the admin conversation viewer modal, the API or the database.

## Decisions

- **The new toggle adds rows; it does not narrow them.** A planner call shows when `calls || plannerCalls`; any other call shows when `calls`. The first plan made it a filter under the LLM calls toggle; the user asked for a toggle that is always there and works with LLM calls off. Alternative: split into two exclusive sets ("planner calls" / "other LLM calls") — rejected, it changes what the existing LLM calls toggle shows and would rewrite every spec scenario that says "LLM calls toggle on".
- **A checkbox, not a push button**, with `id="conversation-trace-planner-calls"`, placed right after the LLM calls checkbox and outside the `showCalls &&` block. It matches the controls beside it.
- **New trace kind `plannerCalls`** in `TRACE_KEYS` (`fm.conversationTrace.plannerCalls`), default `false`. `toggleTrace` today picks the setter with a chain of two conditions; replace the chain with a small kind→setter map so a fourth kind does not grow it.
- **One derived flag in `Timeline.tsx`:** `showAnyCalls = showCalls || showPlannerCalls`. `traceOn` becomes `showAnyCalls || showSteps`, and the costs checkbox is offered under `showAnyCalls`.
- **Rule inside `mergeTrace`.** `TraceToggles` gains an optional `plannerCalls?: boolean` (optional keeps existing callers and tests compiling). Inside, `anyCalls = show.calls || show.plannerCalls` replaces `show.calls` for discarded drafts and for the skip of a discarded step; the call loop runs under `anyCalls` and skips a non-planner call unless `show.calls`.
- **The stage name is one exported constant** (`PLANNER_PURPOSE = 'planner'`) in `timelineRows.ts`, not a string repeated in the loop.
- **Discarded drafts follow either toggle.** They are written by planner calls; showing the call row without the draft it wrote would be a gap in the trace.

## Risks / Trade-offs

- [With LLM calls on, the planner calls checkbox changes nothing on screen] → accepted; it is the price of keeping the LLM calls toggle's meaning. The hover text of the new toggle says it shows the planner calls even when LLM calls is off.
- [A future stage that also plans, under another `purpose`, would not be covered] → the constant is the single place to extend.
