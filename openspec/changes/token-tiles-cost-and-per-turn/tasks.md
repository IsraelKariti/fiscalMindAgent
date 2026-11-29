## 1. Per-turn counts on the server

- [x] 1.1 Move the OpenAI usage mapping in `src/gemini/openai.ts` into an exported pure function used by the adapter; verify `npm run typecheck` and the existing tests pass with no changed expectations
- [x] 1.2 Add `src/gemini/turnUsage.ts` with `turnUsageOf(provider, rawBlock, cacheTtl)` for Anthropic, OpenAI and Gemini blocks (missing fields read as 0, never throws); verify with a unit test per provider, including an Anthropic block with a cache write, an OpenAI block with reasoning tokens and an empty block
- [x] 1.3 Add a unit test that the per-turn counts of a two-turn Anthropic raw usage add up to the sums `runToolLoop` produces for the same turns; verify `npm test` passes
- [x] 1.4 Return `turnUsage` (array in turn order, or null) from `adminGetLlmCall` in `src/api/llmAdmin.ts`; verify with `npm run call -- "<local multi-turn call link>"` after 1.5, or by calling the endpoint for a local multi-turn call
- [x] 1.5 Add the same `turnUsage` to the `scripts/showCall.ts` output; verify `npm run call` on a local two-turn call prints two entries, the first turn's first

## 2. Tiles on the call page

- [x] 2.1 Add `turnUsage` to the call type in `web/src/api.ts`; verify `npm run typecheck`
- [x] 2.2 Extract the tile row of `AdminLlmCalls.tsx` into a `TokenTiles` component (counts, prices, optional total tile, optional cache lifetime line) with no visual change; verify the call page looks the same in the browser
- [x] 2.2a Make `.llm-meta-tiles` a six-column grid with a wrapping fallback for narrow windows in `web/src/styles.css`; verify in the browser at desktop width that the total-cost tile is the sixth tile on the same line, and that no tile text is cut
- [x] 2.3 Add the cost line to each token tile (count × price, `formatUsd`, dash when the price is null); verify on a local priced call that the five tile costs add up to the total cost tile
- [x] 2.4 Render one labelled `TokenTiles` row per turn, with a turn-cost tile, when `turnUsage` has more than one entry; add the labels to `web/src/i18n.tsx` and the smaller-tile style to `web/src/styles.css`; verify on a local two-turn planner call that the turn rows add up to the main row, and that a single-turn call and a failed call show no turn rows
- [x] 2.5 Verify "copy details" on a two-turn call holds the two per-turn entries

## 3. Wrap up

- [x] 3.1 Run `npm run typecheck` and `npm test`; verify both pass
- [x] 3.2 Check the page in the browser in dark theme at a narrow width; verify the turn rows wrap and no tile text is cut
