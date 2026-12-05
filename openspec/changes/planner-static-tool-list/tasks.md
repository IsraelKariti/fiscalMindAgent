## 1. Baseline

- [x] 1.1 Run the planner evals with the app's configured models (skill `run-evals`, planner stage only, about $15) and keep the report as the "before" result; verify the report file exists

## 2. One fixed tool list

- [x] 2.1 `decisionTools.ts`: export `DECISION_TOOLS` (terminal ×5, `ask_team`, `mark_collected`, `tie_file`, checklist ×6, `document_fetch`); remove `toolsForContext` and `decisionToolsKey`; `toolJsonSchemas()` takes no context and is computed once; verify `npm run typecheck` reports only the caller errors fixed in 2.3
- [x] 2.2 `decisionTools.ts`: add `toolUnavailableReason(name, ctx)` (design decision 2) and change `parseTurnCalls(calls, ctx)` to use it: unknown tool → existing fault listing the 15 names; tool that does not apply → fault with the reason and `tool: <name>`; verify with the new tests of 3.2
- [x] 2.3 Update the callers: `decide.ts` (`decisionToolsForContext` returns the constant list, `Map` cache removed), `plan.ts` · `executeTurn`, `decisionJudge.ts` · `judgeRun` (drop the `tools` parameter), `src/gemini/llmStages.ts`, `evals/stages.ts`; verify `npm run typecheck` passes

## 3. Tests

- [x] 3.1 `tests/decisionTools.test.ts`: replace the `toolsForContext` block — the list is the same 15 names in the fixed order for `CAPITAL`, `CAPITAL_WITH_FETCH` and `NO_INTAKE`, and `toolJsonSchemas()` is deep-equal across calls; update every `parseTurnCalls(..., toolsForContext(ctx))` call to pass `ctx`; verify the file passes
- [x] 3.2 `tests/decisionTools.test.ts`: add — `document_fetch` with `CAPITAL` (no fetch offer) is a fault whose reason says no website download is offered, and is accepted with `CAPITAL_WITH_FETCH`; `set_required` with `NO_INTAKE` is a fault whose reason names the questionnaire; `attestation` and `conclude` still fault as unknown tools; verify the file passes
- [x] 3.3 `tests/intakeDecision.test.ts` (line ~817): replace the "no `state_cost` tool without intake" assertion with "a `state_cost` call without intake is refused by the `tool_calls` check"; fix `tests/toolTransport.test.ts` and any other caller of the changed functions; verify `npm test` passes

## 4. Docs

- [x] 4.1 `docs/agents.md` (the tool list paragraph near line 55, and the `toolsForContext` mention near line 2302) and `docs/pipeline.md` (the planner row that names `parseTurnCalls`): describe the fixed list and add `toolUnavailableReason`; verify `grep -rn "toolsForContext" docs src evals tests` returns nothing

## 5. Verify

- [x] 5.1 Run the planner evals again with the same models and compare with 1.1: no case that passed before fails, and no run calls `document_fetch` without a WEBSITE DOWNLOADS section; record the comparison in the change folder's notes for the user
- [ ] 5.2 Local check with the dev stack the user runs: trigger two planner runs for the admin test client, one before and one after a website download becomes available (or with and without a fetch offer); open both LLM calls with `npm run call` and verify the tools block is identical and the second call's cached tokens cover the tools and the instructions
- [x] 5.3 `npm run typecheck`, commit and push per the repo git workflow
