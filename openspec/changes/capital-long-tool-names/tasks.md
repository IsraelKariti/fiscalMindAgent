## 1. Before the names change

- [x] 1.1 Replace every test of `call.calledAs` that stands for "annual report agent" (eight places: `rg "calledAs \?" src`) by the fact it depends on. Verify `npm test` passes and the annual report unit tests show no changed text.

## 2. The names

- [x] 2.1 Add `src/agents/declarationOfCapital/toolNames.ts` (the fifteen long names and their shared names, as in the `planner-answer-tools` delta) and `CAPITAL_TOOLS`, and offer them in `profile.ts`. Verify with a unit test: fifteen tools, the order of `DECISION_TOOLS`, every name at most 64 characters, parameters unchanged, and twelve names equal to the annual report agent's names for the same shared tool.
- [x] 2.2 Make every refusal and result text in `checks/planner/`, `decisionSchema.ts`, `decisionJudge.ts`, `plan.ts` and `toolStepDetails.ts` name a tool through `offeredName`. Verify with unit tests of the refusals that a declaration of capital context gives the long name and the annual report context gives its own name as before.
- [x] 2.3 Rewrite the tool mentions in the ten prompt section files of the agent type, in `shared/prompt/scheduling_contract.md` and in the tool descriptions. Verify with a new unit test that the planner request of a declaration of capital client names no shared name in its system instructions or tool descriptions, and that the annual report request is unchanged character for character.
- [x] 2.4 Verify with a unit test of `parseTurnCalls` that a call by a long name runs as its shared tool with `calledAs` set, and that a call by a short name is refused as not offered.

## 3. Trace and admin screens

- [x] 3.1 Add the three new names to `web/src/components/stepGlyph.ts` and `stepSummary.ts`. Verify in `tests/stepGlyph.test.ts` and `tests/stepSummary.test.ts` that each long name has the icon, label and details of its shared tool, and that the short names still do.
- [x] 3.2 Tools tab: show the shared name on a card whose name differs, and open a card by either name. Verify in a browser on `#/agents/declaration_of_capital/tools/set_required` and on the annual report agent.
- [x] 3.3 Make the ending-tool check of `src/llm/answerChecks.ts` accept both names. Verify with its unit test.

## 4. Tests, AI tests, docs

- [x] 4.1 Update `evals/cases/planner.json` and `evals/stages.ts` so a case is judged by the shared name of the tool the model called. Verify `npm run evals:rejudge` gives the same results as before on the stored outputs.
- [x] 4.2 Update `docs/agents.md`, `docs/pipeline.md` and the "Tool links" section of `CLAUDE.md`. Verify the docs name the list file and say that a name can exist in both agent types.
- [x] 4.3 Run `npm run typecheck`, `npx tsc -p web --noEmit`, `npm test` and `npm run test:db`, and verify all pass.
- [ ] 4.4 Ask the owner for a yes, then run the paid planner AI tests on the configured model and compare with the last run. Verify no case that passed before fails now, or list the cases that changed.
