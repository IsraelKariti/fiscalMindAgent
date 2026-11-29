## Context

See `proposal.md` for the motivation and the measured numbers. The facts that shape the design:

- A prompt cache matches from the first byte forward. One changed byte makes everything after it new. The order on the wire is tools → instructions → input → loop turns.
- Anthropic stores a copy only where a request carries a mark. A copy ends at the end of a content block. On a later request, each mark looks for a stored copy that ends at its own block or at one of the 20 blocks before it. So a growing text must be sent as several blocks with stable borders; one growing block never matches its shorter earlier self.
- Anthropic allows 4 marks per request, and a mark with a longer lifetime must come before one with a shorter lifetime. Writing costs 1.25x (5 minutes) or 2x (1 hour); reading costs 0.1x. Each token is billed once.
- Today (`src/gemini/anthropic.ts`) one mark sits on the system block, with the admin's lifetime (`sentCacheTtlOf` in `wireRequest.ts`). The input (`request.contents`, one string) and the loop turns (`request.transcript`) are sent with no mark.
- Today `buildPrompt` (`prompt.ts`) joins the sections in this order: RUN CONTEXT, REQUIRED DOCUMENTS, CLIENT IDENTITY, SUBMITTED QUESTIONNAIRE, INTAKE STATUS, COLLECTION DEADLINE, WHATSAPP CHANNEL, DOCUMENT FETCH, UNSENT DRAFTS, TEAM QUESTIONS, VERIFICATION RESULTS, MESSAGE THREAD. Every fence carries `makeFenceToken()`, 4 random bytes per call.
- `buildThreadTranscript` prints, under each message, its files with their content analysis, and the files that could not be stored. These lines change after delivery (analysis finishes, a match is set or dropped, a PDF is split into children, the self-evident marker appears).
- The thread is delivered messages only (`emails.listForClient`: status sent/received, ordered by `COALESCE(sent_at, created_at)`), so it only grows at its end.
- `sanitizeUntrusted` already replaces every run of three or more `-`, `=`, `~`, `` ` ``, `_` in client text, so client text cannot contain a line that starts with `---` at all. The fence token is a second layer on top of that.
- The call row stores one cache-write count, one cache-write price and one lifetime (`generate.ts` lines 168–170). `computeCost` already prices each lifetime separately, and the usage totals already split by lifetime.
- Gaps between consecutive planner runs of the same client in production (85 gaps, 26–29 Nov 2026): 45 under 5 minutes, 24 between 5 and 60 minutes, 16 over an hour.

## Goals / Non-Goals

**Goals:**

- Turn 2 and later of a planner run read everything the turn before sent.
- A planner run reads the client's old conversation that an earlier run stored.
- The newest client message stays the last thing the model reads.
- The cost shown on a call stays exact when one call writes with two lifetimes.

**Non-Goals:**

- No change to the instructions' content, the tools, the admin cache-lifetime setting, or the 1-hour / 5-minute choice for the instructions.
- No caching of the per-run sections between runs. They change on every run.
- No keep-alive requests and no pre-warming.
- No explicit marks for OpenAI or Gemini. Both cache by prefix on their own; the new order is enough.
- No change to stages other than the planner.

## Decisions

### 1. Three parts, cut at the agent's last delivered message

The input is built as three parts: old conversation, per-run sections, new client messages. The cut between old and new is the agent's last delivered outbound message.

Why this cut: it needs no stored state, it only moves forward, and "messages after the agent's last message" is exactly what the planner must answer. On a follow-up cycle of the same client turn (after verification) the cut does not move, so the old conversation is an exact repeat.

Alternatives considered:

- *Cut at "the previous planner run"*: needs a stored marker per client and gives the same result in almost every case.
- *Keep the whole thread first and nothing after the per-run part*: the newest client message would sit in the middle of the input. The model follows the end of the input best, so this is a quality risk.
- *Keep the whole thread last, as today*: nothing can be cached between runs.

### 2. The input stays one string; block cuts ride beside it; the old conversation is one block per message

`Prompt.contents` stays one string, the same text for every provider. `buildPrompt` also returns `inputBlocks`: the character offsets where a new block starts (`cuts`) and the index of the block that ends the old conversation (`cacheBoundary`, null when there is no old message). It travels on `LlmCallSpec` and on the request like `cacheTtl` and `transcript` do today, and is stripped before the Gemini call (`generate.ts`). Only the Anthropic adapter reads it: it cuts the string into text blocks at the offsets. Gemini, OpenAI, the call log and the call page see the input as one string, as before.

The blocks:

- block 0: the opening fence of the old conversation (first line of the input) plus message 1;
- one block per further old message; it starts with the blank line that separates it from the message before, so every block ends exactly where its message ends;
- one last block: the closing fence of the old conversation, all per-run sections, the new-messages section and the closing line.

The closing fence of the old conversation is in the block after the boundary. This matters: if it were inside the last old block, the next run (which adds messages before it) would not match.

Alternative considered: *send the input as a list of text parts to every provider*. It changes the logged request, the call page and the OpenAI and Gemini requests for no gain; cuts beside one string change only the Anthropic adapter.

One block per message gives stable block borders with no stored state. The mark of a later run finds the earlier copy if fewer than 20 messages were added in between. If more were added, that run misses once and stores a new copy.

Alternative considered: *one block for the whole old conversation*. It can never match its shorter earlier self, because a stored copy ends at a block border.

### 3. File lines leave the thread

A new section builder, `buildFilesSection`, prints what `buildThreadTranscript` prints under messages today (stored files with `formatFileAnalysis`, lost files), grouped by message number, into the per-run part. A message in either thread section shows text only. One rule for both thread sections keeps the rendering of a message identical when it moves from "new" to "old".

The instructions (`PROMPT_TEMPLATE`) name "attachments under a message" in several rules. Those sentences must point to the FILES section. This is the part of the change most likely to affect the planner's answers, so it is covered by the evals run (decision 8).

Alternative considered: *keep file lines under new messages only*. Then a message would render differently once it becomes old. That is still cache-safe, but it gives two formats for the same fact and two places for the instructions to describe.

### 4. Per-client fence token, derived, never stored

`plannerFenceToken(clientId, secret)` = first 8 hex characters of HMAC-SHA256 over `"planner-fence:" + clientId`. `buildPrompt` computes it from the client it is given, with `SECRET_ENC_KEY` (always set, `env.ts`), so no caller can pass a wrong token; the gate context (`buildDecisionContext`, and the evals harness) computes the same value for the outgoing-text check. `makeFenceToken()` stays for the other stages.

Security view. Today the token is new on every call, so a leaked token is useless a minute later. With a fixed token, a leak would last. Three things keep the risk low:

- client text cannot contain `---` (the sanitizer), so a forged fence line needs more than the token;
- a client can only learn the token from the agent's own messages, and decision 5 refuses any outgoing text that contains it;
- the dedicated injection screens run before the planner, unchanged.

Alternative considered: *random token for the per-run part, fixed token for the old conversation*. The instructions say "the code in the first line of the input"; two codes would make that rule harder for the model and buy little, because the untrusted text is mostly in the conversation, which needs the fixed code anyway.

### 5. A message that contains the token is refused

`validate_message` (the per-turn gate in `plan.ts` / `decisionSchema.ts`) gains one check: the text of a send call, a template variable, or a team question must not contain the client's token. A refusal answers the call with a refusal result like the other checks, so the model can try again inside the same run.

### 6. Where the marks go and which lifetime each uses

In `generateContentAnthropic`:

- mark A — system block — admin lifetime (unchanged);
- mark B — the part at `cacheBoundary` — admin lifetime; absent when the old conversation holds no message;
- mark C — the last block of the last message of the request — always 5 minutes; only when the request declares tools and a loop (`continuation` is present). On turn 1 that is the last input part; on later turns the last `tool_result` (or corrective note) block.

Three marks, under the limit of four. Lifetime order is admin, admin, 5 minutes, which is valid for both settings.

Why mark B uses the admin lifetime: 81% of follow-up runs come within an hour of the same client's last run, 53% within 5 minutes. With the setting at 1 hour, the larger write price is paid once per conversation and then only on the few new messages of each run.

Why mark C is always 5 minutes: the turns of one run are seconds apart, and nothing after mark B is reused by a later run. A 1-hour write there would cost 2x for no extra read. This is what forces decision 7.

`sentCacheTtlOf` stays the single source for the admin lifetime. `SentRequest.cacheControl` (the logged copy) becomes a list of the marks sent (position, lifetime), so the call log shows what went on the wire.

Turn-1 trade-off, stated plainly: mark C on turn 1 costs 25% extra on the per-run part and the new messages. It pays back only when the run has a second turn. 35 of the last 102 runs did. After decision 1 the marked part is about half of today's input, so the surcharge is about $0.013 per run and the saving about $0.045 per extra turn. The net is positive but small. Task 7.3 measures it on real runs.

### 7. The call row stores cache writes per lifetime

Migration `086_llm_calls_cache_write_by_ttl.sql` adds four columns to `llm_calls`: `cache_write_5m_tokens`, `cache_write_1h_tokens` (bigint, default 0) and `cache_write_5m_price_per_token`, `cache_write_1h_price_per_token` (numeric, null). It fills them for old rows from `cache_write_tokens`, `cache_write_price_per_token` and `cache_ttl`. The old columns stay: `cache_write_tokens` remains the total, `cache_ttl` remains the lifetime asked for on the instructions.

`logLlmCall` (`generate.ts`) writes the two counts from the usage it already has and the two prices from `cacheWriteRate`. The stored cost needs no change (`computeCost` is already per lifetime). The admin API, the call page tile, "copy details" and `npm run call` read the new columns. Per-turn rows come from the raw usage, which already carries the provider's split.

Alternative considered: *use one lifetime for every mark of a request*, so the row needs no change. With the setting at 1 hour this makes mark C cost 2x and turns its small gain into a loss.

### 8. Evals before and after

The planner cases in `evals/` build the same prompt through `buildPrompt`. The run order: record the current results, apply the prompt changes, run again on the same models, compare case by case. A case that flips is read and either fixed in the instructions' wording or accepted with a note.

### 9. Function map

Each junction stays one named function (`docs/pipeline.md`):

- `plannerFenceToken(clientId, secret)`, `fenceTokenFault(text, token, what)` — `promptSafety.ts`;
- `splitThreadAtLastOutbound(history)` — returns old and new messages;
- `renderThreadMessage(email, number)` — one message, text only;
- `buildOldConversationParts(token, oldMessages)` — one part per message;
- `buildNewMessagesSection(token, newMessages, oldCount)`;
- `buildFilesSection(token, history, files, lostFiles, selfEvidentFiles)`;
- `joinInputParts(parts)` — the input string and its block cuts;
- `buildPrompt` — assembles the parts and the boundary index;
- `cacheMarksOf(provider, request)`, `splitInputBlocks(contents, blocks)` — `wireRequest.ts`, the marks a request carries (the adapter and the log both read it);
- `withCacheMarks(messages, marks)` — `anthropic.ts`, puts the marks on the messages.

## Risks / Trade-offs

- [The new order or the FILES section changes the planner's answers] → evals before and after on the same models; the instructions name the sections; the live check in task 7.
- [A fixed token leaks and a client forges a section] → sanitizer already blocks `---`; outgoing text with the token is refused; injection screens unchanged. The token can be rotated for everyone by changing the HMAC label.
- [The old conversation is not byte-stable in a case we missed] → the effect is a cache miss, never a wrong prompt. A unit test builds two prompts of one growing thread and checks the prefix; task 7.2 checks cached tokens on real runs.
- [A cold run pays more than today] → with the setting at 1 hour, the first run of a conversation writes the old conversation at 2x instead of 1x. For the example (about 10,000 tokens) that is about $0.05 once, against about $0.045 saved on each later run within the hour.
- [More than 20 messages arrive between two runs] → one miss, then normal. No action.
- [OpenAI receives several text parts instead of one] → `toInput` already maps parts to `input_text` items; a unit test pins that the joined text is unchanged.
- [Old call rows] → backfilled by the migration; pages read the new columns for every row.

## Migration Plan

1. Deploy runs migration 086 (adds and fills columns; no lock beyond the fill of `llm_calls`).
2. The new prompt order ships in the same deploy. The first run of each client after the deploy is a cold run for the conversation part.
3. Rollback: revert the commit. The new columns are harmless to the old code; the old columns are still written.

## Open Questions

- Whether mark C on turn 1 stays. It is built as specified; task 7.3 compares cost per run before and after, and a follow-up change removes it from turn 1 if the measured net is negative.
