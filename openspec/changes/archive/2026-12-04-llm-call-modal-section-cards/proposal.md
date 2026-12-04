## Why

In the call modal, an open query section is one block of text. In sections that hold many items (`REQUIRED DOCUMENTS`, `FILES`, the message thread) the items run into each other, and the admin cannot see where one item ends and the next one starts.

## What Changes

- An open section that holds repeated items shows them as cards stacked vertically, one card per item.
- The text inside a card is the plain text the model received, letter for letter. Only the border and the background tell the cards apart. Neighbor cards use two alternating background shades.
- Lines of a section that belong to no item (an opening sentence, a closing sentence) show as plain text in their place, with no card.
- `FILES` shows a card inside a card: one outer card per message, holding the message heading and all its files, and one smaller inner card per file.
- Sections with cards: `SUBMITTED QUESTIONNAIRE`, both `MESSAGE THREAD` sections, `REQUIRED DOCUMENTS`, `FILES`, `WEBSITE DOWNLOADS`, `WHATSAPP CHANNEL`, `UNSENT DRAFTS`, `TEAM QUESTIONS`, `VERIFICATION RESULTS`.
- Sections that stay as today: `RUN CONTEXT`, `CLIENT IDENTITY`, `INTAKE STATUS`, `COLLECTION DEADLINE`, and every section of another stage.
- A section in which no item is found shows as today, in one text box.
- The copy button of a section and the copy button of the whole query keep copying the exact original text.
- Display only: the query that is built, sent to the model and stored does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: a new requirement — an open query section of the call detail modal shows its items as cards.

## Impact

- `web/src/components/querySections.ts` (or a new file beside it): a pure function that cuts a section body into items and plain text.
- `web/src/components/admin/AdminLlmCalls.tsx`: `QueryPane` renders the cards inside an open section.
- `web/src/styles.css`: card styles.
- `tests/`: a new test file, added to the `test` script in `package.json`.
- No server code, no database, no prompt, no API change.
