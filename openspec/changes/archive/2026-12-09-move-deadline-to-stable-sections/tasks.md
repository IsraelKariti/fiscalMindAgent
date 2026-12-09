## 1. Tests first

- [x] 1.1 In `tests/plannerMessageCaching.test.ts`, add a case for a client with a due date, a draft and an enabled WhatsApp channel: COLLECTION DEADLINE comes after REQUIRED DOCUMENTS (and after WEBSITE DOWNLOADS when present) and before UNSENT DRAFTS, and the last entry of `cacheBoundaries` is the block that ends with the closing line of COLLECTION DEADLINE. Verify the case fails before the code change.
- [x] 1.2 Add a case for two runs on two different UTC days with no other change: the two inputs are identical up to the start of the COLLECTION DEADLINE block, and the block shows the new days left. Add a case for two runs an hour apart on the same UTC day: the inputs are identical up to the end of the stable sections. Verify by running the test file.
- [x] 1.3 Add a case for a client with no due date: the input has no COLLECTION DEADLINE section and the last entry of `cacheBoundaries` is the last stable section that is present. Verify by running the test file.

## 2. Code

- [x] 2.1 In `buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`), move `buildDeadlineSection(token, client, now)` from `volatileSections` to the end of `stableSections`. Update the two comments: the stable sections change with the client's record, and the deadline is the one exception (days left, once per UTC day, kept last); the volatile list no longer names the days left. Verify that the cases of group 1 pass.
- [x] 2.2 Run the whole test suite and `npm run typecheck`. Fix every test that pinned the old order or the old block counts (check `tests/cacheBlockMap.test.ts`, `tests/unsentDraftsSection.test.ts`, `tests/typeRequirementsSection.test.ts`, `tests/querySectionItems.test.ts`). Verify that both commands pass.

## 3. Docs

- [x] 3.1 In `docs/agents.md` (the list of input parts under the prompt caching chapter), move COLLECTION DEADLINE from the volatile sections to the end of the stable sections and state the exception to the "never with the clock" rule. Verify by reading the list against the order in `buildPrompt`.
