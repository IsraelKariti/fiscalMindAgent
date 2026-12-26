## Context

See proposal.md for why. The state of the code, read on 2026-12-26:

- The form is the last block of `DocumentsCard` (`web/src/components/DocumentsCard.tsx`): a `<form className="doc-add-form panel-footer">` shown when the card is not read-only. It uses the states `name` and `description`, the handler `add`, and `api.addDocument`.
- `api.addDocument` (`web/src/api.ts`) sends `POST <prefix>/clients/<clientId>/documents`. `DocumentsCard` is its only caller.
- The route is in `src/agents/declarationOfCapital/router.ts`. It checks the body with `DocumentCreateSchema`, calls `clientDocuments.insert` with no type, then `onDocumentsChanged`. It writes no audit row. This router is part of the workspace router, which is mounted twice: for the site and for monday.
- `clientDocuments.insert` has three other callers (kickoff, client import, client creation). They stay.
- The "add client" modal (`AddClientModal.tsx`) has its own small list of documents. It shares with the form the class `doc-add-form` and the texts `addDocument` and `docNameAria`. It is a different feature and stays.
- A row with no catalog type ("ad-hoc row") is handled in many places: the generic file check, the planner checks, the cost tab. Such rows can still come from a client import and from client creation for an agent type without a catalog.

## Goals / Non-Goals

**Goals:**

- Remove the form and every piece of code that only the form uses, on the web side and on the server side.
- Leave no route that can add one item to an existing client's list by hand.

**Non-Goals:**

- The documents list of the "add client" modal.
- The support for rows with no catalog type. Old rows and imported rows need it.
- The other document routes (`GET`, `PATCH`, `DELETE`, approve) and the row actions menu.
- The words "items the accountant adds by hand" and "accountant-added" in the specs `document-papers`, `unlisted-files`, `document-cost-analytics` and `document-extraction`. They describe rows with no catalog type, which still exist, so those requirements stay true.

## Decisions

1. **Remove the server route too, not only the form.** A route with no caller is code that nobody tests, and it would keep a second way to create an item. Without the route the request falls through to the server's own "not found" answer. Alternative considered: keep the route for scripts. No script calls it (`scripts/verifyIntakeE2e.ts` only reads the list).

2. **Remove `DocumentCreateSchema` from `router.ts` only.** `src/api/workspace.ts` has its own schema with the same name for the client creation body. It stays.

3. **Keep `clientDocuments.insert` and its `description` argument as they are.** Its other callers use them.

4. **Texts: remove only the three that the form alone uses** (`docNamePlaceholder`, `docDescPlaceholder`, `docDescAria`). Keep `addDocument` and `docNameAria`: the "add client" modal uses them.

5. **Styles: remove `.panel-footer` and `.doc-add-form.panel-footer`.** The form is their only user. Keep `.doc-add-form` and `.doc-add-form input`: the "add client" modal uses them. Check with a search before deleting.

6. **Keep the line of `tests/viewerAccess.test.ts` that names this path.** The read-only gate is checked before the routes, so a staff viewer who sends this request still gets the read-only refusal. The line stays correct.

7. **In `DocumentsCard`, keep the `readOnly` prop.** The actions menu and two other controls still use it. Remove the `FormEvent` import if nothing else in the file uses it.

## Risks / Trade-offs

- [An accountant wants a document that the catalog does not hold] → There is no control for it after this change. The data shows nobody did this. If the need comes back, it should be a catalog type or a planner tool, not a free-text row.
- [An open browser tab still shows the old form after the deploy] → A click on the button gets a "not found" answer and the card shows its normal error line. The list is unchanged. A page reload shows the new card.
- [Dead code left behind] → The last task is a search for every name the form used.

## Migration Plan

No migration and no data change. Deploy as any other change. To go back, revert the commit.
