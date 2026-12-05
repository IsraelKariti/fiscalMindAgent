## 1. Storage

- [x] 1.1 Add migration `091_clients_planner_type_keys.sql`: `clients.planner_type_keys text[] NOT NULL DEFAULT '{}'`; run `npm run db:migrate` and verify the column exists with an empty array on existing rows
- [x] 1.2 Add the field to the client row type and a `clients` store function that sets the list for one client; verify with `npm run typecheck`

## 2. Query building

- [x] 2.1 Add `nextShownTypeKeys(stored, documents, taxYear)` in `prompt.ts` (stored keys first, new keys after them in document order, using the same condition that prints the paragraph today); verify with unit tests: empty start, a second document of a known type adds nothing, a new type is appended, a `not_required` or retired document adds nothing and removes nothing
- [x] 2.2 Add `buildTypeRequirementsSection(token, typeKeys, taxYear)` in `prompt.ts`: fenced DOCUMENT TYPE REQUIREMENTS section, the fixed opening line, one `[type: <key>]` entry per key, empty string for an empty list, unknown keys skipped; verify with unit tests
- [x] 2.3 Change the document line in `buildDocumentsSection` to print the reference to the type's entry instead of the paragraph; verify with unit tests for: pending row with a drifted description, two rows of one type, a row whose description equals the catalog text, a `not_required` row
- [x] 2.4 Add the list argument to `buildPrompt` and place the section in `fixedParts` after the questionnaire; verify with unit tests that the order is questionnaire → type requirements → earlier messages, that `cacheBoundary` still points at the last earlier message, and that `systemInstruction` is byte-identical to the one before the change
- [x] 2.5 Add a unit test for the stable start: build the prompt twice for one client with a status change and one more delivered exchange between the two, and verify the first input's questionnaire, type requirements and earlier messages are a byte prefix of the second; build a third time with a new type and verify the earlier entries are unchanged and the new entry is last

## 3. Planner run

- [ ] 3.1 In `buildPlannerPrompt` (`plan.ts`): compute the list with `nextShownTypeKeys`, save it when it grew, pass it to `buildPrompt`; verify on the local stack that two planner calls of one client store the same list and that the recorded query of the second call starts with the same bytes as the first
- [x] 3.2 Update the planner eval stage in `evals/stages.ts` to pass the list computed from the case's documents; verify `npm run typecheck` passes

## 4. Docs

- [x] 4.1 Add the new step and function names to `docs/pipeline.md` and describe the new section in `docs/agents.md`; verify both name `nextShownTypeKeys`, `buildTypeRequirementsSection` and DOCUMENT TYPE REQUIREMENTS

## 5. Verification

- [ ] 5.1 Run the planner evals on the configured model before and after the change and compare; verify no case that asks for a document or names its accepted forms gets worse
- [ ] 5.2 On the local stack with an Anthropic planner model, run two planner calls for one client a few minutes apart and verify in the call modal that the second call's cached tokens cover the tools, the instructions, the type requirements and the earlier messages, and that its cache write no longer holds the requirements paragraphs
- [x] 5.3 Run `openspec validate planner-static-type-requirements --strict` and `npm run typecheck`; verify both pass
