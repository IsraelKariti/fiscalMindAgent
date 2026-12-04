## Why

In the call detail modal, the title row of a query section shows the number of text lines in the section. For a section that is shown as cards, this number does not match what the admin sees: `MESSAGE THREAD - EARLIER MESSAGES` reads "62 lines" while the open section shows 14 message cards. The admin reads the number as the count of items, so it is wrong for every card section.

## What Changes

- The title row of a query section that is shown as cards shows the number of its cards (for example "14 items") instead of its number of lines.
- Only the top-level cards are counted. In `FILES`, the count is the number of message cards; the file cards inside them are not counted.
- A section that is shown in one text box (no cards) keeps its line count, as today.
- The count is visible while the section is closed, as today.
- Nothing else changes: the cards, the copy buttons, and the query sent to the model stay the same.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: the requirement "The call detail modal shows the query section by section" says the section header carries the number of lines. It changes to: the number of cards for a card section, the number of lines for any other section.

## Impact

- `web/src/components/admin/AdminLlmCalls.tsx` — `QueryPane` picks the count shown in the title row.
- `web/src/components/querySections.ts` — a small helper that counts the top-level cards of a section.
- `web/src/i18n.tsx` — one new Hebrew string for the card count (singular and plural).
- `tests/querySectionItems.test.ts` — tests for the count.
- No server, API or database change.
