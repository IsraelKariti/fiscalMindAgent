## 1. Baseline

- [x] 1.1 Add the incident planner case to `evals/cases/planner.json` (client's Phoenix pension and Harel study fund, spouse's Altshuler pension and Harel study fund with the spouse in the description only, sites available, state `none`; expects `document_fetch_action: null` and `message_excludes` for an Altshuler download offer). Verify: `npx tsc -p evals/tsconfig.json` passes and the case loads in a run with `--cases <id>`
- [x] 1.2 Add the second planner case (Altshuler state `agreed`, only the spouse's item waits; expects `document_fetch_action: "cancel"`). Verify: the case loads in a run with `--cases <id>`
- [x] 1.3 Add the questionnaire case to `evals/cases/questionnaire_schema_mapping.json` with the incident's answer (expects four instances, and the spouse's name in the titles of the two spouse items). Verify: the case loads in a run with `--cases <id>`
- [x] 1.4 Run the three new cases before any prompt change and store the result under `evals/results/` with a "before" name. Verify: the result file exists and shows how each case scores today

## 2. Item lines in `WEBSITE DOWNLOADS`

- [x] 2.1 In `documentFetch/flow.ts`, make `documentTypeState` return every pending matching item (`id`, `name`, `description`) next to the existing `pendingDocumentId`. Verify: a unit test with two pending matching items returns both, and `pendingDocumentId` is still the first
- [x] 2.2 Pass the pending items through `DocumentFetchPromptInput.documentTypes` from the place that builds it for the planner (`plan.ts` and any other caller of `buildPrompt`). Verify: `npm run typecheck` passes
- [x] 2.3 In `buildDocumentFetchSection` (`prompt.ts`), print one item line (id, title, description, sanitized like the `REQUIRED DOCUMENTS` line) under each waiting document line, and none under other lines. Verify: new tests in `tests/runContextSection.test.ts` cover one item with a description, two items, and a collected line with no item line
- [x] 2.4 Change the `none` state note to say the login details on file are the client's own only. Verify: the section test asserts the new wording
- [x] 2.5 Make `evals/stages.ts` pass the pending items when it builds the section, with the same matcher the app uses. Verify: `npx tsc -p evals/tsconfig.json` passes and the stored request of the incident case shows the item lines

## 3. The rule in the system instructions

- [x] 3.1 Add the paragraph of design decision 1 to the `WEBSITE DOWNLOADS` rules in `prompt.md`. Verify: a test asserts the system instructions hold the rule, and that they stay identical for two different clients of one year (existing caching test still passes)
- [x] 3.2 Update prompt fixtures and any test that pins the system instructions text. Verify: `npm test` passes

## 4. The questionnaire step

- [x] 4.1 Add the sentence of design decision 4 to `FORM_INTAKE_PROMPT` (`formIntakeCall.ts`). Verify: `npm test` passes, including the prompt fixture guard
- [x] 4.2 Check that the site matchers still accept a title that names the spouse (for example "קרן פנסיה של שי באלטשולר שחם"). Verify: a unit test on the Altshuler and Harel matchers with such titles

## 5. Evals and docs

- [x] 5.1 Run the three new cases after the changes, plus the existing planner cases that have a `document_fetch` block, and store the result with an "after" name. Verify: the new cases pass, and no existing download case that passed before now fails
- [x] 5.2 Run the full questionnaire stage cases. Verify: no case that passed before now fails
- [x] 5.3 Update `docs/pipeline.md` and `docs/agents.md` where they describe the lines of `WEBSITE DOWNLOADS`. Verify: a search for the section name in `docs/` shows text that matches the new lines
- [x] 5.4 Run `npm run typecheck` and `npm test`. Verify: both pass

## 6. Live check

- [ ] 6.1 On the local stack, with a test client whose list has a spouse's Altshuler pension, open the planner call and read the query. Verify: the item line with "של בן הזוג" appears under the pension line in `WEBSITE DOWNLOADS`, and the agent's reply asks for the file and offers no download
