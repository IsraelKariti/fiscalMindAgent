## 1. The AI tests judge each turn (before the wording, so its effect can be measured)

- [ ] 1.1 `evals/capitalRun.ts`: a run with the documents and files of a case in memory; one turn = `parseTurnCalls`, the app's judge functions in the app's order with one run state, accepted list changes applied in memory, the intake state of the next turn built with the app's function (`buildIntakeState`, exported or moved), a real result or refusal text per call.
- [ ] 1.2 `evals/stages.ts`: the executor of a declaration of capital case uses this run; the judge plays the stored calls again through it and reads the end state; a corrected refusal does not fail the gate and is listed in `corrected_refusals`.
- [ ] 1.3 `tool_results` of a case means the outcome of a file check only; an entry for another tool is refused when the cases are loaded.
- [ ] 1.4 `expects.max_corrected_refusals`, and the total of corrected refusals in the run summary of a model.
- [ ] 1.5 Unit tests of the in-memory run with fixed call lists: the production case (decision alone, then items alone: two refusals with the real texts), the corrected run, a second item in a later turn accepted, a refusal never put right, a refused file attach, `max_corrected_refusals`.
- [ ] 1.6 Judge the stored runs again for free; read every case that changes and confirm the app would refuse the same run; write the new counts in `design.md`.

## 2. The wording

- [ ] 2.1 The description of `set_required` in `decisionTools.ts` says "in the same turn" and that a required decision alone is refused; no "then".
- [ ] 2.2 `prompt/action_1_clarify.md`: the `required` bullet says the decision and the add calls go in the same turn.
- [ ] 2.3 Update the tests that hold the old description, and add the two scenarios of the spec (the description of the long-named tool, the prompt section).

## 3. The cases, docs and checks

- [ ] 3.1 `evals/cases/planner.json`: `max_corrected_refusals: 0` on `dec_03`, `dec_35`, `dec_66`; correct the note of `dec_66`; the `judge` text at the top of the file describes the new judging.
- [ ] 3.2 `evals/README.md`, the `add-eval-case` and `run-evals` skills, `docs/agents.md`: the declaration of capital tests judge turn by turn; what `tool_results` means now.
- [ ] 3.3 `npm run typecheck`, `npm test`, `npm run test:db`.
- [ ] 3.4 Ask the owner before the paid `planner` AI tests; after a yes run them on the configured model and compare with the re-judged counts of 1.6: pass count, and the total of corrected refusals.
