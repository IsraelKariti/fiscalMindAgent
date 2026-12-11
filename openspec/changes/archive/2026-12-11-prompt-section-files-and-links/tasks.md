## 1. Section files

- [x] 1.1 Before any edit, save the current rendered system instructions of both agent types (fixed `now`, fixed tax year) to a test fixture; verify the fixture test passes on the untouched code
- [x] 1.2 Add `loadPromptSections(dirUrl, ids)` to `src/agents/shared/promptFile.ts` (reads each `<id>.md` once, normalises line ends, trims the end, throws on a missing file); verify with a unit test for a missing file and for CRLF input
- [x] 1.3 Cut `src/agents/declarationOfCapital/prompt.md` into `prompt/<id>.md` files (ids per design decision 1) with `prompt/index.ts` holding the ordered list, and delete `prompt.md`; verify the joined text equals the old template plus the one blank line before "עובדות שהוכחו סגורות"
- [x] 1.4 Do the same for `src/agents/annualReport/prompt.md`; verify the joined text equals the old template character for character
- [x] 1.5 Add `promptSections` to `CollectorProfile` and build `promptTemplate` from it in both `profile.ts` files; verify `npm run typecheck` passes and the 1.1 fixture test passes (capital fixture updated by the one blank line only)
- [x] 1.6 Move the scheduling contract, the input-safety rule text and the calendar rule sentence to `src/agents/shared/prompt/scheduling_contract.md`, `input_safety.md`, `calendar.md`, read by `prompt.ts` and `promptSafety.ts`; verify the 1.1 fixture test still passes and `tests/promptSafety.test.ts` passes
- [x] 1.7 Add a test that each `prompt/` folder holds exactly the files its list names, that ids are unique per agent type across template parts and the three block keys, and that every part except `opening` has a title; verify it fails when a stray `.md` is added
- [x] 1.8 Run `npm run build` and verify the new `.md` files are under `dist/src/agents/**/prompt/`

## 2. API

- [x] 2.1 In `src/agents/shared/agentTypeDescription.ts` add `sections: { id, title, text }[]` to every system block (template: one per file, title from the first bold line; other blocks: one section with the block key as id); verify in `tests/agentTypeDescription.test.ts` that the section texts joined with a blank line equal the block text and that `goal` exists for both types
- [x] 2.2 Mirror the new field in the `web/src/api.ts` types; verify the web typecheck passes

## 3. Screen

- [x] 3.1 Add the address `#/agents/:agentType/prompt/:sectionId` to `web/src/components/admin/routePaths.ts` (parse and build); verify in `tests/adminRoute.test.ts` that it round-trips and that `#/agents/x/models` still parses as the models tab
- [x] 3.2 Render the template parts from the server's sections in `AdminAgentType.tsx` and delete `web/src/components/admin/templateParts.ts` and `tests/templateParts.test.ts` (also from the `test` script in `package.json`); verify the list of titles on both agent types matches the screen before the change
- [x] 3.3 Open, scroll to and briefly highlight the section the address names (template part or single-section block), and show an in-page note for an unknown id; verify by opening `…/prompt/goal`, `…/prompt/scheduling_contract` and `…/prompt/no_such_section` in the local browser check
- [x] 3.4 Add the copy-link control to every template part row and to the three single-section cards (Hebrew label in `web/src/i18n.tsx`, click does not toggle the row); verify the clipboard holds the full address and the row state does not change

## 4. Docs and wrap-up

- [x] 4.1 Update `docs/agents.md` (and the `prompt.md` mentions in code comments and in `llmStages.ts`) to the new folders, and state that section ids are stable because links use them; verify no `prompt.md` mention is left with a repo search
- [x] 4.2 Add the "Section links" rule to `CLAUDE.md` (link form, agent type to folder mapping, the three shared ids, never fetch over HTTP); verify by resolving `#/agents/annual_report_assistant/prompt/goal` and `#/agents/declaration_of_capital/prompt/calendar` by hand to existing files
- [x] 4.3 Run `npm run typecheck` and `npm test`; verify both pass
