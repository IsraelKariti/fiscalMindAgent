## Why

The upcoming-dates calendar (42 lines, the list `send_at` dates are copied from) is sent in the RUN CONTEXT section of the input, so every planner call pays the full input price for it. The calendar is the same for every client and every call of one day. It only changes at local midnight. Provider caches live one hour at most, so the first call of each morning writes the cache again anyway. A text that changes once a day therefore costs nothing extra in the system instructions, and every later call of the day reads it at the cached price.

## What Changes

- The calendar and its rule ("copy the date from this list, never compute a date") move from the RUN CONTEXT section of the input to the end of the planner's system instructions.
- The system instructions are no longer identical on two different days. They stay identical for every client and every call on the same local day (accountant timezone) of the same tax year.
- RUN CONTEXT keeps the other per-request facts: accountant, client, engagement start, the clock in UTC and local time, time since the last message.
- The instructions' references to "the calendar in RUN CONTEXT" point to the calendar at the end of the instructions instead.
- No change to what the planner decides or writes. The same calendar lines and the same rule reach the model.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the "identical across calls" requirement now allows the calendar in the instructions and scopes "identical" to one local day; the "per-request facts open the input" requirement no longer lists the calendar.

## Impact

- `src/agents/declarationOfCapital/prompt.ts` — `buildSystemPrompt`, `buildRunContextSection`, `buildPrompt`.
- `src/agents/declarationOfCapital/prompt.md` — the references to the calendar's place.
- `src/gemini/llmStages.ts` — the planner's description on the `#/llm-stages` page.
- `tests/runContextSection.test.ts` — the calendar assertions move to the system instructions.
- `docs/agents.md` if it describes where the calendar lives.
- Cost: each planner call after the first one of a day reads about 42 calendar lines at the cached price instead of the full price. One extra cache write happens when calls run on both sides of midnight.
- No database change, no API change, no UI change beyond the stage description.
