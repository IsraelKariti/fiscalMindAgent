## Context

See proposal.md for the motivation. What the code has today:

- `buildPrompt` in `src/agents/declarationOfCapital/prompt.ts` joins the input from parts with `joinInputParts`, which returns the text and the cut offsets. The parts are: the questionnaire, the type requirements, one part per old message (`buildOldConversationParts`), one part `stable` (the closing line of the old conversation plus all stable sections joined by an empty line) and one part `volatile` (an empty line, all volatile sections, the new messages section). `cacheBoundaries` names the last old message and the `stable` part.
- The Anthropic adapter turns the cuts into content blocks (`splitInputBlocks`) and the boundaries into cache marks (`cacheMarksOf` in `src/llm/wireRequest.ts`, at most two input marks plus the 5-minute mark on the last block).
- The cache map (`src/llm/cacheBlockMap.ts`) reads the stored first-turn body: `bordersOf` gives the blocks with their marks and a first-line label; `findReadEnd` runs a binary search with at most 12 count requests; `cacheMapParts` gives each part a status. The job (`cacheBlockMapJob.ts`) stores `{ state, source, readEnd, readTokens, countedTokens, countRequests }` on `llm_calls.cache_block_map`.
- Anthropic's documentation (checked 2026-12-08): a cache copy is written only at a cache mark, and the 20-block lookback from a mark finds only copies an earlier request wrote. Each mark has its own lookback.

## Goals / Non-Goals

**Goals:**
- One block per section, with no change to the input text and to the places of the marks.
- A map whose rows are understandable alone: number, section name, mark sign, tokens, status.
- Exact tokens per block with few count requests over time.

**Non-Goals:**
- Finding which section changed between two calls.
- One block per new client message. The new messages section stays one block; its name shows the range of its message numbers.
- Splitting the tools from the instructions in the token numbers.

## Decisions

### 1. Cutting the input into one block per section

`buildPrompt` passes more parts to `joinInputParts`; nothing else about the text changes.

- Stable part: today `[closingLine, ...stableSections].join('\n\n')`. New: the first stable section's part is `closingLine + '\n\n' + section`, every later stable section's part is `'\n\n' + section`. When no stable section is present, the closing line is a part of its own, as the single `stable` part is today.
- Volatile part: today `'\n\n' + [...volatileSections, newMessages].join('\n\n')`. New: every volatile section and the new messages section is a part `'\n\n' + section`.
- `cacheBoundaries`: the index of the last old message part (when there is one) and the index of the last stable part. Same places in the text as today.

A unit test joins the new parts and compares the text with the text built the old way, for several client states, so the "text does not change" rule is pinned.

The lookback is not a risk: the mark on the last stable section finds its own earlier copy at the same block when nothing changed, and the mark on the last old message has its own window. The number of blocks between the two marks (at most six stable sections) is far below 20.

Alternative considered: also one block per new client message. Rejected for now: nothing before the newest-message mark is reused across runs there, so it adds blocks with no gain for reading the map.

### 2. Block names

A pure function `blockNamesOf(blockTexts)` in `src/llm/cacheBlockMap.ts` walks the blocks in order and keeps the name of the last opened message thread section.

