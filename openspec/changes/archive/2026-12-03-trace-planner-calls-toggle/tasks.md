## 1. Row rule

- [x] 1.1 In `web/src/components/timelineRows.ts`, export `PLANNER_PURPOSE = 'planner'`, add optional `plannerCalls?: boolean` to `TraceToggles`, and change `mergeTrace`: a planner call shows when `calls` or `plannerCalls` is on, any other call only when `calls` is on, and discarded drafts and the skip of a discarded step follow `calls || plannerCalls`; update the function's doc comment. Verify with `npm run typecheck`.
- [x] 1.2 In `tests/timelineRows.test.ts`, add an `extract_document` call to the fixture and add cases: `plannerCalls` alone shows the planner calls and the discarded draft and no extraction call; `plannerCalls` with `steps` also shows the discarded step; `calls` on shows every call once, with `plannerCalls` on or off; both off shows no call and no discarded draft. Verify the test file passes with `npm test`.

## 2. Toggle

- [x] 2.1 In `web/src/components/Timeline.tsx`, add the `plannerCalls` kind to `TRACE_KEYS` (`fm.conversationTrace.plannerCalls`) and `TRACE_DEFAULTS` (`false`), add `showPlannerCalls` state, and replace the setter chain in `toggleTrace` with a kind→setter map. Derive `showAnyCalls = showCalls || showPlannerCalls`, use it in `traceOn` and for the costs checkbox, and pass `plannerCalls: showPlannerCalls` to `mergeTrace`. Verify with `npm run typecheck`.
- [x] 2.2 Add `conversationTracePlannerCalls` ("קריאות מתכנן") and `conversationTracePlannerCallsTitle` to `web/src/i18n.tsx`, and render the checkbox (`id="conversation-trace-planner-calls"`) right after the LLM calls checkbox, outside the `showCalls &&` block. Verify in the browser that it shows with the LLM calls toggle on and off.

## 3. Verification

- [x] 3.1 Run `npm run typecheck` and `npm test`; both pass.
- [x] 3.2 Browser check as admin under impersonation, on a client with file turns: LLM calls off and planner calls on leaves only `Planner` call rows, with cost pills and the costs toggle; LLM calls on shows every call row once; both off shows no call row and no costs toggle; discarded drafts show under planner calls alone; the choice survives a reload. Then as an accountant viewer: no toggles shown.
