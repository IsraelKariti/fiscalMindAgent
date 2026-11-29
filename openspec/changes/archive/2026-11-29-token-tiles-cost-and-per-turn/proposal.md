## Why

The token tiles on the admin call page (`#/llm-calls/<id>`) show a token count and a price per million tokens, but not what those tokens cost. The admin has to multiply by hand to see which kind of token made the call expensive. For a call that took several model turns, the tiles show only the sum, so the admin cannot see which turn read the cache, which turn wrote it, or which turn cost the most.

## What Changes

- Each token tile (input, output, thinking, cached, cache-write) also shows the dollar cost of its tokens: the tile's token count times the tile's price.
- For a call that took more than one model turn, the page shows, under the existing tiles, one more row of the same tiles for each turn, in turn order. Each turn row has the five token tiles (count, price, cost) and that turn's cost.
- The six tiles of a row (five token tiles and the cost tile) sit on one line, for the whole-call row and for each turn row. Today the cost tile drops to a second line.
- The existing tiles keep their content: they keep showing the sum over all turns and the total cost.
- The admin API that serves one call returns the per-turn token counts. The "copy details" text and `npm run call` carry them too.
- Per-turn counts are worked out from the provider's raw usage report that every call already stores, so calls recorded before this change show per-turn tiles as well. No database change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `llm-call-cache-usage`: the call page tiles gain a cost line, and a multi-turn call gains a row of tiles per turn.

## Impact

- Server: `src/api/llmAdmin.ts` (one call's response), a new pure module that turns one raw usage block into token counts per provider (reusing the mapping in `src/gemini/anthropic.ts`, `src/gemini/openai.ts`, `src/gemini/generate.ts`), `scripts/showCall.ts`.
- Web: `web/src/components/admin/AdminLlmCalls.tsx` (tiles), `web/src/api.ts` (call type), `web/src/i18n.tsx` (labels), `web/src/styles.css` (turn rows).
- No migration, no change to stored costs, no change to any other screen.
