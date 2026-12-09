## Why

The COLLECTION DEADLINE section of the planner's input sits in the volatile sections, after the last cache mark, so it is written again on every run. Its text changes only once a day (the days-left number) or when someone edits the due date, so it can sit with the stable sections and be read from the cache.

## What Changes

- The COLLECTION DEADLINE section moves from the volatile sections to the end of the stable sections, directly after WEBSITE DOWNLOADS.
- New order of the stable sections: client identity, intake status, team questions, required documents, document fetch, collection deadline.
- New order of the volatile sections: unsent drafts, verification results, WhatsApp channel, per-request facts.
- The rule "no stable section shows a fact that depends on the time of the run" gets one named exception: the days-left number of the collection deadline, which changes once per UTC day.
- The text of the section and its presence rule (absent when the client has no due date) do not change.
- The cache mark of the stable sections now sits on the collection deadline block when the client has a due date.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the order of the stable and the volatile sections, the rule about time-dependent facts in stable sections, and the block counts of the "one block per section" example.

`planner-cache-block-map` is not modified: its example lists COLLECTION DEADLINE after REQUIRED DOCUMENTS and before RUN CONTEXT, which stays true.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: `buildPrompt` (the two section lists and their comments). The annual-report agent uses the same function, so it gets the same order.
- `docs/agents.md`: the list of stable and volatile sections.
- Tests: `tests/plannerMessageCaching.test.ts` (new cases for the position of the section).
- Cost: the first run after 00:00 UTC writes the collection deadline block to the cache again (about 30 tokens). Every other run reads it from the cache.
- No database change, no API change, no change to the system instructions.
