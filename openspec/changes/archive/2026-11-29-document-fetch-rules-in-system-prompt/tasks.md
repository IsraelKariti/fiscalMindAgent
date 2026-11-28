## 1. Baseline

- [x] 1.1 Run the planner evals on the current code with the `run-evals` skill and keep the result file as the baseline; verify the run file exists and note the scores of the cases that contain a DOCUMENT FETCH section
- [x] 1.2 Check `evals/cases/planner.json`: if no case covers "client agreed, WhatsApp window open → `start_login`" and no case covers "no DOCUMENT FETCH section → no fetch offer", add them with the `add-eval-case` skill and re-run the baseline; verify the new cases appear in the baseline result

## 2. Move the rules

- [x] 2.1 Add the fetch rules block to `src/agents/declarationOfCapital/prompt.md` after the WhatsApp conduct block: a bold title, one opening sentence that the rules apply only when a DOCUMENT FETCH section appears in the input, then the text of `documentFetchPreamble()` unchanged; verify by diffing the block against the old function's output
- [x] 2.2 Remove `documentFetchPreamble()` from `prompt.ts` and its line in `buildDocumentFetchSection`; update the comment above the function (the "custom system prompts" reason no longer holds); verify `npm run typecheck` passes
- [x] 2.3 Add tests beside `tests/runContextSection.test.ts`: the system instructions contain the action rules (`client_agreed`, `start_login`, `cancel`); the DOCUMENT FETCH section of `contents` contains the site block and not the action rules; with no provider the section is absent and the system instructions are identical to the with-provider case; verify `npm test` passes

## 3. Check behavior

- [x] 3.1 Re-run the planner evals and compare with the baseline; verify the fetch cases and the overall score did not get worse, and report any case that changed
- [ ] 3.2 Open `#/llm-stages` locally and verify the planner's system instructions show the new block and the sample input's DOCUMENT FETCH section no longer shows the rules

## 4. Docs

- [x] 4.1 Update the DOCUMENT FETCH description in `docs/agents.md` (rules in the instructions, state in the input); verify the text matches the code
- [ ] 4.2 After deploy, open one production planner call of a client with a fetch site and verify its full-price input tokens dropped by about 2,000 compared with call `0bd90ad4`
