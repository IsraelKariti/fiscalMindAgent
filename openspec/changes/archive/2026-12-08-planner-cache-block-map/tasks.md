## 1. Database

- [x] 1.1 Add migration `095_llm_calls_cache_block_map.sql` with the nullable `cache_block_map jsonb` column on `llm_calls`; verify `npm run db:migrate` runs clean and `\d llm_calls` shows the column
- [x] 1.2 In `src/db/queries/llmCalls.ts` add `getCacheMapRow(id)` (provider, purpose, model, user_id, dedicated_key_hint, first sent body, first raw usage block, the stored map), `setCacheBlockMap(id, map)`, and make `insert` return the new id; verify `npm run typecheck` passes

## 2. Pure rules (`src/llm/cacheBlockMap.ts`)

- [x] 2.1 Write `bordersOf(body)`: the tools, the instructions and the input blocks of an Anthropic first-turn body, with each block's mark lifetime and first-line label; verify with a unit test on a body with 1-hour and 5-minute marks
- [x] 2.2 Write `readEndRange(borders, usage)` and `readEndFromUsage(borders, usage)`: "none" for 0 read tokens, the one possible border when the usage report leaves only one (the last 1-hour mark when the 1-hour write is 0, the last mark when nothing was stored), otherwise null (search needed); verify with unit tests for the three cases and the 5-minute lifetime case
- [x] 2.3 Write `findReadEnd(lo, hi, readTokens, countAt)`: binary search with an injected `countAt(k)`, nearest of the two neighbours, at most 12 calls; verify with unit tests using a fake counter (exact match, off by a few tokens, border 0, last border, 150 blocks stays under 12 calls)
- [x] 2.4 Write `cacheMapParts(body, readEnd)` and `firstMissedOf(parts)`: statuses `read` / `stored_1h` / `stored_5m` / `not_stored` per the design; verify with unit tests for the three production patterns (read ended after block 74 of 76, read ended after the instructions, nothing read)
- [x] 2.5 Add the new test file to the `test` script in `package.json`; verify `npm test` runs it and passes

## 3. Counting and the background job

