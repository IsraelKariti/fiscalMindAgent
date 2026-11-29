## 1. Baseline

- [x] 1.1 Run the planner evals on the current code with the production planner model `claude-opus-5` (`--models`; the backup model was not run), keep the result file as the "before" run, and verify the report opens and lists every planner case
- [x] 1.2 Record from production the cost and token tiles of five recent multi-turn planner calls and five single-turn ones (call ids in the change notes) and verify the list is saved in `openspec/changes/planner-message-caching/baseline.md`

## 2. Call row: cache writes per lifetime

- [x] 2.1 Add migration `086_llm_calls_cache_write_by_ttl.sql` (four columns, backfill from `cache_write_tokens` / `cache_write_price_per_token` / `cache_ttl`) and verify with `npm run db:migrate` that an old 1-hour row reads as all 1-hour and an old 5-minute row as all 5-minute
- [x] 2.2 Write the two counts and two prices in `logLlmCall` (`src/gemini/generate.ts`) and the queries in `src/db/queries/llmCalls.ts`; verify with a unit test that a usage of 45,000 (1h) + 11,000 (5m) stores both counts, both prices and the total 56,000
- [x] 2.3 Return the per-lifetime figures from the admin call API (`src/api/llmAdmin.ts`), "copy details" (`web/src/components/callLink.ts`) and `npm run call`; verify with `npm run call` on a local call that both lines print
- [ ] 2.4 Show one line per lifetime on the cache-write tile of the call page and of each turn row (`AdminLlmCalls.tsx`, `tokens.ts`, `i18n.tsx`); verify in the browser on a local call that the five tile costs add up to the total cost

## 3. Per-client section code

- [x] 3.1 Add `plannerFenceToken(clientId)` to `src/agents/shared/promptSafety.ts` (HMAC-SHA256 with `SECRET_ENC_KEY`, 8 hex characters); verify with a unit test that one client always gets the same code and two clients get different codes
- [x] 3.2 Make `buildPrompt` use the client's token (computed from the client it is given) and give the same token to the gate context in `plan.ts` and `evals/stages.ts`; verify `npm run typecheck` passes and no planner path still calls `makeFenceToken`
- [x] 3.3 Add the "outgoing text must not contain the token" check to the turn gate (`validate_message`: message text, template variables, team question); verify with a unit test that a send call holding the token is refused with a reason and a normal one passes

## 4. New input order

- [x] 4.1 Add `splitThreadAtLastOutbound(history)`; verify with unit tests for: thread ending with the agent's message, thread ending with client messages, inbound-only thread, empty thread
- [x] 4.2 Add `buildFilesSection` (stored files with `formatFileAnalysis`, lost files, grouped by message number; absent with no files) and remove the file lines from the message rendering; verify with a unit test that a message with two files and one lost file renders text only, and the section lists all three under that message number
- [x] 4.3 Add `buildOldConversationParts` and `buildNewMessagesSection` (continuous numbering, one part per old message, closing fence outside the last old part, "decide now" line last); verify with a unit test that joining the parts gives well-formed fences and that the first line carries the token
- [x] 4.4 Return the block cuts and the boundary index beside `Prompt.contents` (`inputBlocks`) and assemble the parts in `buildPrompt` in the order old conversation → per-run sections (RUN CONTEXT first, FILES after REQUIRED DOCUMENTS) → new messages; verify with a unit test of the section order for a client with messages, files, drafts and a team question
- [x] 4.5 Add the byte-stability test: build the prompt for a thread of 8 messages, then for the same thread with a later clock, a newly analysed file, and messages 9–10 added; verify the parts up to message 8 are byte-identical and start at the first byte
- [x] 4.6 Update the instructions (`PROMPT_TEMPLATE`, the untrusted-data rule in `promptSafety.ts`) so every reference to the thread, to attachments and to the per-request section names the new sections; verify by grepping the template for the old phrases and by the prompt fixture tests

## 5. Request shape and cache marks

- [x] 5.1 Carry `inputBlocks` from `decide.ts` through `LlmCallSpec` / `runLlmCall` to the provider request, and strip it before the Gemini call; verify with a unit test that the OpenAI request holds the same text in one piece and no extra field, and by typecheck that the Gemini request type no longer carries the field
- [x] 5.2 Add `cacheMarksOf(provider, request)` to `wireRequest.ts` and store its result in the logged `sent` copy; verify with unit tests for: single-answer stage (instructions only), planner turn 1 with an old conversation (three marks), planner with no old messages (two marks), lifetime order under both admin settings, non-Anthropic provider (none)
- [x] 5.3 Apply the marks in `generateContentAnthropic`: mark B on the boundary part, mark C on the last block of the last message including replayed tool results; verify with a unit test on the built request for turn 1 and for turn 3 that exactly the expected blocks carry `cache_control` and no more than four marks exist
- [x] 5.4 Verify `npm run typecheck` and `npm test` pass

## 6. Quality check

- [x] 6.1 Re-run the planner evals on the same models as 1.1 and compare case by case; verify every flipped case is either fixed by a wording change in the instructions or listed with its reason in `baseline.md`
- [ ] 6.2 Open `#/llm-stages` locally and verify the planner stage shows the new section order and the FILES section

## 7. Live check and docs

- [ ] 7.1 On the local stack with an Anthropic key, run a client through two turns (message, agent reply, second message within 5 minutes) and verify on the call page that turn 2 of a multi-turn run shows cached tokens covering turn 1's input, and that the second run's first turn shows cached tokens covering the tools, the instructions and the old conversation
- [ ] 7.2 After the production deploy, open five planner calls of clients with earlier runs and verify the same two facts from their raw usage blocks
- [ ] 7.3 After 100 production planner runs, compare cost per run and per turn count with the baseline of 1.2 and write the result (including the single-turn surcharge) into `baseline.md`
- [x] 7.4 Update `docs/agents.md` and `docs/pipeline.md` (input order, the new functions, the marks, the per-lifetime columns) and verify each new function of design decision 9 is listed in `docs/pipeline.md`
