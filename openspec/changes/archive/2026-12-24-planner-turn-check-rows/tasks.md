## 1. The new step

- [x] 1.1 Add the action `validate_tool_calls` to `src/audit/audit.ts` and a function `recordToolCallsRow` in `src/agents/declarationOfCapital/plan.ts` that writes the row (turn, result, the one `tool_calls` check, severity "warning" when it failed). Verify `npm run typecheck` passes.
- [x] 1.2 In `executeTurn`, write the row right after `parseTurnCalls`, before the fault steps and before any call runs, and wait until it is stored. Verify with a DB test (`tests/turnCheckRowsDb.test.ts`, in `npm run test:db`) that the steps of a turn are in the order `validate_tool_calls`, the call steps, `validate_message`, and that a call to an unknown tool gives a row with result false that names the tool.
- [x] 1.3 In `executeStandaloneTurn`, write the row right after `runStandaloneStep` returns, and move the `validate_message` row after the held steps are written. Verify in `tests/annualStepDb.test.ts` (with `DB_TESTS=1`) that the steps of a turn are in the order `validate_tool_calls`, the call steps, `validate_message`, and that the content of `validate_message` did not change.
- [x] 1.4 Add the title of the step to `codeGateLabels` in `web/src/i18n.tsx`, name the row in the planner entry of `src/llm/llmStages.ts`, and update `docs/pipeline.md` (the row of one turn) and `docs/agents.md` (the list of gate steps). Verify `tests/llmStages.test.ts` passes.

## 2. The trace

- [x] 2.1 Add `showsTurnSummary` and `summaryKeys` to `web/src/components/timelineRows.ts` with unit tests for: a turn that only repeats a refusal (hidden), a turn with `ending` (shown, key `ending`), a turn with `message_judge` (shown), a failed `ending` (shown), an old turn with a failed `tool_calls` and no `validate_tool_calls` row (shown), a step with no turn number (shown). Verify the tests pass.
- [x] 2.2 Apply `showsTurnSummary` where the trace rows are built, so the workspace trace and the admin viewer both follow it with the grouped view on or off. Verify with a unit test of the row builder that a hidden row is in neither list and that the step is still in the list the run outcome is read from.
- [x] 2.3 In `fileBlocks.ts`, make `isFailedTraceRow` true for a tool-call step with `detail.refused === true`. Verify with a unit test that a run block whose only failed row is a refused call is marked failed.
- [x] 2.4 Show the keys of `summaryKeys` after the result of a `validate_message` row in `Timeline.tsx` and `admin/AgentConversationsCard.tsx`. Verify `npx tsc -p web --noEmit` passes.

## 3. Whole change

- [x] 3.1 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`, and verify all pass.
- [x] 3.2 Check in a browser on a local planner run, with the rows of a second turn added to the page data in the browser only (no paid model call): each new turn starts with `validate_tool_calls`; a turn that only ran tools shows no `validate_message` row; the last turn shows `validate_message` with `ending` after its result; a refused call marks the run block as failed. A run recorded before the change still opens with no missing row.
