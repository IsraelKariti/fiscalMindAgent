## 1. One block per section in the planner input

- [x] 1.1 In `buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`) pass one part per stable section, one per volatile section and one for the new messages section to `joinInputParts`, per design decision 1, and set `cacheBoundaries` to the last old message part and the last stable part; verify `npm run typecheck` passes
- [x] 1.2 Add unit tests in `tests/plannerMessageCaching.test.ts`: the joined text equals the text built the old way for a full record, a client with no old message, a client with no stable section beyond identity, and a client with no questionnaire; each section is one block; the boundaries point at the last old message and the last stable section; verify the tests pass
- [x] 1.3 Update the existing tests that pin the cut offsets or the boundary indexes (`tests/plannerMessageCaching.test.ts`, `tests/sentBodies.test.ts`, `tests/wireRequest.test.ts` where they build a planner input); verify `npm test` passes

## 2. Block names, marks and tokens in the pure rules (`src/llm/cacheBlockMap.ts`)

- [x] 2.1 Write `blockNamesOf(blockTexts)` per design decision 2 and use it in `bordersOf` (the block keeps its text out of the result; `name` replaces `label`); verify with unit tests: one section per block, numbered old messages (with and without the opening line in the block), the new messages block with a range, an older merged block joined by ` + `, a closing line never names a block, the first-line fallback
- [x] 2.2 Add a unit test that runs `blockNamesOf` over the blocks of a real input built by `buildPrompt` and checks every block has a section name; verify it passes
- [x] 2.3 Write `prefixHashesOf(body)` (the chained hashes of design decision 3) and `nearestBorder(range, borderTokens, readTokens)`; remove `findReadEnd` and `MAX_COUNT_REQUESTS`; verify with unit tests: equal bodies give equal hashes, a changed block changes its hash and every later one, marks and `max_tokens` do not change a hash, nearest border inside the range
- [x] 2.4 Change `cacheMapParts`, `firstMissedOf` and `cacheMapViewOf`: each part carries `name`, `mark` and `tokens` (from `borderTokens`; null when not recorded), the instructions row carries the tools-and-instructions number; a version-1 map still renders, with null tokens; verify with unit tests, including "the tokens up to the end of the read add up to the counted tokens"

## 3. Stored counts and the job

- [x] 3.1 Add migration `096_llm_prefix_token_counts.sql` (the table of design decision 3); verify `npm run db:migrate` runs clean
- [x] 3.2 Add `getPrefixTokenCounts(model, hashes)` and `putPrefixTokenCount(model, hash, tokens)` in a query module, and extend `listIdsMissingCacheBlockMap` to return calls whose map is done with a version below 2; verify with `npm run test:db` cases: stored counts come back, a second put of the same hash is ignored, a version-1 map is listed and a version-2 or failed map is not
- [x] 3.3 Rewrite `workOutCacheBlockMap` (`src/llm/cacheBlockMapJob.ts`): read stored counts, count the missing borders one at a time and store each, pick the end of the read (usage report, else nearest counted border in the range), store the version-2 map; replace a map below version 2, skip a version-2 or failed map; verify with unit tests using fakes: a first call counts every border, a later call counts only the new ones, an identical call counts none, a failure after some counts keeps them and the next run continues, the dedicated-key rule still holds
- [x] 3.4 Pass the two new query functions in `cacheBlockMapDeps` (`src/queue/cacheBlockMapWorker.ts`); verify `npm run typecheck` passes

## 4. API, script and page

- [x] 4.1 Return the new part fields from `adminGetLlmCall` and `scripts/showCall.ts` (they pass the view through); update `CacheMapPart` in `web/src/api.ts`; verify `npm run typecheck` and `npx tsc -p web --noEmit` pass
- [x] 4.2 Rework the list in `CacheMapSection` (`web/src/components/admin/AdminLlmCalls.tsx`): columns status, block number, name, mark sign with lifetime, tokens; the summary line names the first missed part by number and name; strings in `web/src/i18n.tsx`, styles in `web/src/styles.css`; verify `npm run build:gui` passes
- [x] 4.3 Check the page in a headless browser on the local site with a seeded call (see the local UI browser check note): names, mark signs on the marked parts only, token numbers that add up, a version-1 map shows dashes for tokens; delete the seeded call afterwards

## 5. Live checks

- [x] 5.1 Locally with the Anthropic key: send two direct calls that carry the planner's new block cuts and marks (as on 2026-12-08), run the job on both, and verify the second call's end of read is right and it sent count requests only for its new blocks. Done 2026-12-08 on `claude-haiku-5-5` with three calls: A with the old cut (one stable block, one volatile block) stored 47,425 tokens for 1 hour; B, the same text with one block per section, read all 47,825 tokens and stored nothing, so the provider's stored copies do not depend on the block cuts and no client stores its input again after the deploy; C (one new client message, later clock) read up to REQUIRED DOCUMENTS (47,425 reported, 47,429 counted) and sent 2 count requests, for its 2 changed blocks
- [x] 5.2 Locally: seed a call with a version-1 map, restart the worker, and verify the map becomes version 2 with token numbers with no job added by hand, and a second restart adds no job
- [x] 5.3 Run `npm run typecheck`, `npm test` and `npm run test:db`; all pass
- [x] 5.4 Commit and push per the repo Git workflow
- [ ] 5.5 After the production deploy (owner deploys): through the admin API verify that the calls with a map all have token numbers, that a new planner call has one block per section with marks on the last old message and the last stable section, and that the second call of a client after the deploy reads its cache; note here whether the first call after the deploy stored its input again. First half done 2026-12-09 (production on 8831acf): all 87 calls with a map are done again and every part has a token number (the tools part has none by design, the instructions part carries the shared number); old calls show joined names such as `CLIENT IDENTITY + INTAKE STATUS + TEAM QUESTIONS + REQUIRED DOCUMENTS + WEBSITE DOWNLOADS` and their marks. Still open: no planner call ran after the deploy yet (newest is 2026-12-08 14:25 UTC), so the one-block-per-section check and the cache-read check wait for the next planner calls