- [x] 3.1 Write `countRequestOf(body, k)` in `src/llm/cacheBlockMap.ts` (the body's model, tools and system, the first k input blocks, no `cache_control`, a one-character message for k = 0) and `countTokensAnthropic(request, apiKey)` in `src/llm/anthropic.ts` (`messages.countTokens`); verify with a unit test that the request it builds has no `cache_control` and the right block count
- [x] 3.2 Write `resolveCountKey(row)`: the dedicated key when `dedicated_key_hint` is set and still matches, the platform key when it is null, a "key gone" result otherwise; verify with unit tests for the three cases
- [x] 3.3 Write `workOutCacheBlockMap(callId)`: load the input, skip a row that gets no map, use `readEndFromUsage`, else search with `countPrefixTokens`, then `setCacheBlockMap`; verify with a unit test using a fake counter and a fake store that a full-read call stores `source: 'usage'` with 0 requests and an early-end call stores `source: 'counted'`
- [x] 3.4 Add `src/queue/cacheBlockMapQueue.ts` and `cacheBlockMapWorker.ts` (job id = call id, 5 attempts, exponential backoff from 60 s, concurrency 1, remove on complete; on the last failed attempt store `{ state: 'failed', error }`; a "key gone" result stores the failed state at once); start and close the worker in `src/worker.ts`; verify `npm run typecheck` passes (the worker log line on start is checked in 4.3)
- [x] 3.5 Add a job priority (new call 1, old call 10) and a worker limiter of 30 jobs a minute; verify with a unit test of the job options builder
- [x] 3.6 In `src/llm/generate.ts`, after the call row is written, add the job when the provider is `anthropic` and the purpose is in `SENT_BODY_PURPOSES`; the add never throws into the call; verify with a unit test that a queue error leaves the call's result unchanged

## 4. Old calls (automatic one-time run)

- [x] 4.1 Add `listIdsMissingCacheBlockMap(limit, before)` to `src/db/queries/llmCalls.ts` (Anthropic planner rows with a first sent body, a first raw usage block and no map, newest first, paged); verify with a `test:db` test: an eligible row is returned, and a row with a map, a row with no body, a row with no usage and an OpenAI row are not
- [x] 4.2 Write `enqueueMissingCacheBlockMaps()` (pages through the ids, adds one job per id with the old-call priority, job id = call id) and call it at worker start in `src/worker.ts` without blocking the start; verify with a unit test using a fake queue and a fake query that a second run after all rows have a map adds no job
- [x] 4.3 Locally: with old planner calls in the local database, start the worker and verify the old Anthropic calls get a map, a restart adds no job for them, and a new planner call's map is recorded before the remaining old ones. Done 2026-12-08 with a seeded call (the local database holds no Anthropic planner call): after a worker restart the call got its map with no job added by hand (read ended after block 4, 3 count requests); a second restart left the queue empty and the map unchanged. The order of new before old calls is covered by the unit test of the job options only

## 5. API, script and page

- [x] 5.1 Return `cacheMap` from `adminGetLlmCall` in `src/api/llmAdmin.ts` (state, readEnd, firstMissed, tokens, requests, source, parts; "being worked out" for an eligible row without a map; null when the call gets no section); verify with a unit test of the shaping function for done / pending / failed / none
- [x] 5.2 Print the same object in `scripts/showCall.ts`; verify `npm run call -- "<local call link>"` shows it for a new local planner call
- [x] 5.3 Add the cache map section to the call modal in `web/src/components/admin/AdminLlmCalls.tsx` with its strings in `web/src/i18n.tsx`: summary line, the three numbers, the list of parts with colour and text per status, the "being worked out" and "could not be worked out" states; include the map in "copy details"; verify `npm run typecheck` and `npm run build:gui` pass
- [x] 5.4 Check the page in a browser on a local planner call (see the local UI browser check note): the section shows, statuses match the call's tiles (read parts add up to the cached-tokens tile within the recorded difference)

## 6. Live check

- [x] 6.1 Locally, with the Anthropic key and the 1-hour lifetime: run two planner calls for one client a few minutes apart with a delivered message between them; verify the second call's map says the read ended at the first call's last earlier-conversation block and needed count requests. Done 2026-12-08 with direct Anthropic calls that carry the planner's marks (not through a conversation): the second call read 18,347 tokens, the map says block 4 (the first call's last earlier-conversation block), 3 count requests
- [x] 6.2 Run a third call with no change; verify its map has `source: 'usage'` and 0 count requests, then force a search for the same call once and verify it finds the same border; note the counted-against-reported difference in this file. Done 2026-12-08: usage-only map says block 6, the forced search finds block 6 too. Differences on `claude-sonnet-5-5`: counted is 4 tokens above reported at an input border (18,351 against 18,347; 22,852 against 22,848) and 77 above at the instructions border (9,354 against 9,277). A first input block shorter than about 40 tokens could therefore be read as "ended after the instructions"; the planner's first block is thousands of tokens
- [ ] 6.3 Verify the conversation timing is unchanged: the reply of a turn is sent while the map job is still waiting (stop the worker's new queue for one run, or check the timestamps)
- [x] 6.4 After the production deploy (owner deploys): read the old calls from the 2026-12-08 page through the admin API (`a8546537-6889-4c62-9e1a-df382c334e5e`, `9edbab96-fb65-44e3-b304-3c8ef2a475c1`, `5c27010e-5d0b-4f78-af92-4f299476af0b`) and verify their maps say: nothing read; read ended after the instructions; read ended after the instructions. Verify no eligible production call is left without a map. Done 2026-12-08 on version bf7ecf9: of 1,329 Anthropic planner calls, 87 have a map (17 from the usage report, 70 counted), 0 wait, 0 failed; the other 1,242 have no stored request body (recorded before 2026-12-05) and show no section. The three calls say: nothing read; ended after the instructions (47,558 counted against 47,481 reported); the same

## 7. Wrap-up

- [x] 7.1 Run `npm run typecheck` and `npm test`; both pass
- [x] 7.2 Commit and push per the repo Git workflow
