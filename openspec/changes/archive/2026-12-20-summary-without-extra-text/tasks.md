## 1. The summary text

- [x] 1.1 In `summaryText` (`src/agents/annualReport/questionnaire.ts`), pass the text to `answerTextHe` only for a question of kind `text`; update the comment above `SUMMARY_TEXT_MAX` and the function's comment. Verify: new unit tests in `tests/questionnaire.test.ts` for the three new scenarios of the delta spec (added detail on a "yes", added detail on several options, a free-text answer still shown), and the existing summary tests pass unchanged
- [x] 1.2 Check that no stored test thread shows a summary line with added text: search `evals/cases/planner.json` and `tests/` for a summary line that holds " - " after an option. Verify: none found, or the found text is updated by hand (no AI test run)

## 2. The added text the agent saves

- [x] 2.1 In `src/agents/annualReport/prompt/intake_questions.md`, the rule "רשום כל תשובה שיש בהודעה": after the words about `answer`, add the two rules (a text that only repeats the chosen options is not an addition, so `answer` stays ""; an addition is written short, in the client's own words, never a sentence about "הלקוח") and the two examples (two tax credits with nothing more → ""; "כן, אני שכיר באינטל ובטבע" → "אינטל, טבע"), and say that the answer of a question of kind text is in the client's own words too. Verify: the rule reads as one rule, and no other rule of the section changed
- [x] 2.2 In `src/agents/annualReport/tools/recordAnswer.ts`, the description of `answer`: add one line with the same two rules. Verify: `npm run typecheck` passes
- [x] 2.3 Refresh the two stored copies of the instructions (`tests/fixtures/systemPrompt/annual_report_assistant.txt`, and `tests/fixtures/plannerInput/annualReport-system.txt` with `UPDATE_PLANNER_INPUT_PINS=1`). Verify: the diff of the two files shows only the new sentences, and `tests/promptSections.test.ts` and `tests/plannerInputLayout.test.ts` pass
- [x] 2.4 Run `npm run typecheck` and `npm test`. Verify: both pass
- [ ] 2.5 Ask the owner whether to run the paid AI tests of the planner for this change. Verify: the owner's answer is written here; the run happens only after a yes

## 3. Documentation

- [x] 3.1 `docs/agents.md`, the paragraph on the questionnaire: say that the summary shows the chosen options, and a text only for a question with no options. Verify: the sentence is there
- [x] 3.2 Notion page "Annual report questionnaire" (read `STYLE.md` first): update the rule about the summary in the tab "Rules", and in the tab "The saved answer" the summary example and the two rules for the added text. Verify: the page is read back once and shows the new text
- [x] 3.3 Page "Extra text per question": change the row "In the summary the client gets" and the note under it, add the two rules for the added text, and publish at the same link. Verify: the page shows "עבודה כשכיר/ה או פנסיה: כן" for the summary

## 4. Check on a phone

- [ ] 4.1 The owner answers in words: the work question with an employer name, and the tax credits question with two credits and nothing more. Then the owner finishes the questionnaire and approves the summary. Verify: the summary line of the work says only "כן"; in the answers tab the work answer shows the employer name and the tax credits answer shows no added text; after the approval the agent asks for Form 106 of that employer and does not ask "at which employers"

## Archived

Archived 2026-12-20 at the owner's request. The unticked tasks above are steps of the owner (a paid AI test run that needs a yes, checks on a phone); they were not done before the archive.
