## Why

The planner's DOCUMENT FETCH section opens with a fixed block of rules (what `client_agreed`, `start_login` and `cancel` mean, the several-documents rule, the code-step channel rule, the channel continuity rule). This text is the same for every client and every call, but it sits in the per-call input, which the Anthropic prompt cache does not cover. In production call `0bd90ad4` the input cost 11,425 full-price tokens, and about 2,000 of them were this fixed block.

## What Changes

- The fixed fetch rules move from the DOCUMENT FETCH section of the input into the planner's system instructions, word for word.
- In the instructions the rules open with one sentence that says they apply only when a DOCUMENT FETCH section appears in the input.
- The DOCUMENT FETCH section of the input keeps only what differs per client and per call: one block per site (documents, status, code channel, state note, allowed actions) and the closing line about the `document_fetch` tool.
- The section still does not appear at all for a client with no fetch site.
- No change to the tool set, the answer checks, or what the agent says to clients.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: a new requirement that the fixed fetch rules are part of the fixed instructions and that the DOCUMENT FETCH section of the input carries only per-client state.

## Impact

- `src/agents/declarationOfCapital/prompt.md`: gains the fetch rules block.
- `src/agents/declarationOfCapital/prompt.ts`: `documentFetchPreamble()` is removed, `buildDocumentFetchSection` no longer emits it.
- `tests/runContextSection.test.ts` (or a new test beside it): checks for the new layout.
- `docs/agents.md`: the DOCUMENT FETCH description.
- Cost: about 2,000 fewer full-price input tokens per planner call for a client with a fetch site. Every planner call (also for clients with no fetch site) carries about 2,000 more cached tokens, billed at the cache-read price.
- The first planner call after deploy writes a new cache entry, because the system instructions change.
