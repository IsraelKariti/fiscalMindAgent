## 1. Pin the current output

- [x] 1.1 Add tests that hold the exact text of `buildClientIdentitySection` for: spouse with name and id, name only, id only, no spouse, each marital status, id on file yes/no; verify they pass on the current code
- [x] 1.2 Add tests that hold the exact text of `buildIntakeSection` for: unanswered questions, all settled, not settled, no intake (empty); verify they pass on the current code
- [x] 1.3 Add tests that hold the exact text of `buildDeadlineSection` for: future date, today, overdue, no date (empty); verify they pass on the current code

## 2. Text files and registry

- [x] 2.1 Add `client_identity.md`, `intake_status.md`, `collection_deadline.md` in `src/agents/shared/prompt/` and load them in `index.ts` as `INPUT_BLOCK_TEXTS` (with `run_context`); verify the service fails to load when a file is removed (test in `tests/promptSections.test.ts`)
- [x] 2.2 Add the optional `textId` to `PLANNER_INPUT_LAYOUT` entries and set it on the four blocks; verify with `npm run typecheck`
- [x] 2.3 Replace `RUN_CONTEXT_VARIABLE_INFO` with `INPUT_TEXT_VARIABLE_INFO` (meaning, changes, optional `values`) for the variables of all four texts; add a test that every `{{name}}` of the four files has an entry and every entry is used

## 3. Builders fill the texts

- [x] 3.1 Change `buildClientIdentitySection` to compute the four values and fill `client_identity.md`; verify the tests of 1.1 pass unchanged, and add the test of a client name that holds `{{marital_status}}`
- [x] 3.2 Change `buildIntakeSection` to fill `intake_status.md`; verify the tests of 1.2 pass unchanged
- [x] 3.3 Change `buildDeadlineSection` to fill `collection_deadline.md`; verify the tests of 1.3 pass unchanged
- [x] 3.4 Run `tests/plannerMessageCaching.test.ts`, `tests/plannerInputLayout.test.ts` and `tests/cacheBlockMap.test.ts`; verify the block cuts and cache marks are unchanged

## 4. Description and screen

- [x] 4.1 In `describeAgentType` take `id` and `text` of an input block from `textId`, build the `input` variables group from all text blocks of the agent type in request order (one card per name, `places` = the blocks that hold it), and serve `values`; update `tests/agentTypeDescription.test.ts`; verify it passes
- [x] 4.2 Update `web/src/api.ts` (`group: 'system' | 'input'`, `values`), the group title and note in `web/src/i18n.tsx`, and show `values` on the variable card in `AdminAgentType.tsx`; verify with `npx tsc -p web --noEmit`
- [x] 4.3 Assert in a test that the four text ids are not section ids of any agent type's system instructions

## 5. Docs and verify

- [x] 5.1 Add the three ids to "Section links" in `CLAUDE.md` and to `docs/agents.md`; verify the paths named there exist
- [x] 5.2 In a headless browser on both agent types: each of the three blocks shows its text with highlighted variables; `#/agents/<type>/prompt/client_identity` opens the block; the variables tab shows the input group with the `{{client_name}}` card linking to two blocks and the `{{list_state}}` card showing its three sentences
- [x] 5.3 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`; all pass
