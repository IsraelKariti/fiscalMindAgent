## 1. Baseline

- [x] 1.1 Run the planner evals on the current code with the `run-evals` skill and keep the result file as the baseline; verify the run file exists and note the scores of the cases that judge `send_at`

## 2. Move the calendar

- [x] 2.1 In `src/agents/declarationOfCapital/prompt.ts`, change `buildSystemPrompt` to `buildSystemPrompt(taxYear, now)` and append the calendar block (the rule sentence, then `formatUpcomingDates(now, env.ACCOUNTANT_TIMEZONE)`) as the last part, after the untrusted-data rule; verify `npm run typecheck` passes
- [x] 2.2 Remove the rule sentence and the calendar from `buildRunContextSection`, and pass `now` to `buildSystemPrompt` in `buildPrompt`; update the comments on both functions and on `PROMPT_PLACEHOLDERS` (identical per local day, not across days); verify `npm run typecheck` passes
- [x] 2.3 In `src/agents/declarationOfCapital/prompt.md`, change every reference to the calendar's place ("בלוח התאריכים שבמקטע RUN CONTEXT", "הלוח שבהמשך") to point to the calendar at the end of the instructions; verify with a grep for "לוח" that no reference still names RUN CONTEXT
- [x] 2.4 Update the comment in `src/agents/shared/upcomingDates.ts` that says the calendar lives in the RUN CONTEXT section; verify the comment matches the code

## 3. Tests

- [x] 3.1 Update `tests/runContextSection.test.ts`: RUN CONTEXT holds the clock and no calendar line; the system instructions end with the calendar and its first line is the local date of `now`, marked "היום"; verify `npm test` passes
- [x] 3.2 Add tests: two clients of two accountants at different hours of one local day give identical system instructions; two runs on different days give instructions that differ only after the calendar title; a run at 00:05 local time starts the calendar on the new day; verify `npm test` passes

## 4. Check behavior

- [x] 4.1 Re-run the planner evals and compare with the baseline; verify the `send_at` cases and the overall score did not get worse, and report any case that changed
- [x] 4.2 Update the planner's description in `src/gemini/llmStages.ts` (the RUN CONTEXT summary no longer lists the calendar; the instructions end with the calendar, added at call time); verify on `#/llm-stages` locally that the text is correct

## 5. Docs

- [x] 5.1 Update `docs/agents.md` and `docs/pipeline.md` where they say where the calendar lives; verify with a grep that no doc still places it in RUN CONTEXT
- [ ] 5.2 After deploy, open two production planner calls of the same day and verify the second one's full-price input tokens dropped by about the size of the calendar
