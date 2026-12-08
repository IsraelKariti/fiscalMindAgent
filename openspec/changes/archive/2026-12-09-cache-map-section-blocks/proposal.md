## Why

The cache map of a planner call lists blocks, but a block is hard to read today: it shows only its first characters, and one block can hold five sections (the client record) or four (the per-run part), so most section names never appear in the map. The admin cannot see which sections a block stands for, where the cache marks are, or how many tokens each part costs.

## What Changes

- The planner's input is cut into one block per section. Today the client-record sections share one block and the per-run sections plus the new messages share another. The text of the input does not change, and the cache marks stay at the same places in the text.
- The cache map names every block by its section. Block numbers stay. A message block is a numbered version of its section, for example `MESSAGE THREAD - EARLIER MESSAGES #2`. A block of an older call that holds several sections lists all of them.
- The cache map shows a sign on every part that carries a cache mark, with the mark's lifetime.
- The cache map shows the number of tokens of every block, and one number for the tools and the instructions together.
- The token numbers are exact counts from Anthropic's free token-counting endpoint. A count of a request start is stored and reused, so each start is counted once ever. This replaces the search with its limit of 12 count requests per call.
- The calls that already have a cache map are worked out again by the platform itself after the deploy, so they get the token numbers too. No button and no manual step.
- Not included: saying which section changed since the previous call, more than 4 cache marks, a map for turns after the first, and one block per new client message (the new messages stay one block).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: new requirement — each section of the planner's input is its own block in an Anthropic request; the text and the cache marks do not move.
- `planner-cache-block-map`: the call page requirement changes (section names instead of first lines, a sign for cache marks, tokens per part); the counting requirement changes (every border is counted once and reused, no 12-request limit); the exactness requirement changes (counts of all borders are recorded); the data requirement changes (names, marks and tokens are part of the data); new requirement — existing maps are worked out again without a manual step.

## Impact

- Planner prompt: `src/agents/declarationOfCapital/prompt.ts` (`buildPrompt`, the block cuts and the two reusable-start boundaries). The text sent to the model is byte-identical. The first call of each client after the deploy may store its input again once, if the provider's stored copies depend on the block cuts.
- Cache map: `src/llm/cacheBlockMap.ts`, `src/llm/cacheBlockMapJob.ts`, `src/queue/cacheBlockMapWorker.ts`.
- Database: migration 096 — a small table of stored token counts per request start; the map on `llm_calls.cache_block_map` gains a version and the counts of all borders.
- Anthropic: more count requests than today on the first call of a client (one per block), few on later calls (only the new blocks). The endpoint is free; requests of one job run one at a time.
- Admin API, "copy details", `npm run call`: each part gains a name, a mark and a token number.
- Admin UI: `web/src/components/admin/AdminLlmCalls.tsx` (the cache map list), `web/src/i18n.tsx`, `web/src/styles.css`.
- Tests: `tests/cacheBlockMap.test.ts`, `tests/plannerMessageCaching.test.ts`, `tests/cacheBlockMapDb.test.ts`.
