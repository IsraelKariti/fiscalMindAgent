No paid evals are run for this change (user decision).

## 1. Input order and blocks

- [x] 1.1 In `buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`), build two lists instead of `sections`: stable (CLIENT IDENTITY, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS) and volatile (UNSENT DRAFTS, VERIFICATION RESULTS, COLLECTION DEADLINE, WHATSAPP CHANNEL, RUN CONTEXT), each filtered for empty sections. Verify: a unit test asserts the order of the section opening lines in `contents` for a client that has all ten sections.
- [x] 1.2 Replace the single `tail` part with two parts: `stable` (the closing line of the earlier-messages section + the stable sections) and `volatile` (the volatile sections + the new messages section). Keep the same blank-line separators, so `contents` holds every section with the same text as before. Verify: a unit test asserts that each section's text (opening line to closing line) is byte-identical to the output of its builder function, and that `splitInputBlocks` returns the `stable` block ending at the closing line of the last stable section.
- [x] 1.3 Update the comments that say RUN CONTEXT is first (`PLATFORM_SECTIONS.runContext`, the doc comment of `buildRunContextSection`, the order comment in `buildPrompt`). Verify: `git grep -n "FIRST section of the input" src/` returns nothing.

## 2. Cache marks

- [x] 2.1 In `src/gemini/wireRequest.ts`, change `InputBlocks.cacheBoundary: number | null` to `cacheBoundaries: number[]` (ascending, at most two) and make `cacheMarksOf` emit one `input` mark with the admin lifetime per valid boundary (integer, in range, at least one block after it). Update every user of the field (`prompt.ts`, `plan.ts`, `decide.ts`, `llmCall.ts`, `generate.ts`, `evals/stages.ts`). Verify: `npm run typecheck` passes and a unit test asserts four marks in the order system, input, input, last_message for a planner request with an earlier message, and three marks for one without.
- [x] 2.2 In `src/gemini/anthropic.ts`, make `withCacheMarks` apply every `input` mark. Verify: a test in `tests/sentBodies.test.ts` asserts that the sent body has `cache_control` on exactly the last earlier-message block and the `stable` block of the first user message, plus the last block, and no more than four `cache_control` entries in the whole body.
- [x] 2.3 In `buildPrompt`, return `cacheBoundaries`: the last earlier-message block when an earlier message exists, then the `stable` block. Verify: unit tests for a client with earlier messages (two boundaries) and for first contact (one boundary, the `stable` block).
- [x] 2.4 Update `tests/plannerMessageCaching.test.ts` and `tests/runContextSection.test.ts` for the new order and the new field, and add a test for the delta scenario "Only the clock moved": two `buildPrompt` calls with a different `now` give inputs that are identical up to the end of the `stable` block. Verify: `npm test` passes.

## 3. Docs and production check

- [x] 3.1 Update `docs/agents.md` (the input order list, "up to three marks" → four, the block description) and `docs/pipeline.md` (the row of `cacheMarksOf`). Verify: `git grep -n "three marks" docs/` returns nothing.
- [ ] 3.2 After the deploy to production, open two consecutive planner calls of one client that ran inside one cache lifetime with no document change (`/api/admin/llm-calls?clientId=...`). Verify: the second call's `sent.cacheMarks` has four entries, its 5-minute cache-write tokens are lower than the first call's total per-run write, and its answer reads as a normal reply. Report the numbers to the user, and the share of runs that read the stable block if a week of calls is available (design.md, first risk).

## 4. Commit

- [x] 4.1 `git pull --rebase origin master`, `npm run typecheck`, commit, `git push origin master`. Verify: the push succeeds and the sandbox deploy starts.
