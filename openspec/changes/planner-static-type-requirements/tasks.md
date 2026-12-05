## 1. Query building

- [x] 1.1 Change the document line in `buildDocumentsSection` to print the reference to the type's entry instead of the paragraph; verify with unit tests for: pending row with a drifted description, two rows of one type, a row whose description equals the catalog text, a `not_required` row
- [x] 1.2 Make `buildTypeRequirementsSection(token, taxYear)` print every type of `CAPITAL_DOCUMENT_CATALOG` in catalog order (fenced DOCUMENT TYPE REQUIREMENTS section, the fixed opening line, one `[type: <key>]` entry per type, empty string when no tax year); verify with unit tests: 17 entries in catalog order, each paragraph with the tax year filled in, no section without a tax year
- [x] 1.3 Remove the list argument from `buildPrompt`; the section is placed in `fixedParts` after the questionnaire from the tax year alone; verify with unit tests that the order is questionnaire → type requirements → earlier messages, that `cacheBoundary` still points at the last earlier message, and that `systemInstruction` does not name the section
- [x] 1.4 Unit test for the constant section: build the prompt for one client with different documents (none, one type, a new type, a `not_required` one) and one more delivered exchange, and verify the questionnaire, the type requirements and the earlier messages of the first input are a byte prefix of every later input; build for a second client of the same tax year and verify the sections differ only in the fence token

## 2. Remove the per-client list

- [x] 2.1 Delete `nextShownTypeKeys` and its tests, the save step in `buildPlannerPrompt` (`plan.ts`), `clients.setPlannerTypeKeys`, the `planner_type_keys` field of the client row type, and the list argument in `evals/stages.ts`; verify `npm run typecheck` passes and `grep -r planner_type_keys src evals tests` finds nothing
- [x] 2.2 Add migration `092_drop_clients_planner_type_keys.sql` (`ALTER TABLE clients DROP COLUMN IF EXISTS planner_type_keys`); run `npm run db:migrate` and verify the column is gone

## 3. Docs

- [x] 3.1 Update `docs/pipeline.md`, `docs/agents.md` and the planner query layout in `src/gemini/llmStages.ts` to the constant section (no stored list, no `nextShownTypeKeys`); verify they name `buildTypeRequirementsSection` and DOCUMENT TYPE REQUIREMENTS and no longer name `nextShownTypeKeys` or `planner_type_keys`

## 4. Verification

- [x] 4.1 Build the planner query for a real local client without a model call and verify the section holds 17 entries before the earlier messages and that the start of the input is identical after a document of a new type is added
- [x] 4.2 Run `openspec validate planner-static-type-requirements --strict`, `npm run typecheck` and `npm test`; verify all pass
- [ ] 4.3 Run the planner evals on the configured model before and after the change and compare; verify no case that asks for a document or names its accepted forms gets worse, and no case asks for a document of a type the client does not have
- [ ] 4.4 On the local stack with an Anthropic planner model, run two planner calls for one client a few minutes apart and verify in the call modal that the second call's cached tokens cover the tools, the instructions, the type requirements and the earlier messages
