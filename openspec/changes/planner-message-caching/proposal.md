## Why

The planner pays the full input price for the client's data on every model turn and on every run, because only the instructions and tools are cached today. In production call `a5797811` (3 turns, `claude-opus-5`) the instructions and tools (45,103 tokens) were read from the cache on every turn, but the client's data (about 20,500 tokens) was paid at full price 3 times: $0.33 of the call's $0.456. The planner is about 95% of all model spend, so this is the largest cost left to cut.

Two things block caching of the client's data:

- Inside one run, the request has no cache mark after the instructions, so turn 2 pays again for the same bytes turn 1 sent.
- Between two runs for the same client, the input starts with the parts that change every run (a random section code, the clock, the document list) and ends with the conversation, which only grows. A cache matches from the first byte forward, so nothing can be reused.

## What Changes

- **The planner's input is ordered by how often each part changes.** First the old conversation (every delivered message up to and including the agent's last delivered message), then the per-run sections (clock, documents, files, identity, questionnaire, intake, deadline, WhatsApp, document fetch, unsent drafts, team questions, verification results), and last the new client messages that still wait for an answer. The newest client message stays at the end of the input.
- **The old conversation is byte-stable.** A message in it shows only what never changes after delivery: number, time, channel, sender, message id and text. Everything about files (analysis, match, split, lost files) moves to a new FILES section in the per-run part, which names the message each file came with.
- **The section code is fixed per client** instead of random per request. It is derived from the client id with a server secret, so it differs between clients and cannot be guessed. A planner message that contains the code is refused before it is sent.
- **Anthropic planner requests carry up to three cache marks**: the existing one on the instructions, a new one at the end of the old conversation, and a new one that moves to the end of the newest message on every turn of the run. The first two use the admin's cache lifetime; the moving one always uses 5 minutes.
- **A call row records cache-write tokens and their price per lifetime**, because one call can now write with both lifetimes. The call page's cache-write tile shows one line per lifetime.
- Requests of other stages and other providers are sent as before. OpenAI and Gemini cache by prefix on their own, so the new order helps them without any mark.

Expected effect, measured on production data (last 102 planner runs, 26–29 Nov 2026):

- Example call: $0.456 → about $0.29 from the moving mark alone.
- A run with one model turn pays a small write surcharge (25% on the part after the old conversation). 67 of 102 runs had one turn, so the moving mark alone saves only about 2% overall.
- The conversation was 49% of the example input. 81% of runs came less than an hour after the same client's previous run, so most runs would read the old conversation at a tenth of the price.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the input no longer opens with the per-request facts; it opens with the old conversation. New requirements for the order of the input, the byte-stable old conversation, the FILES section, the per-client section code, and the cache marks inside the input.
- `llm-call-cache-usage`: Anthropic requests of a tool-loop stage also mark the input; a call records cache-write tokens and prices per lifetime; the call page shows them per lifetime.
- `planner-thread-context`: the message thread is shown in two sections (old conversation, new client messages) instead of one.

## Impact

- `src/agents/declarationOfCapital/prompt.ts` — `buildPrompt`, `buildThreadTranscript`, new FILES section, input returned as ordered parts.
- `src/agents/shared/promptSafety.ts` — per-client section code.
- `src/agents/declarationOfCapital/plan.ts`, `decide.ts` — pass the parts and the code; refuse a message that contains the code (in `validate_message`).
- `src/gemini/anthropic.ts`, `wireRequest.ts`, `llmCall.ts`, `generate.ts`, `requestLog.ts`, `openai.ts`, `toolTransport.ts` — cache marks, parts with a cache boundary, per-lifetime write recording.
- Migration `086` — per-lifetime cache-write columns on `llm_calls`, backfilled from the existing columns.
- `src/api/llmAdmin.ts`, `web/src/components/admin/AdminLlmCalls.tsx`, `callLink.ts`, `scripts` for `npm run call` — per-lifetime cache-write figures.
- Planner instructions (`PROMPT_TEMPLATE`, the untrusted-data rule) — wording that names the sections and their order.
- `evals/` — the planner cases build the same prompt, so they must be re-run and compared before and after.
- `docs/agents.md`, `docs/pipeline.md` — the new input order and the new function names.
- No change to what the client sees, to the planner's tools, or to the admin cache-lifetime setting.
