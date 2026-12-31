## Why

The trace toolbar of the conversation tab holds five checkboxes ("קריאות LLM", "קריאות מתכנן", "שלבי קוד", "מקובץ", "עלויות"). Three of them answer one question (how much of the agent's work to show), and their combinations overlap: with "קריאות LLM" on, "קריאות מתכנן" changes nothing. The "מקובץ" checkbox is not needed: the admin always reads the steps in their blocks.

## What Changes

- The three checkboxes "קריאות LLM", "קריאות מתכנן" and "שלבי קוד" become one dropdown with four options, each one adding to the one before it:
  - "ללא" (none): the messages only.
  - "קריאות מתכנן" (Planner): the planner call rows only.
  - "כל קריאות ה-LLM" (all LLM calls): every LLM call row.
  - "שלבי קוד" (code stages): every LLM call row and every code step row.
- The dropdown offers an option only to a viewer who may see its rows: "קריאות מתכנן" and "כל קריאות ה-LLM" need `see.llm_calls`, "שלבי קוד" needs `see.code_steps`. A viewer with `see.code_steps` and without `see.llm_calls` gets the code step rows alone under "שלבי קוד".
- The "עלויות" checkbox stays a separate checkbox. It is always shown beside the dropdown (today it is hidden while no call row is shown).
- **BREAKING** The "מקובץ" checkbox is removed. The trace rows always show in their blocks (file blocks, message blocks, run blocks, adapter steps under their call). The flat time-ordered list of trace rows no longer exists. With "קריאות מתכנן" chosen, the planner call rows show inside their run blocks (today they show in the flat list).
- The choice of the dropdown is remembered per browser under one new key. The first time, it is taken from the three old checkboxes, so an admin keeps his view.
- Nothing changes for an accountant or for a staff member of an accountant: they see no dropdown, no checkbox, no trace row and no block, as today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: the planner calls toggle requirement is replaced by a view picker requirement; the costs toggle is always shown with the picker; the words "LLM calls toggle", "planner calls toggle" and "code steps toggle" in other specs get a fixed meaning in terms of the picker.
- `conversation-file-blocks`: the grouped toggle requirement is removed; blocks are always shown with the trace rows.
- `conversation-step-blocks`: message blocks and run blocks no longer follow a toggle; with only the planner calls shown, the planner call rows sit in their run blocks.
- `permission-sample-app`: in the sample of the app, the options of the picker are the parts of `see.llm_calls` and `see.code_steps` (the checkboxes were these parts).

## Impact

- `web/src/components/Timeline.tsx`: the toolbar, the stored choice, the grouping condition.
- A new small picker component beside it, built on the existing `web/src/components/Dropdown.tsx`.
- `web/src/i18n.tsx`: new option labels and hover texts; the texts of the removed checkboxes go.
- `web/src/sample/boot.tsx`: the sample starts with the new key.
- `web/src/styles.css`: the look of the picker in the toolbar.
- `tests/timelineRows.test.ts`, `tests/stepBlocks.test.ts`, a new unit test for the stored choice; `npm run check:permission-sample`.
- `docs/agents.md`: the paragraphs on the trace toggles and on the grouped toggle.
- No server change, no database change, no new permission.
