## Why

Everything in the planner's input after the earlier messages is sent as one block of text, and RUN CONTEXT (the clock) is its first section. The clock differs on every run, so the whole block is written to the prompt cache again on every run, although most of it did not change.

In production call `a8546537` (claude-opus-5) that block was 9,946 characters and cost 6,213 cache-write tokens. REQUIRED DOCUMENTS alone was 5,298 of those characters. A count over 1,134 production planner calls showed how often each section really changes between two calls of one client: CLIENT IDENTITY 5 times, REQUIRED DOCUMENTS 202, WHATSAPP CHANNEL 536, RUN CONTEXT 718.

## What Changes

- The per-run part of the planner's input is split in two: the **stable sections** first, then the **volatile sections**.
  - Stable sections, in this order: CLIENT IDENTITY, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS.
  - Volatile sections, in this order: UNSENT DRAFTS, VERIFICATION RESULTS, COLLECTION DEADLINE, WHATSAPP CHANNEL, RUN CONTEXT.
  - MESSAGE THREAD - NEW MESSAGES stays last.
- RUN CONTEXT is no longer the first section of the per-run part. It is the last section before the new client messages.
- The stable sections are their own input block. The volatile sections and the new messages are the block after it.
- An Anthropic planner request carries a fourth cache mark, at the end of the stable sections, with the admin's cache lifetime. A run where no stable section changed reads them from the cache instead of writing them again.
- No section changes its text. No section is added or removed. The system instructions and the tool definitions do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the order of the planner's input (the per-run part becomes two parts), the position of the per-request facts section, and a new requirement that the stable sections are read from the cache between two runs of one client.
- `llm-call-cache-usage`: a tool-loop request may declare two cache boundaries in its input instead of one, so a planner request carries up to four marks.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: `buildPrompt` (section order, block cuts, the second boundary) and the comments that say RUN CONTEXT is first.
- `src/gemini/wireRequest.ts` (`InputBlocks`, `cacheMarksOf`) and `src/gemini/anthropic.ts` (`withCacheMarks`): more than one input mark.
- Tests: `tests/plannerMessageCaching.test.ts`, `tests/sentBodies.test.ts`, `tests/runContextSection.test.ts`.
- Evals: no paid evals are run for this change (user decision). The new order is covered by unit tests, and the first production planner calls after the deploy are read by hand.
- Docs: `docs/agents.md` (the input order and the marks), `docs/pipeline.md` (the row of `cacheMarksOf`).
- Cost: the stable sections are written with the admin's lifetime (1 hour costs 2 times the input price) instead of 5 minutes (1.25 times). See design.md for the break-even.
- No database change. No UI change. OpenAI and Gemini requests keep the same text in the new order and carry no mark.
- The pending change `planner-section-change-dashboard` is not needed for this one and is not changed by it.
