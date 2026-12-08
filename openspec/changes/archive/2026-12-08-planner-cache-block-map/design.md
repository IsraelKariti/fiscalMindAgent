## Context

See proposal.md for the motivation. What the code has today:

- `llm_calls.sent_bodies` holds the exact request body of every model turn of a planner call (`SENT_BODY_PURPOSES` in `src/llm/requestLog.ts`). For Anthropic the first body has `tools`, `system` (text blocks) and `messages[0].content` (one text block per input block, some with `cache_control`).
- `llm_calls.raw_usage` holds the provider's usage block per turn: `cache_read_input_tokens`, `cache_creation.ephemeral_1h_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`.
- The cache marks of a planner request (`cacheMarksOf` in `src/llm/wireRequest.ts`): the instructions, up to two input blocks (admin lifetime), the newest message (always 5 minutes).
- Anthropic reads a request in the order tools → instructions → messages. A cache read ends at a place where an earlier request had a mark. Those places are always the end of the instructions or the end of an input block.
- Background work runs in BullMQ queues in `src/worker.ts` (`src/queue/*`). The web app also runs planner calls (manual redraft), and it can add jobs to a queue.
- A call may be sent on an accountant's dedicated Anthropic key (`src/llm/anthropicKeys.ts`, `llm_calls.dedicated_key_hint`).

## Goals / Non-Goals

**Goals:**
- One stored result per call that says where the first turn's cache read ended.
- No effect on the planner run: no wait, no failure path.
- Few count requests: none for the common full read, about 7 otherwise.

**Non-Goals:**
- Turns after the first. They read the 5-minute mark of the turn before them, in the same run.
- A "work it out now" button or any manual command. Old calls are handled by the automatic one-time run (decision 8).
- Saying why a block missed (comparing with the previous call's body).
- Other stages and other providers.

## Decisions

### 1. Candidate borders and the search

The borders, in order: border 0 = end of the instructions (tools + instructions), border k = end of input block k (1..n). `count(k)` is the token count of the request cut at border k: same `model`, `tools`, `system`, and `messages[0].content` sliced to the first k blocks, sent to `messages.countTokens` with every `cache_control` removed.

`count` grows with k, so a binary search over 0..n finds the two neighbours around `cache_read_input_tokens` in about log2(n+1) requests (n is 70 to 150 in production → 7 or 8). The search keeps the nearer of the two neighbours. Hard limit: 12 requests.

Border 0 has no message, and `countTokens` needs one. The request for border 0 carries a one-character user message; the few tokens it adds are inside the estimate, and "nearest border" absorbs them.

Alternative considered: estimate tokens from text length, no requests. Rejected: Hebrew text and short message blocks make the estimate wrong by one or more blocks.

Alternative considered: compare with the previous call's body. Rejected: the cache is shared across clients for the tools and instructions, and a copy can come from any earlier call, not only the previous one of this client.

### 2. When no request is needed

The usage report and the marks of the body give a range of possible borders, in a pure function (`readEndRange`). The provider stores everything between the end of the read and a mark with that mark's lifetime, so:

- `cache_read_input_tokens` is 0 → nothing was read.
- Tokens stored for 1 hour → the read ended before the last 1-hour mark. None stored for 1 hour → the read reached that mark. The same rule holds for the 5-minute marks.
- A read never ends after the last mark of the request.

When the range holds one border, that border is the answer and no count is sent. In the planner's layout this is the full read (nothing stored for 1 hour, the last 1-hour mark sits right before the newest-message mark) and the repeat of an identical request (nothing stored at all). In every other case the search runs inside the range only, which also saves requests.

This covers 211 of the 255 production pairs checked on 2026-12-08. With the 5-minute admin lifetime the second case never applies (all marks share one lifetime), so those calls always search.

### 3. Where the work runs

A new queue `cache_block_map` (`src/queue/cacheBlockMapQueue.ts`, `cacheBlockMapWorker.ts`), started in `src/worker.ts`. One job per call, job id = the call id, data = `{ callId }`.

The job is added in `src/llm/generate.ts`, right after the call row is written, when the purpose is in `SENT_BODY_PURPOSES` and the provider is `anthropic`. The add is fire-and-forget: its error is logged and never thrown. This one place covers the worker's and the web app's planner calls.

Retries: BullMQ `attempts: 5` with exponential backoff starting at 60 seconds. The worker's `failed` handler, on the last attempt, writes the "could not be worked out" result. Worker concurrency 1, so the count endpoint's rate limit is not hit by parallel jobs. A job for a new call is added with priority 1; a job for an old call (decision 8) with priority 10, so new calls go first.

Alternative considered: run it inline after the call with `void`. Rejected: no retry, and a process restart loses it.

### 4. What is stored

Migration 095 adds `llm_calls.cache_block_map jsonb NULL`:

```
{ state: 'done', source: 'usage' | 'counted',
  readEnd: { kind: 'none' | 'instructions' | 'input', block?: number },   // block is 1-based
  readTokens: number, countedTokens: number | null, countRequests: number }
{ state: 'failed', error: string }
```

`NULL` on a row that should have a map (Anthropic planner call with a first-turn body and a first-turn usage block) always means "being worked out", whatever the row's age: every such row has a job, from the call itself or from the one-time run (decision 8), and every job ends by writing a `done` or a `failed` result. A row that should not have a map (other provider, no body, no usage) shows no section.

The per-part list is not stored. It is built on read by a pure function from the first sent body (blocks, marks, first lines) and `readEnd`. This keeps the column small and lets the display rules change without a backfill.

### 5. Part statuses

Built by one pure function `cacheMapParts(body, readEnd)` in a new `src/llm/cacheBlockMap.ts`:

- parts at or before `readEnd` → `read`;
- other parts up to the last `1h` mark → `stored_1h`;
- other parts up to the last `5m` mark → `stored_5m`;
- parts after the last mark → `not_stored`.

The tools and the instructions are two parts with one shared border (the instructions mark), so they always carry the same status. The label of an input block is its first non-empty line, cut to 120 characters.

### 6. The key

The worker resolves the key the same way the call did: `dedicated_key_hint` not null → the accountant's dedicated key (by the row's `user_id`); otherwise the platform key. A dedicated key that is gone, or whose last 4 characters no longer match the hint, ends the job at once with the "could not be worked out" result (no retry, no fall back to the platform key).

