## Why

The answer of a `file_classification` call names the item the file fits only by its id (`"matched_document_id": "df9ea532-…"`). A person who reads the call modal cannot tell which item of the client's list this is without searching the id in the long instructions of the call. The match is the main result of this call, so it has to be readable at a glance.

## What Changes

- The LLM call modal of a `file_classification` call gets one more expandable section, placed directly below the "model answer" section ("תשובת המודל").
- The section is closed when the modal opens, like every other section of the modal.
- Opened, it shows the one item that the answer's `matched_document_id` names: the id, and the line of that item exactly as the request of the same call sent it to the model.
- It shows only that one item. It does not show the rest of the list.
- It shows only what happened in the call itself. Nothing in it reflects what the code did after the call (for example that `validate_classification` cancelled the match).
- When the answer names no item (`matched_document_id` is null), the section says so in one plain line.
- When the answer names an id that the request's list does not hold, the section shows the id and says in one plain line that the list that was sent does not hold it.
- A call of any other stage, and a `file_classification` call with no readable answer, show no such section.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: a new requirement — the call detail modal of a `file_classification` call shows the item its answer matched.

## Impact

- `web/src/components/admin/AdminLlmCalls.tsx`: one more section in the call modal (the same modal serves the trace chips, the admin call browser and the call links).
- A new small helper beside the other modal helpers in `web/src/components/` that finds the matched item in a call's request and answer, with its own test file in `tests/`.
- `web/src/i18n.tsx`: the Hebrew texts of the section.
- `web/src/styles.css`: only if the id line needs a rule of its own.
- No server change, no new route, no new permission, no migration: the modal already receives the request and the answer of the call.
