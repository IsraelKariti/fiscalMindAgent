## Context

See proposal.md for the motivation. What the code already gives us:

- `llm_calls.sent_bodies` (migration 090) keeps, for the `planner` stage only (`SENT_BODY_PURPOSES` in `src/llm/requestLog.ts`), the request body of every model turn exactly as the adapter handed it to the provider. For Anthropic it is the Messages API body: `model`, `max_tokens`, `system`, `messages`, `tools`, `tool_choice`. A planner body holds text only, no file bytes. Checked on production call `f956f701-…`: one turn, 150 KB, complete.
- `GET /api/admin/llm-calls/:id` already serves the original call (model, response, `turnUsage`, prices, cost, `names`), and `GET /api/admin/llm-calls/:id/payload` serves the stored bodies.
- `src/llm/anthropic.ts` has the two halves the rerun needs, but only inside `generateContentAnthropic`: the send (`getClient(apiKey).messages.create(body, { timeout })`) and the answer translation (`anthropicAnswerOf`, private).
- The call detail modal (`web/src/components/admin/AdminLlmCalls.tsx`) already renders a tool-call answer (`answerItemsOf`, `renderItem`, `CallPane`) and token tiles with prices (`TokenTiles`, `turnCost`). None of them is exported.
- Admin screens are hash-routed (`web/src/components/admin/routePaths.ts`) with one tab button each in `AdminDashboard.tsx`.
- The normal call path (`runLlmCall` → `generateWithRetryDetailed`) retries, falls back to a backup model, picks the accountant's dedicated key and writes an `llm_calls` row. The rerun wants none of these.

## Goals / Non-Goals

**Goals:**
- The rerun request differs from the stored one in the model name only, and this is provable by a unit test.
- The rerun cannot touch a client: it has no code path to the tool loop, the gates or the planner queue.
- Both answers are rendered by the same component, so they read the same.

**Non-Goals:**
- Calls of other providers (OpenAI, Gemini) and a rerun on a model of another provider. The stored body is in the provider's own format; a cross-provider rerun needs the request rebuilt and is a different feature.
- Other stages than the planner (their bodies are not stored, and some hold file bytes).
- Deleting or editing a saved run, a note or a verdict on a run, an address of one single run.
- Saving the request of a rerun: it is the call's stored body with the model replaced, so it can always be rebuilt.
- Running the whole tool loop with the new model (would execute tools). Later turns are replayed on the original's history.
- An automatic verdict (which answer is better). The admin reads and judges.
- Adding models to the model list. A model missing from `LLM_MODEL_OPTIONS` is added the usual way, in its own commit.

## Decisions

**D1. The rerun body is the stored body with `model` replaced, nothing else.**
A pure function `rerunBodyOf(storedBody, model)` in a new `src/llm/callRerun.ts` returns `{ ...storedBody, model }`. Cache marks, `max_tokens` and tools stay.
Alternative considered: strip the cache marks, because a first run on a new model pays the cache-write price (up to 2× input on the marked part with the 1-hour lifetime) and reads nothing. Rejected: "only the model changes" is the rule the admin asked for and can trust, a second run on the same model within the lifetime reads the cache at 10%, and the cost shown is the real one.
Alternative considered: rebuild the request from `llm_calls.request` and send it through `runLlmCall`. Rejected: the rebuilt request loses the block cuts and the later turns, and that path retries, falls back and writes a call row.

**D2. One send path in the Anthropic adapter.**
`src/llm/anthropic.ts` exports `sendAnthropicBody(body, { apiKey?, timeoutMs })`: it calls `messages.create` and returns `anthropicAnswerOf(response, undefined, ttl)`. `generateContentAnthropic` calls the same function, so the rerun and production share the send and the answer translation. The rerun passes no `apiKey` (the generic `ANTHROPIC_API_KEY`), one attempt, `timeoutMs = 180_000`.
Why 180 s: a stronger model with adaptive thinking can take longer than the 60 s attempt limit of normal calls, and the Azure front end cuts a request at 230 s; the server must answer with the provider's error before that.
Why the generic key: the rerun is the admin's experiment. An accountant's dedicated key (the original call used one) must not be billed for it.

