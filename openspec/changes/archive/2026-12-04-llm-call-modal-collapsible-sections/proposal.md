## Why

The call detail modal shows its parts (the provider's raw usage report, the system instruction, the earlier messages, the query, the answer) one below the other, always fully open. The raw usage report and the system instruction are long and rarely read, so the admin scrolls past them on every call to reach the query and the answer. The sections inside the query already open and close; the parts of the modal itself do not.

## What Changes

- Each titled part of the call detail modal becomes a box that opens and closes with a click on its title, with the same look as a query section (border, arrow, title row).
- The parts are: the raw usage report, the system instruction, the earlier messages, the query, the answer schema, the offered tools, and the answer.
- The raw usage report, the system instruction, the earlier messages, the answer schema and the offered tools start closed.
- The query and the answer start open, because they are what the admin opens the modal for.
- The system instruction box carries its copy button on the title row, so the text can be copied without opening the box.
- What each part shows when open does not change. The "copy details" text does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: the call detail modal shows each of its titled parts as a box that opens and closes; the requirement on the query sections no longer says that the system instruction is unchanged.

## Impact

- `web/src/components/admin/AdminLlmCalls.tsx` (`CallDetailModal`): the `<h3>` titled parts and the two plain `<details>` (schema, tools) move into one shared collapsible box component.
- `web/src/styles.css`: styles for the box, sharing the look of `.llm-query-section`.
- No server, database, API or i18n key changes (the existing titles are reused).
