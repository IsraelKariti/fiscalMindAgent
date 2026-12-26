## Why

The documents tab of a client ends with a form: a document name, an optional description and the button "הוספת מסמך". It adds one item to the client's list by hand. Nobody uses it. On 2026-12-24 production held 88 clients in two accounts: in the first account all 1,423 items had a catalog type (an item from this form has none), and in the second account all 469 items carried a catalog name. The local database held no item from this form either. The list of a client is built by the catalog, the questionnaire and the planner, so a hand-added item is one more way to create an item that no other part of the product expects.

## What Changes

- **BREAKING** The documents tab no longer shows the add form (the two text fields and the button "הוספת מסמך"). The card ends with the list.
- **BREAKING** The server no longer accepts a request that adds one item to an existing client's list (`POST /agents/:agentId/clients/:id/documents`). The request is answered as an unknown route and changes nothing.
- Nothing else changes: the actions menu of a row (mark, reopen, approve, remove), the list of documents in the "add client" modal, the items that the catalog, the questionnaire, the planner and a client import create, and the handling of an item that has no catalog type.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workspace-documents`: a new requirement says the documents tab offers no way to add an item by hand, and that the server refuses such a request.
- `accountant-staff-access`: the requirement "A viewer cannot change anything" no longer names "adding a document" and "no add-document control", because that control no longer exists for anyone.

## Impact

- Web: `web/src/components/DocumentsCard.tsx` (the form, its two states and its submit handler), `web/src/api.ts` (`addDocument`), `web/src/i18n.tsx` (three texts used only by the form), `web/src/styles.css` (the two footer rules used only by the form).
- Server: `src/agents/declarationOfCapital/router.ts` (the `POST /clients/:id/documents` route and its body schema). The route is mounted for the site and for monday, so both lose it.
- Tests: `tests/viewerAccess.test.ts` keeps its line for this path (the read-only gate still refuses it for a staff viewer).
- No migration, no data change: no row was ever written by the form. Rows without a catalog type that exist for other reasons stay as they are.