**D3. The new answer is returned in the stored-response format.**
`rerunResponseOf(answer, turn)` in `callRerun.ts` builds the same JSON string `llm_calls.response` holds for a tool-call answer: the turn's text as `{ turn, text }` first, then each call as `{ name, args, id, turn }`. Not `responseForLog`: for a single adapter answer it drops text written beside tool calls (the tool loop adds texts later). The web then parses both sides with the one existing `answerItemsOf`.

**D4. Which calls can be rerun is one pure rule.**
`rerunEligibility({ purpose, provider, sentBodies })` in `callRerun.ts` returns `{ ok: true, turns }` or `{ ok: false, reason: 'not_planner' | 'no_stored_request' | 'provider_not_supported' }`, checked in that order. Both routes use it. The models offered are `availableModelOptions()` filtered by `providerForModel(m) === 'anthropic'` (`rerunModelsFor(provider)`).

**D5. Four routes in `src/api/llmAdmin.ts`, all `requireAdmin`.**
- `GET /api/admin/llm-calls/:id/rerun-options` → `{ rerunnable: true, turns, models }` or `{ rerunnable: false, reason }`; 404 for an unknown call. Light: it never returns a body.
- `POST /api/admin/llm-calls/:id/rerun` with `{ model, turn }` (zod; `turn` is 1-based) → 200 `{ run }`, the saved run (D6): `{ id, createdAt, model, fromModel, turn, response, durationMs, inputTokens, outputTokens, thinkingTokens, cachedTokens, cacheWriteTokens, cacheWrite5mTokens, cacheWrite1hTokens, the six price-per-token fields, cost }` — the same field names as a call row, so `TokenTiles` takes it as is. 404 unknown call; 409 `{ reason }` when not eligible; 400 for a model outside `models` or a turn the call does not store; 502 `{ error }` with the provider's message (cut at 500 characters) when the send fails.
- `GET /api/admin/llm-calls/:id/reruns` → `{ runs }`, every saved run of the call in the same shape, newest first. Runs are a few KB each and a call has few, so there is no paging.
- `GET /api/admin/llm-call-reruns?before=<ISO time>` → `{ calls, nextBefore }`: one entry per call that has a saved run — `{ callId, callCreatedAt, clientName, fromModel, models (distinct, newest first), lastRunAt }` — ordered by `lastRunAt` descending, 50 per page; `nextBefore` is the `lastRunAt` of the last entry, or null on the last page. No answers in this list.
Token counts come from the answer's `usageMetadata` (already in the call-log convention), prices from `getPricingForModel(model)`, cost from `computeCost`; no pricing entry → prices and cost `null`.
The rerun handler imports nothing from the tool loop, the agents or the queue. It reads one row (`llmCalls.getSentBodies`, extended to return `model`), sends, saves the run, and answers.

**D6. A table of reruns, no call row, one audit event.**
A new migration (`110_llm_call_reruns.sql` today; take the next free number at apply time) creates `llm_call_reruns`: `id uuid` primary key, `call_id uuid NOT NULL REFERENCES llm_calls(id) ON DELETE CASCADE`, `turn int`, `from_model text`, `model text`, `response text`, `duration_ms int`, the token columns and the price-per-token columns under the same names as `llm_calls` (`input_tokens`, `output_tokens`, `thinking_tokens`, `cached_tokens`, `cache_write_5m_tokens`, `cache_write_1h_tokens`, the six `*_price_per_token`), `cost numeric`, `created_by uuid REFERENCES users(id) ON DELETE SET NULL`, `created_at timestamptz DEFAULT now()`. Indexes: `(call_id, created_at DESC)` for a call's runs, `(created_at DESC)` for the list. Queries live in a new `src/db/queries/llmCallReruns.ts` (`insert`, `listForCall`, `listCalls`).
Why its own table and not `llm_calls`: every usage screen, the client cost tab, cost per version and the spend cap (`src/llm/budget.ts`) sum `llm_calls` by client and accountant, and an experiment must not move them. A flag column on `llm_calls` would need a filter in each of those queries, and one missed filter moves a client's cost.
Prices and cost are stored at run time, like a call row, so an old run keeps its cost when the price list changes.
Only a success is saved. A failed send has no answer to read again; the audit event records it.
The request is not saved (see Non-Goals): `call_id` + `turn` + `model` rebuild it.
The audit event stays: `recordAudit({ actorType: 'admin', action: 'admin.llm_call_rerun', actorUserId: req.realUserId, targetType: 'llm_call', targetId: callId, detail: { turn, fromModel, model, ok, rerunId?, inputTokens, outputTokens, cost, error? } })`. No `clientId` on the event, so it stays out of the client's trace. Recorded for a success and for a provider failure (both reached the provider); not for a refused request.
Alternative considered: no table, the result in page state only. Rejected: the owner will use the screen often and a paid answer must not be lost on a refresh.

