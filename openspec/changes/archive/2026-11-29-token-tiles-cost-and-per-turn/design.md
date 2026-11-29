## Context

See proposal.md for the motivation.

What exists today:

- An `llm_calls` row stores the summed token counts, one price per token kind, the total cost, and `raw_usage`: the provider's usage block of every turn, in turn order (`runToolLoop` pushes one block per turn).
- The row does not store per-turn counts in the app's own convention (input total, output, thinking, cached, cache-write).
- Each adapter already turns a raw block into that convention when the call runs: `anthropicUsageMetadata` (anthropic.ts), the inline mapping in openai.ts, and Gemini's own `usageMetadata` read by `usageFromResponse` (generate.ts).
- The call page draws the tiles in `AdminLlmCalls.tsx`; the input tile uses `fullPriceInputTokens` (web `components/tokens.ts`).

## Goals / Non-Goals

**Goals:**

- A cost line on every token tile.
- Turn rows for multi-turn calls, old calls included.
- One mapping from a raw usage block to token counts, shared by the live call and the turn rows, so the two cannot drift.

**Non-Goals:**

- No change to stored counts, stored prices or stored costs.
- No per-turn figures on any other screen (call list, cost tab, usage page).
- No per-turn duration, attempts or tool-call list on the turn rows.

## Decisions

### Work out per-turn counts from `raw_usage` when the call is read, not store them

A new pure server module (`src/gemini/turnUsage.ts`) exports `turnUsageOf(provider, rawBlock, cacheTtl)` → `{ inputTokens, outputTokens, thinkingTokens, cachedTokens, cacheWriteTokens }`, with `inputTokens` the whole prompt, the same convention as the row. `adminGetLlmCall` maps `row.raw_usage` through it and returns `turnUsage` (an array, or null when `raw_usage` is null).

Why: `raw_usage` is already on every successful row, so existing calls (the production call the request was about) get turn rows with no migration and no backfill.

Alternative considered: a new `turn_usage` column written at call time. Rejected: old rows would show nothing, and it stores a second copy of what `raw_usage` already holds.

### One mapping per provider, used by both the adapter and the new module

- Anthropic: `turnUsageOf` calls the existing `anthropicUsageMetadata(block, cacheTtl)`.
- OpenAI: the inline mapping in `openai.ts` moves into an exported pure function (`openAiUsageMetadata`), and both the adapter and `turnUsageOf` call it. This is a move, not a behaviour change.
- Gemini: the block is Gemini's `usageMetadata`; read it with the same field names `usageFromResponse` reads.
- The two cache-write lifetimes are added into one `cacheWriteTokens`, because the row holds one cache-write price.

Why: the turn rows must add up to the stored sums. Sharing the mapping makes that true by construction, and a unit test checks it.

### The web computes costs; the server sends counts only

A tile's cost is `count × price` with the prices already on the call (`inputPricePerToken` and the others). The web computes it for the existing row and for each turn row. A turn's cost is the sum of its five tile costs. The turn's input tile uses `fullPriceInputTokens` on the turn's counts.

Why: the prices are per row, not per turn, and the web already has them. Sending counts only keeps `turnUsage` free of prices, like `raw_usage`.

The cost line uses `formatUsd` (four decimals under $1), the same as the total tile. A null price gives a dash.

### Layout

- The tile markup moves into one small component (`TokenTiles`) that takes counts, prices and an optional total, and is used for the existing row and for each turn row.
- Six tiles on one line: today `.llm-meta-tiles` is `repeat(auto-fit, minmax(130px, 1fr))`, so the sixth tile (the cost) drops to a second line when the window is a little too narrow. The grid becomes six equal columns (`repeat(6, minmax(0, 1fr))`), and falls back to the wrapping grid under a narrow-window breakpoint. Tile text sizes are lowered a little if needed so the cache-write tile's lines fit in one sixth of the row.
- Turn rows render only when `turnUsage` has more than one entry. Each has a small label ("turn N", the existing `adminLlmCallRawUsageTurn` word) above a `llm-meta-tiles` grid.
- Turn tiles are a little smaller than the main tiles (a modifier class), so the main row still reads as the summary.
- The cache lifetime line stays on the main cache-write tile only.

### `copy details` and `npm run call`

`copy details` serialises the call object the page holds, so `turnUsage` appears there once the API returns it. `scripts/showCall.ts` builds its own object from the row and adds the same `turnUsage` through `turnUsageOf`.

## Risks / Trade-offs

- [A raw block has a shape the mapping does not know (a future provider field change)] → `turnUsageOf` reads missing fields as 0 and never throws. If the per-turn sums do not match the stored sums, the page still shows the rows; the main row stays the stored truth.
- [A row whose cache-write tokens span both lifetimes has one stored price] → the cache-write tile cost uses that one price, as the main tile does today. This case needs an admin setting change in the middle of one call, so it is accepted.
- [Rounding: tile costs shown with four decimals may differ from the total by the last digit] → accepted and stated in the spec ("up to rounding").
- [More tiles on a long call (the turn cap times six)] → turn tiles are smaller, and the grid wraps.