- Opening lines: `^--- (?!END )(.+) \[[0-9a-f]+\] ---$`. Closing lines (`--- END …`) are skipped.
- Message lines: `^\[#(\d+)\] `.
- Name of a block:
  1. it holds message lines → `<thread section> #n`, or `#n–#m` for several; the thread section is the one opened in this block, else the one carried from an earlier block;
  2. else it holds opening lines → their names joined by ` + `;
  3. else → its first non-empty line, cut to 120 characters (today's label).
- A block that holds an opening line of a thread section and no message (the old conversation with no message) gets the plain section name by rule 2.
- A block with opening lines of other sections and messages (the per-run block of an older call: collection deadline, WhatsApp channel, run context, new messages) → all section names joined, with the message range after the thread section.

The section names are the ones in the text, so the map uses the same names as the query section cards of the modal.

### 3. Counting every border once

`count(k)` is the token count of the request start that ends at border k (border 0 = tools + instructions, border k = after input block k), built by `countRequestOf` as today.

A start is identified by a chained hash, so all hashes of a call are computed in one pass:

- `h0 = sha256(model, JSON of the tools, tool_choice, the texts of the instructions)`
- `hk = sha256(h(k-1), text of block k)`

New table (migration 096):

```
llm_prefix_token_counts (
  model       text not null,
  prefix_hash text not null,   -- hex sha256
  tokens      integer not null,
  created_at  timestamptz not null default now(),
  primary key (model, prefix_hash)
)
```

The job reads the stored counts of all its hashes in one query, sends a count request for each missing border, one at a time and in order, and inserts each result at once (`ON CONFLICT DO NOTHING`). A failure throws; the queue retries; the next try finds the stored counts and continues. No per-call request limit is needed: the number of requests is bounded by the number of blocks.

The hash does not include the cache marks or `max_tokens`: they do not change a token count.

Old calls and new calls of one client share starts only up to the first block whose cut differs. After the deploy the cuts change at the first stable section, so the first new call of a client counts its blocks from there on once.

Alternative considered: count each block alone and add the numbers up. Rejected: a block counted alone carries the request's fixed overhead and loses the token joins at its edges, so the numbers would not add up to the counts the cache read is compared with.

Alternative considered: estimate tokens from text length between a few counted borders. Rejected: the user asked for the number of tokens, and Hebrew text makes the estimate poor.

### 4. The end of the read

`readEndRange` (unchanged) gives the borders the usage report allows. One border → that is the end, `source: 'usage'`. Several → the border in the range whose count is nearest to the reported cache-read tokens, `source: 'counted'`. `findReadEnd` and its request limit are removed; the choice is a pure function over the list of counts.

### 5. What is stored on the call

```
{ state: 'done', version: 2, source: 'usage' | 'counted',
  readEnd, readTokens,
  countedTokens,          // count of the border where the read ended; null when nothing was read
  borderTokens: number[], // count(0) … count(n)
  countRequests }         // requests this run sent; 0 when every count was reused
```

Tokens of block k = `borderTokens[k] - borderTokens[k-1]`; the tools and instructions row shows `borderTokens[0]`. Names, marks and statuses are still built on read from the stored body, so the display rules can change with no re-run. A map with no `version` (from the first release) is shown as it is, with no token numbers.

### 6. Working the existing maps out again

`listIdsMissingCacheBlockMap` also returns the calls whose map is `done` with a version below 2. The worker's boot run (`enqueueMissingCacheBlockMaps`) therefore adds a job for them with the old-call priority, and the job replaces a map whose version is below 2 (today it skips a call that has a map). A `failed` map is not tried again. After the pass the list is empty, as today.

### 7. API and page

`cacheMapParts` returns for each part `{ kind, block, name, mark, tokens, status }` (`label` is replaced by `name`; the tools row keeps the tool count in its name). `firstMissed` carries the same fields. The API, `scripts/showCall.ts` and "copy details" pass them through.

The list in `AdminLlmCalls.tsx` gets a fixed row layout: status, block number, name, mark sign, tokens. The mark sign is a small pill with a pin-like symbol and the lifetime ("1 hour" / "5 minutes"), and the row under a marked part gets a stronger top border, so the places where a copy can end are visible while scrolling. Token numbers are right-aligned numbers with the locale's separators.

## Risks / Trade-offs

- [The provider's stored copies may depend on the block cuts, so the first call of each client after the deploy stores its input again] → One-time cost of one cache write per client; noted in the tasks as a thing to look at on the first production calls.
- [More count requests: one per block on the first call of a client, and for the re-run of the existing maps] → The endpoint is free; requests run one at a time; counts are reused across calls; the job retries on a rate limit and keeps what it counted.
- [The counted tokens at the instructions border are about 77 above the cached size (measured 2026-12-08)] → The number shown for "tools + instructions" is the counted one; the end-of-read line still shows counted against reported.
- [A name rule misses a future section format] → Rule 3 falls back to the first line, so a block is never unnamed; a unit test runs the rules over a real planner input built by `buildPrompt`.
- [The stored-counts table grows] → One small row per block per client; a few thousand rows a month at the current volume. No cleanup now.

## Migration Plan

1. Deploy with migration 096 (one new table).
2. The first worker start adds jobs for the calls with a version-1 map; they get token numbers by themselves.
3. Look at the first production planner calls after the deploy: the marks are on the same sections, and a second call of a client reads its cache.
4. Rollback: revert the code. The table and the version-2 maps can stay; the old code reads the fields it knows.