**D7. The screen.**
`web/src/components/admin/AdminCompare.tsx`, route `{ screen: 'compare'; callId?: string }` ↔ `#/compare`, `#/compare/<callId>`, tab after `llmCalls`, shown with the wide layout (`admin-main-wide`) because two answers sit side by side.
- Link field + load button; the id is the last UUID of the text — `callIdOfText(text)` added to `web/src/components/callLink.ts` (pure, tested), the same rule as `scripts/showCall.ts`.
- On load: `api.adminGetLlmCall(id)` (left side), `api.adminGetRerunOptions(id)` and `api.adminListCallReruns(id)` (right side), in parallel.
- Saved runs: the runs of the chosen turn as a row of buttons (model display name and date-time), newest first and shown; a click swaps the shown run; a new run is put first and shown. The first turn shown is the turn of the newest saved run, else turn 1 — `initialTurnOf(runs)`, a pure function next to `callIdOfText`.
- With no call in the address: `api.adminListRerunCalls(before?)` fills a list of cards under the link field (one card per call, a link to `#/compare/<callId>`), with "load more" while `nextBefore` is not null. No saved run → no list at all.
- Two halves in a grid whose direction is fixed left-to-right, so the original is on the physical left and the rerun on the physical right in the RTL app; text inside each half keeps its own direction.
- The answer view is shared: the modal's `renderItem` becomes an exported component `AnswerItemView` in a new `web/src/components/admin/CallAnswer.tsx`, together with `CallPane`, `answerItemsOf`, `TokenTiles` and `turnCost` (moved, not rewritten; `AdminLlmCalls.tsx` imports them). The turn's items are picked with the existing `callTurnsOf`.
- Left tokens: the turn's entry of `call.turnUsage` when the call has several turns, the call's own counts otherwise.
- State is plain component state: the call's runs, the shown run id, `error`, `running`. Nothing in browser storage; the server is the store.
- Hebrew strings only in `web/src/i18n.tsx`; no browser dialog.

## Risks / Trade-offs

- [A rerun is slower than 180 s] → the route answers 502 with a timeout text and the admin can run again; the paid tokens of a cut call are lost. Accepted for a manual tool.
- [A first run on a new model pays the cache-write price] → the cost is shown; see D1.
- [One answer is one sample; the model can answer differently each run] → the picker allows the original's own model, so the admin can see the normal spread before judging another model.
- [A later turn is replayed on the original model's history, not on what the new model would have done] → the turn picker names the turn; the spec states the rule.
- [The model the admin wants is not in the model list] → out of scope here; adding a model is one line in `LLM_MODEL_OPTIONS` plus its label, when the price list knows it.
- [Client data is sent to the provider again] → same provider, same data as the original call; admin only.
- [The moved modal components change the call modal by accident] → move without edits, keep the class names, and check the call modal by eye after the move.

- [The reruns table grows with heavy use] → a row is a few KB (an answer, not a request); thousands of runs are a few MB. No clean-up job.
- [Heavy use spends money that no usage screen shows] → each run shows its cost and the audit trail lists every run; a spend total for reruns can be added later from the table.
- [Another change takes migration number 110 first] → take the next free number at apply time.

## Migration Plan

One additive migration (the new table). Run `npm run db:migrate` locally; production runs it in its deploy flow. No setting. Rollback is a revert of the code; the table can stay or be dropped, nothing else reads it.
