## 1. Before the code

- [x] 1.1 Archive the change `admin-viewer-permissions` (`/opsx:archive admin-viewer-permissions`, accept "Sync now"); verify that `openspec/specs/user-permissions/spec.md` and `openspec/specs/admin-viewer-access/spec.md` exist and that `openspec validate granular-permissions --strict` passes

## 2. The catalog and the storage

- [x] 2.1 Write `src/api/permissions/catalog.ts`: the 91 rows of the spec `admin-permissions` (key, group, section, requires, Hebrew name, Hebrew sentence), `closeUnder`, `brokenRequires`, `PRESET_SEES_EVERYTHING`; write `tests/permissionCatalog.test.ts` and add it to the `test` list in `package.json`; verify that the test passes and that the key list equals the tables of the spec
- [x] 2.2 Add migration 117: the table `user_permissions`, the move of every `is_admin_viewer` person to the preset rows, the drop of the check and of the column; remove the field from `UserRow` and the user queries; verify with `npm run db:migrate` on a local database that holds one read-only admin: he has the preset rows after it
- [x] 2.3 Add the queries: the rows of one person, the save of a person's whole access in one transaction (full admin replaces the rows), the people who hold a key; change `adminLevelOf` to `none` / `limited` / `full` and add `loadAdminAccess(userId)`; verify with a database test of each query

## 3. The server checks

- [x] 3.1 Replace `requireAdmin` with `requirePermission(...keys)` and `requireFullAdmin` (`src/api/requireAdmin.ts`), with `req.adminPermissions` and the helper `can(req, key)`; refuse with `403 { code: 'no_permission' }`; verify with a database test: a person with one row passes its route and is refused another, a person with no access gets "Admin access required."
- [x] 3.2 Put the guard of design decision 4 on every `/admin` route of `src/api/router.ts`; change `tests/adminRoutesGuarded.test.ts` to the three checks of design decision 7; verify that it passes, and that it fails for one route put back on a guard with no key in a scratch copy
- [x] 3.3 Change `adminViewerMayRequest` to `viewAsPermissionFor(method, path)` with the map of design decision 5 and let `adminViewerGate` use it; write `tests/viewAsPermissions.test.ts` (every row of the map, and every route of the four route files, a GET too, has a row; a request that is not in the map is refused); verify that both pass
- [x] 3.4 In `requireAuth`, a "view as" session needs a full admin or `view_as.start` on every request; `startImpersonation` needs `view_as.start`; verify with a database test: the row is taken while other rows stay → 409 `impersonation_ended`, and the costs route still answers
- [x] 3.5 The replies that carry more than one item are built part by part: `GET clients` (test clients, cost), `GET clients/:id` (contact fields, documents, team questions, the stored form), the admin trace of a client (calls, steps), and a file opens only with `see.files` from every route that serves one; the deleted clients need `see.deleted_clients` (`canSeeDeleted(req)`); verify with a database test that reads each reply for a person with each single key, and with requests to the dev server
- [x] 3.6 The three credential replies ask for their key: the key hint (`anthropic_keys.edit`), `kickoffWebhookUrl` (`ws.kickoff_link.see`), and the connect links and picker through the map of 3.3; remove `req.adminViewOnly`; verify with a request to the dev server for a person with and without each row

## 4. Changing a person's access

- [x] 4.1 Add `PUT /admin/users/:userId/permissions { fullAdmin, permissions[] }` (full admin only) and remove `PUT /admin/users/:userId/admin-access`; refuse a set that breaks `requires`, the person's own access, the last full admin, a full admin who is an accountant, a staff address; verify with a database test of each refusal and of an accepted save
- [x] 4.2 Audit the save as `admin.permissions_set` with the rows added and removed and the full level before and after: critical and alerted when a row was added or the full level given, else a warning; verify the entry in the database test of 4.1
- [x] 4.3 `POST /admin/people` takes `fullAdmin` and `permissions[]` in place of `level`; `GET /admin/people` returns each person's rows and filters by `limited`; `GET /api/me` returns `adminLevel` (`none` | `limited` | `full`), `permissions` and `ownWorkspace`; the staff list refuses the address of a limited admin; verify with database tests and by reading `/api/me` on the dev server for a limited admin

