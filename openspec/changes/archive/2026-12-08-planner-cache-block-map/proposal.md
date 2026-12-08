## Why

Anthropic reports only token counts for a call (`cache_read_input_tokens`, `cache_creation`), never which part of the request was read from the prompt cache. Finding where a planner call stopped reading the cache is manual work today: on 2026-12-08 a check of 255 production call pairs inside the 1-hour window needed a hand comparison of request bodies to find 6 real misses and their two causes. The call page should show this by itself for every planner call.

## What Changes

- After every Anthropic planner call, the platform works out, for the first model turn, where the cache read ended: after the instructions, after one of the input blocks, or nowhere (nothing read).
- The result is a cache map of the first turn: the tools, the instructions and every input block, each marked as read from the cache, stored for 1 hour, stored for 5 minutes, or sent without storing. The map names the first part that was not read.
- The work runs in the background in the worker. It never delays or fails the planner call, the reply or the conversation.
- The position is found with Anthropic's free token-counting endpoint: the platform counts the tokens of request starts and picks the block border whose count is nearest to the cache-read count. No count request is spent when the usage report alone gives the answer.
- The count is an estimate, so the map stores the difference between the counted tokens and the reported cache-read tokens, and the page shows it.
- A count request that fails (rate limit, provider error) is retried later. After the last retry the map is recorded as "could not be worked out".
- Calls recorded before this change get a map too. After the deploy the platform works them out by itself, in the background, with no button and no manual step. Only an old call with no stored request body or no usage report gets none.
- The admin call page shows the map; the admin API, the "copy details" text and `npm run call` carry it.
- Not included: fixing the causes of the misses found on 2026-12-08, a map for turns after the first, a "work it out now" button, and telling "changed since the previous call" apart from "new" (that needs the previous call's body).

## Capabilities

### New Capabilities
- `planner-cache-block-map`: for each Anthropic planner call, which parts of the first turn's request were read from the prompt cache and which were stored, how that is worked out in the background, and how the call page shows it.

### Modified Capabilities

None. The existing requirements of `llm-call-cache-usage` (tiles, raw usage) and `planner-prompt-caching` (input order, cache marks) stay as they are.

## Impact

- Database: one new nullable column on `llm_calls` for the map (migration 095).
- Worker: one new background queue and worker; the web app and the worker both add jobs to it after a planner call row is written.
- Anthropic: a one-time run over the old planner calls after the deploy (a few hundred calls in production, most of them need no count request). After that, about 7 extra count requests for a call whose read ended early, 0 for a call that read everything with the 1-hour lifetime. The count endpoint is free and has its own rate limit. The request text sent for counting is the same text the planner call already sent to the same provider, on the same key.
- Admin API: `GET /api/admin/llm-calls/:id` returns the map.
- Admin UI: `web/src/components/admin/AdminLlmCalls.tsx` gets a cache map section; `web/src/i18n.tsx` gets its strings.
- Scripts: `scripts/showCall.ts` prints the map.