### 7. Page and API

`adminGetLlmCall` adds `cacheMap` to the call: `{ state, readEnd, firstMissed, readTokens, countedTokens, countRequests, source, parts[] }` or `null` when the call gets no section. `scripts/showCall.ts` prints the same object. The modal in `web/src/components/admin/AdminLlmCalls.tsx` renders the summary line, the three numbers and the list of parts, with colour plus text per status. Strings go in `web/src/i18n.tsx`. The section loads with the call (no extra request): the parts list is small next to the request payload the call already returns.

### 8. Old calls: an automatic one-time run

At worker start, after the queue worker is created, `enqueueMissingCacheBlockMaps()` selects the ids of every eligible row with no map (`purpose` in `SENT_BODY_PURPOSES`, `provider = 'anthropic'`, `cache_block_map IS NULL`, first element of `sent_bodies` present, first element of `raw_usage` present) and adds one job per id, in pages, newest first, with priority 10.

It is safe to run on every start: the job id is the call id, so a call that already waits in the queue is not added twice, and a call that finished is no longer selected because its column is not `NULL` (a failure also writes a result). After the first full pass the select returns no rows and the function does nothing. There is no flag, no script and no button.

The run uses the same job handler as new calls, so the usage-only shortcut, the key rule and the retries are the same. Pacing comes from concurrency 1 plus a BullMQ limiter on the worker (at most 30 jobs a minute). Production has a few hundred eligible rows; about four in five need no count request, so the run ends within minutes to an hour.

Alternative considered: a script run by hand after the deploy. Rejected: the user wants no manual step.

Alternative considered: work the old calls out inside the migration. Rejected: a migration must not call the provider.

## Risks / Trade-offs

- [The count is an estimate and two borders can be close when a block is very short] → The map stores counted against reported tokens, and the page shows both, so a doubtful result is visible.
- [The count endpoint's rate limit delays maps during a busy hour] → Retries with backoff; concurrency 1; the conversation never waits.
- [Anthropic adds hidden tokens for tools, so `count(0)` may differ from the cached size of tools + instructions by a fixed amount] → Nearest-border selection; the first live check (tasks) compares a known system-only read with `count(0)` and the difference is recorded.
- [The usage-only shortcut assumes a 0 one-hour write means the read reached the last 1-hour mark] → True by the provider's rules (everything between the read end and a mark is written with that mark's lifetime). A unit test fixes the rule; the live check confirms one call with a count.
- [Extra Redis jobs] → One small job per planner call, removed on completion.
- [An old call was sent on a dedicated key that is gone] → It ends as "could not be worked out" (decision 6); the page says so.
- [The one-time run competes with new calls for the count endpoint] → Lower priority for old calls, concurrency 1 and the limiter.

## Migration Plan

1. Deploy with migration 095 (a nullable column, no rewrite of the table).
2. The first worker start after the deploy adds the jobs for the old calls (decision 8). No manual step.
3. Check in production that old calls show their map (tasks, group 6).
4. Rollback: revert the code (no new jobs, the queue is no longer read); the column can stay.

## Open Questions

- The exact size of the hidden-token difference at border 0. It does not change the approach; the live check in tasks records it.
