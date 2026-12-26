## 1. Read the code again before changing it

- [x] 1.1 Search the repo (not `node_modules`, not `openspec/changes/archive`) for `addDocument`, `docNamePlaceholder`, `docDescPlaceholder`, `docDescAria`, `docNameAria`, `doc-add-form`, `panel-footer`, `DocumentCreateSchema` and `clients/:id/documents`; verify that every result is one that design.md names, and stop and tell the owner if there is a caller that design.md does not name

## 2. The web side

- [x] 2.1 In `web/src/components/DocumentsCard.tsx` remove the add form (the `<form className="doc-add-form panel-footer">` block), the states `name` and `description`, the handler `add`, and the `FormEvent` import if nothing else uses it; keep the `readOnly` prop; verify that `npm run build:gui` passes with no unused-variable error
- [x] 2.2 In `web/src/api.ts` remove `addDocument` from the workspace API; verify with a search that no file under `web/src` calls `api.addDocument`
- [x] 2.3 In `web/src/i18n.tsx` remove `docNamePlaceholder`, `docDescPlaceholder` and `docDescAria`, and keep `addDocument` and `docNameAria` (the "add client" modal uses them); verify that `npm run build:gui` passes
- [x] 2.4 In `web/src/styles.css` remove the rules `.panel-footer` and `.doc-add-form.panel-footer`, and keep `.doc-add-form` and `.doc-add-form input`; verify with a search that no `.tsx` file uses the class `panel-footer`

## 3. The server side

- [x] 3.1 In `src/agents/declarationOfCapital/router.ts` remove the route `POST /clients/:id/documents` and its `DocumentCreateSchema`; keep the `GET`, `PATCH` and `DELETE` document routes, `DocumentPatchSchema` and `onDocumentsChanged`; verify that `npm run typecheck` passes and that no import of the file is left unused
- [x] 3.2 Keep the line of `tests/viewerAccess.test.ts` that names `POST /agents/a1/clients/c1/documents` (design.md, decision 6); verify that `npm test` passes

## 4. Docs

- [x] 4.1 Search `docs/` and `README.md` for a sentence that says an accountant can add a document to a client's list from the documents tab, and remove or correct it; verify by reading that no such sentence is left (on 2026-12-26 the search found none)

## 5. Check the whole change

- [x] 5.1 Run `npm run typecheck`, `npm test` and `npm run build:gui`; verify that all three pass
- [x] 5.2 Open the documents tab of a local client in the browser (as the accountant, then as an admin viewing as the accountant); verify each scenario of `specs/workspace-documents/spec.md` that the screen shows: no name field, no description field and no "הוספת מסמך" button under the list; the actions menu of a row still marks a row as not required; the "add client" modal still has its own documents list and its button (checked on 2026-12-26 with a headless browser on the local site, in both sessions: no field and no button under the list. The actions menu of a row was opened and its actions were read, but no action was chosen: a status change of a local client starts a paid model call. The "add client" modal cannot be opened for the capital declaration and the annual report: both add clients by import only. Its file `AddClientModal.tsx` is not changed by this change)
- [x] 5.3 Send `POST /api/agents/<agentId>/clients/<clientId>/documents` with a name to the local server under a signed-in session; verify that the answer is "not found" and that the client's list holds the same items as before
- [x] 5.4 Search the repo again for the names of task 1.1; verify that only these are left: `addDocument` and `docNameAria` in `AddClientModal.tsx` and `i18n.tsx`, the local helper `addDocument` in `evals/annualRun.ts`, `.doc-add-form` in `AddClientModal.tsx` and `styles.css`, `DocumentCreateSchema` in `src/api/workspace.ts`, and the `GET`, `PATCH` and `DELETE` routes of `clients/:id/documents`
