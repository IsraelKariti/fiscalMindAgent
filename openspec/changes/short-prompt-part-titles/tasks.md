## 1. Short title of a template part

- [x] 1.1 Add `promptSectionShortTitle(text)` to `src/agents/shared/promptFile.ts`: the result of `promptSectionTitle`, cut before the first " (" or the first " - ", trimmed. Verify with new cases in `tests/promptSections.test.ts`: a title with tools in brackets, a title with a dash subtitle, "התנהלות ב-WhatsApp" unchanged, "קביעת `send_at`" unchanged, a plain opening gives ''.
- [x] 1.2 In `describeAgentType` (`src/agents/shared/agentTypeDescription.ts`) set the `title` of a template part with `promptSectionShortTitle`. Verify by updating `tests/agentTypeDescription.test.ts`: `action_1_clarify` of the declaration of capital is "פעולה 1: בירור", `intake_questions` of the annual report is "השאלון הקבוע", `send_at` stays "קביעת `send_at`".
- [x] 1.3 Add a test in `tests/promptSections.test.ts` for both agent types: every part but the opening has a non-empty short title, no short title contains " (", and the short titles of one type are all different. Verify the test passes.

## 2. Names of the four blocks

- [x] 2.1 In `web/src/i18n.tsx` set `agentTypeBlockTitles` to the four names of the spec ("הוראות העבודה של הסוכן", "איך כל ריצה מסתיימת", "הגנה מפני הוראות שמגיעות מהלקוח", "לוח התאריכים לשבועות הקרובים"). Verify with a grep that the old names are gone from `agentTypeBlockTitles`.
- [x] 2.2 Reword the note of `scheduling_contract` in `agentTypeBlockNotes` so it speaks of "הוראות העבודה" and not of "התבנית"; read the other three notes and fix any that names a block by an old name. Verify with a grep for "התבנית" inside `agentTypeBlockNotes`.

## 3. Check

- [x] 3.1 Run `npm run typecheck` and the tests of `tests/promptSections.test.ts`, `tests/agentTypeDescription.test.ts` and the system prompt fixtures; verify all pass and the fixtures did not change (the prompt text is the same).
- [x] 3.2 Open `#/agents/annual_report_assistant` and `#/agents/declaration_of_capital` in a headless browser at a 13-inch width and take a screenshot of the prompt tab: every part row is one line with no tool name, the open part "פעולה 3: סיום הריצה" still shows the tools in its first line, the four blocks show the new names with their code names, and the variables tab shows the same names.