## 5. The web app

- [x] 5.1 `ViewerContext` gets `can(key)` in place of `viewOnly`; `App.tsx` builds it from `/api/me`; `web/src/api.ts` gets the new calls and the Hebrew "no permission" message for `403 no_permission`; verify with `npx tsc -p web --noEmit` (it fails for every use of `viewOnly` that is left) and a browser check that a refused action shows the message
- [x] 5.2 `AdminDashboard`: the navigation shows only the screens the person holds, another address falls to his first screen, a person with no screen sees the "no screen" page, the shared requests are sent only with a key that allows them, the mark says "גישה מוגבלת"; verify in a browser check with a person who holds one screen: one tab, no failed request
- [x] 5.3 Replace `viewOnly` with the key of each control in the admin components of the accountants screen (AccountantsTable, AccountantPage, AgentPage, AnthropicKeysCard, PictureCard); verify in a browser check: all the rows of the screen give the controls of a full admin, and each row off hides its own control only
- [x] 5.4 The same for the other admin screens (AdminSettings, OutageBar, TiedRowsRepairCard, AdminAudit, AdminCompare, AdminReview, AdminSiteAccess, AdminTwilio, AgentTypeForms, AgentTypeJudge, AgentTypeModels); verify in a browser check as in 5.3
- [x] 5.5 In the workspace under "view as", show each client tab, each settings tab and each list by its `see.*` key and do not send the requests of a hidden item (Workspace, Sidebar, ClientView, Timeline, Settings, Overview, the agent UI files of both agent types); the LLM calls and the code steps of the conversation by their two keys; a file chip opens only with `see.files`; verify in a browser check: `view_as.start` alone shows the agents and nothing else with no failed request, and each reading row adds its own item only
- [x] 5.6 Replace `viewOnly` with the key of each control in the workspace components (ClientHeader, WhatsAppCard, DocumentsCard, TeamQuestionsTab, StaffSettings, WhatsAppBusinessSettings, TestClientForm, TaxAdvisorBackfillPanel, ClientSourcesSettings, Timeline); verify in a browser check: every reading row and no workspace row shows no control that changes data, and each workspace row adds its own control only
- [x] 5.7 Build the person page `AdminPerson` at `#/permissions/<userId>` by the layout rules of the admin screens (Hebrew, right to left, cards, full width, no table): header, full admin switch, accountant account control, one card per group with a row per permission, the `requires` behaviour, the two shortcuts, one save, the confirmation dialog; add the address to `routePaths.ts` and its test; verify in a browser check: the owner's example is saved with one switch, a reload shows it, and a person with `screen.permissions` only sees the page with no control
- [x] 5.8 The cards of `AdminPermissions` become links to the person page and lose their controls; the limited admin line names the screens and says whether he may view as accountants and change anything; the add-a-person form opens the new person's page; verify in a browser check

## 6. Docs and the whole suite

- [x] 6.1 Update `docs/agents.md` (the section "Read-only admin" becomes "Admin permissions": the catalog, the two guards, the "view as" map, the person page) and the rule in `CLAUDE.md` (a new admin route names a key of the catalog, a new workspace route that changes data gets a row in the "view as" map, a new control asks `can(key)`); verify by reading both
- [x] 6.2 Run `npm run typecheck`, `npx tsc -p web --noEmit`, the whole test suite and `npm run test:db`; all pass

## 7. Deploy and live check (owner)

- [ ] 7.1 Commit and push; verify on the sandbox that migration 117 ran and the new version answers
- [ ] 7.2 On the sandbox, give a second Google account the rows of the example ("see the accountants screen", "view as an accountant", "see the client list", "see the conversation"); as that account: one screen in the navigation, enter an accountant, read the list and a conversation, no file opens, no control that changes anything; then give "pause and resume a conversation" and check that only that control appears and works
- [ ] 7.3 Run the production deploy (owner's yes needed), then set the friend's rows on his page
