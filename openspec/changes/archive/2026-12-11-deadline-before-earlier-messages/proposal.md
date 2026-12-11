## Why

`COLLECTION DEADLINE` is the last stable block of the planner's input, so it stands after the earlier messages and after the document list. Its text changes once per UTC day (the number of days left), at night, when almost no conversation is running and almost nothing is in the cache. The calendar of the system instructions also changes once a night and already ends every cached start of the request. So the place of the deadline protects nothing in practice, and the block can stand earlier, next to the other content that almost never changes.

## What Changes

- `COLLECTION DEADLINE` moves: it is sent directly after `DOCUMENT TYPE REQUIREMENTS` and directly before `MESSAGE THREAD - EARLIER MESSAGES`. **Changed**: today it is the last stable block, directly before `UNSENT DRAFTS`.
- The text of the block does not change. It is still present only for a client with a due date, and it is still a block of its own.
- The cache mark of the stable blocks moves to the end of the last stable block that is left (`WEBSITE DOWNLOADS` when present). The number of cache marks does not change.
- The agent type screen shows the block at its new place, with the line "changes once a day", and shows cache mark 3 after the last stable block.

Cost: on a new UTC day (02:00 or 03:00 in Israel) the first run of a client with a due date writes the earlier messages to the cache again. Before this change that run wrote only the stable blocks again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`:
  - "The planner's input is ordered by how often each part changes" — the deadline is a part of its own between the document type requirements and the old conversation; it is no longer a stable section.
  - "The old conversation is byte-identical between runs" — the deadline now stands before the old conversation, so a new UTC day changes the start of the input once.
  - "Each section of the planner's input is its own block" — the block count of the example.
- `admin-agent-type-page`:
  - "The screen marks where the cache marks sit" — mark 3 is after `WEBSITE DOWNLOADS`; the deadline block is before the earlier messages.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: `PLANNER_INPUT_LAYOUT` (the entry moves, new group `daily`), `buildPrompt` (the block is built with the fixed parts).
- `web/src/api.ts`, `web/src/i18n.tsx`: the new group and its label.
- Tests: `tests/plannerInputLayout.test.ts` and its stored requests in `tests/fixtures/plannerInput/`, `tests/plannerMessageCaching.test.ts`, `tests/agentTypeDescription.test.ts`.
- Docs: `docs/agents.md`.
- Both agent types. No migration. No change in the system instructions.
