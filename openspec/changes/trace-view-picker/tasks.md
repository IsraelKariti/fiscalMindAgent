## 1. The rules of the picker

- [x] 1.1 Add `web/src/components/traceView.ts` with `TraceView`, `offeredViews`, `readTraceView`, `shownView` and `traceToggles` (design decision 2). Verify with a new `tests/traceView.test.ts`, added to the `test` script of `package.json`: the four levels map to the right `{ calls, steps, plannerCalls }`; `steps` without `see.llm_calls` gives steps only; the offered list per permission pair; the first-time value from each combination of the three old keys; a stored value that is not offered counts as `none`.
- [x] 1.2 Add a case to `tests/stepBlocks.test.ts`: the rows of `mergeTrace` with `{ calls: false, steps: false, plannerCalls: true }`, passed through `holdAdapterSteps`, `groupByFile` and `groupByMessageAndRun`, give one run block that holds the `Planner` call row and its discarded draft, and a `Planner` call with no run stays in the main list. Verify the test passes (fix the grouping functions only if it does not).

## 2. The toolbar

- [x] 2.1 Add the texts to `web/src/i18n.tsx`: the four option labels and the hover text of the picker; remove `conversationTracePlannerCallsTitle`, `conversationTraceByFile`, `conversationTraceByFileTitle` and the label key of the old LLM calls checkbox when nothing else uses it. Verify `npm run typecheck` finds no use of a removed key.
- [x] 2.2 Add `web/src/components/TraceViewPicker.tsx` (design decision 4): in the app a `Dropdown` with the offered options and the id `conversation-trace-view`; in the sample a row of four option buttons with the two gates. Add its toolbar styles to `web/src/styles.css` beside `.timeline-trace-toggle`. Verify `npm run typecheck`.
- [x] 2.3 In `web/src/components/Timeline.tsx`: replace the three row states and their checkboxes with one `view` state and `<TraceViewPicker>`; derive `showCalls`, `showPlannerCalls`, `showSteps` from `traceToggles`; write only `fm.conversationTrace.view` on a choice; remove the `byFile` state, key, default and checkbox; make `grouped` `traceOn && trace !== null`; show the costs checkbox when `traceAvailable && canCalls`. Update the comments above `TRACE_KEYS` and above `mergedRows`. Verify `npm run typecheck` and `npm test`.
- [x] 2.4 In `web/src/sample/boot.tsx`, start the sample with `fm.conversationTrace.view` = `steps` in place of the two old keys, and update its comment. Update the comment of the two keys in `web/src/sample/drawn/client.ts`. Verify `tests/drawnPermissions.test.ts` passes.

## 3. Checks in the browser

- [x] 3.1 With the local stack running (the user runs `npm run dev`), open a local client with files and planner runs as an admin, and check each option: "ללא" shows messages only with the costs checkbox still shown; "קריאות מתכנן" shows only `Planner` rows, inside run blocks with the outcome on the top line; "כל קריאות ה-LLM" shows every call row in file, message and run blocks and no step row; "שלבי קוד" shows calls and steps, with adapter steps held under their call. Verify also that no "מקובץ" checkbox is shown and that a reload keeps the choice.
- [x] 3.2 Check the first-time rule: in a browser profile that holds the old keys `calls=1`, `steps=1` and no `view` key, the picker opens on "שלבי קוד". Check a limited admin with `see.llm_calls` only (three options, costs checkbox shown) and with `see.code_steps` only (two options, no costs checkbox, steps only).
- [x] 3.3 Sign in as an accountant and as a staff member of an accountant (or use a session with no admin flag) and verify the conversation tab shows no picker, no costs checkbox, no trace row and no block, also when the browser holds `fm.conversationTrace.view` = `steps`.
- [x] 3.4 Run `npm run check:permission-sample` and verify it passes: `see.llm_calls` and `see.code_steps` each find their part on the client page of the sample. Open the person page by hand and press "שלבי קוד": the bar names the code steps permission and the rows do not change.

## 4. Docs

- [x] 4.1 Update `docs/agents.md`: the paragraph on the trace toggles (the "קריאות LLM ושלבי קוד" item and the planner calls toggle) and the two items on file blocks and step blocks that name the grouped toggle "מקובץ". Verify a search of `docs/` for "מקובץ" and for `fm.conversationTrace.byFile` finds no text that describes them as current.
- [x] 4.2 Run `openspec validate trace-view-picker --strict` and verify it passes.
