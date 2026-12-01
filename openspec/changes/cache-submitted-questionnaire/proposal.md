## Why

The questionnaire a client submitted before the conversation does not change during the conversation, but the planner's input places it after the earlier conversation, in the part that is rebuilt on every run. A provider prompt cache only serves the start of a request, so the questionnaire is paid at the full input price on every planner run of every client that has one.

## What Changes

- The SUBMITTED QUESTIONNAIRE section moves to the very start of the planner's input, before the earlier conversation. It becomes part of the start of the input that repeats byte for byte on every run of one client.
- The section stays in the input, fenced with the client's token. It does not move to the system instructions: it is text the client typed, and the instructions must stay identical for every client.
- A client with no stored questionnaire gets the same input as today: the earlier conversation opens the input.
- The cache mark of an Anthropic request stays at the end of the earlier conversation, so it now covers the questionnaire too.
- The instructions describe the new place of the section (it is no longer "after the list", and the earlier conversation no longer always "opens the input").
- No change to the content of the section, to its sanitizing, or to any planner rule about how to use it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the order of the input gets a first part (the submitted questionnaire, when one is stored); the byte-identical start of the input is the questionnaire plus the old conversation; the Anthropic cache hit of a second run covers the questionnaire too.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: `buildPrompt` (order of the parts, block cuts, index of the cache boundary).
- `src/agents/declarationOfCapital/prompt.md`: the sentence that says where the questionnaire and the earlier conversation sit.
- `src/gemini/llmStages.ts`: the description of the planner's input order shown on the stages page.
- `tests/plannerMessageCaching.test.ts`, `tests/formAnswersSection.test.ts`: order, block count and boundary index for a client with a questionnaire.
- `docs/agents.md`, `docs/pipeline.md`: where the section sits.
- Planner evals: the order of the input changes for every case that has a questionnaire, so the planner cases are run before and after.
- One-time cost: the first run of each existing client after the deploy misses the cache of its earlier conversation, because the start of the input changed.
