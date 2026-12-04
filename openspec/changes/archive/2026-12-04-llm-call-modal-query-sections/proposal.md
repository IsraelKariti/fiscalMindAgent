## Why

The LLM call modal shows the query as one long text in one scrolling box. A planner query holds more than ten sections (`SUBMITTED QUESTIONNAIRE`, `REQUIRED DOCUMENTS`, the message thread, the files…), so the admin must scroll through all of it to find one section and cannot see which sections the query holds.

## What Changes

- The query in the call modal is shown section by section. Each section the query holds (a block between `--- NAME [code] ---` and `--- END NAME [code] ---`) gets its own box with the section name as a header.
- Each section box is collapsible. All sections start closed, so the admin first sees the list of section names in the order the model received them.
- Each section header shows the section name and its size (number of lines). Each section has its own copy button.
- One "open all / close all" button sits beside the query title. The copy button of the whole query stays.
- Text that sits outside any section (for example the closing line "Decide the next action now.") is shown in place, in a plain box, not collapsible.
- A query with no section borders (file calls, old rows, JSON) is shown as one box, exactly as today.
- The same view is used wherever the modal shows prompt text: the query of a one-turn call, the turn 1 query of a call of several turns, and the earlier messages of a multi-message request.
- Not changed: the system instruction pane, the tool results shown as the query of turn 2 and later, the "copy details" text, the stored call record.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: adds a requirement that the call detail modal shows the query section by section, each section collapsible.

## Impact

- `web/src/components/admin/AdminLlmCalls.tsx` — the query pane, the turn 1 query pane, the history panes.
- New pure helper `web/src/components/querySections.ts` (splits a query text into sections) with a test in `tests/`.
- `web/src/i18n.tsx` — a few new labels; `web/src/styles` — styles for the section boxes.
- No server change, no migration, no change to what the model receives.
