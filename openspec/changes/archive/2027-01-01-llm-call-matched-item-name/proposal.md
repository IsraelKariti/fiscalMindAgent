## Why

The section "הפריט שהמודל התאים" of a `file_classification` call modal shows the whole line of the matched item as the request sent it to the model: the name, then the description, then the rules of the document type. For a real estate item this is a paragraph of ten lines, and the person only wants to know which item it is. Every item has a short name, and the call's reply already carries the name of every item of the client by id, so the section can show the name alone.

## What Changes

- In the opened section, an item that the answer names and the request holds is shown as: the id (as today), then the item's **name only**, for example "נסח טאבו — הדירה שנרכשה יד שנייה (הר חומה, ירושלים)".
- The whole line as it was sent to the model stays in the section, inside a toggle that is closed when the section opens. A press on the toggle shows the line exactly as today.
- The name is the name of the item **today**, read by the item's id. It is not cut out of the sent line (a name may hold " — " itself, so a cut by text is not safe).
- When the sent line does not start with today's name, the item was renamed after the call. The section then adds one plain line that says so, and the whole line in the toggle still shows the name the model received.
- When the item's name is not known (the item was deleted, or the call has no client), the section shows the whole line open, as it does today, with no toggle.
- The other cases of the section do not change: the answer names no item; the answer names an id the request's list does not hold; a call of another stage; a call with no readable answer.
- The title of the section, its place and its closed state do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: the requirement "A file classification call's modal shows the item its answer matched" changes. The section shows the item's name, read by id, and keeps the sent line behind a closed toggle. The rule "built only from the request and the answer of the call" is relaxed for the name.

## Impact

- `web/src/components/matchedItem.ts`: the helper also receives the id → name map of the call and returns the name and whether the sent line starts with it. Its test file `tests/matchedItem.test.ts` covers the new cases.
- `web/src/components/admin/AdminLlmCalls.tsx`: the opened section draws the name, the note of a rename, and the toggle with the whole line.
- `web/src/i18n.tsx`: three Hebrew texts (the label of the name, the note of a rename, the title of the toggle).
- `web/src/styles.css`: only if the name line needs a rule of its own.
- No server change, no new route, no new permission, no migration, no sample fixture: `GET /api/admin/llm-calls/:id` already returns `names.documents` (id → name of every item of the client), under the same guard as the rest of the call.
