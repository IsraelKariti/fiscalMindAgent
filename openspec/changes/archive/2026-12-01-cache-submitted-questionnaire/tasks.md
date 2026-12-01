## 1. Baseline

- [x] 1.1 Run the planner evals (skill `run-evals`, planner stage) on the current code and keep the result as the baseline; verify the run file exists and note which cases with `form_answers` pass

## 2. Input order

- [x] 2.1 In `buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`) build the questionnaire section first and, when it is not empty, put it as its own part (section + blank line) in front of the earlier-conversation parts; remove it from the per-run `sections` list; verify by a test that the input of a client with `form_answers` starts with the opening fence of SUBMITTED QUESTIONNAIRE and holds that fence once
- [x] 2.2 Shift `inputBlocks.cacheBoundary` by one when the questionnaire part exists, and keep it null when there is no earlier message; verify by a test that the marked block still ends with the last earlier message
- [x] 2.3 Update the comments of `buildPrompt` and `buildFormAnswersSection` to describe the new place; verify `npm run typecheck` passes

## 3. Instructions and descriptions

- [x] 3.1 In `src/agents/declarationOfCapital/prompt.md` change the sentence that places the questionnaire after the list and says the earlier conversation opens the input (around line 26; check line 24 too): the questionnaire, when submitted, is the first section of the input and the earlier conversation follows it; verify no other sentence of the file states the old order
- [x] 3.2 Update the planner's input-order description in `src/gemini/llmStages.ts` (around line 153) to list SUBMITTED QUESTIONNAIRE first; verify the stages page text matches the real order

## 4. Tests

- [x] 4.1 In `tests/plannerMessageCaching.test.ts` add cases for a client with `form_answers`: section order (questionnaire, earlier conversation, RUN CONTEXT, new messages), block count 10 and boundary 8 for the 8-message thread, no boundary with no earlier message, and byte-stable start across a later clock, a newly approved document and two more messages; verify the new cases pass
- [x] 4.2 Verify the existing cases of that file (client without a questionnaire) pass unchanged: same first line, same block count, same boundary
- [x] 4.3 Adjust `tests/formAnswersSection.test.ts` only if it asserts the place of the section in the whole input; verify `npm test` passes

## 5. Docs

- [x] 5.1 Update `docs/agents.md` (the two places that describe `form_answers` in the prompt) and the prompt rows of `docs/pipeline.md` to say the questionnaire opens the input and is part of the cached start; verify by reading both passages against the code

## 6. Check

- [x] 6.1 Run the planner evals again and compare with the baseline of 1.1; verify no case that passed before fails now, and report any difference to the user before committing
- [x] 6.2 Run `npm run typecheck` and `npm test`; verify both pass
- [ ] 6.3 Live check (owner may skip): on an Anthropic planner model, trigger two planner runs a few minutes apart for a client with a questionnaire and one delivered agent message; verify in the second call's row that the cached tokens grew by about the size of the questionnaire compared with the same client before the change
