## Why

Today a person who is not a full admin gets admin access as one block: "read-only admin" sees every admin screen and every accountant's workspace, and changes nothing. The owner wants to give each person his own combination: for example one person who sees only the accountants list and may view as them, and another who may also pause conversations, or also set a site's route.

The change `admin-viewer-permissions` (built, not on production yet) is the base: it has the permissions screen, the per-request checks and the "view only" state of the screens. This change replaces its single level with a list of separate permissions.

## What Changes

- **A list of permissions, one row each.** Every admin screen, the start of "view as", every item a person reads inside an accountant's workspace (the client list, the conversation, the files, the documents, the LLM calls, the code steps and the rest), every action there, and every action of the admin dashboard is one named permission. The list was built from a scan of every admin route and every workspace route (see the spec `admin-permissions` for all rows).
- **A person holds any combination.** A full admin switches each row on or off for a person. A person who is not a full admin and holds at least one row is a "limited admin".
- **Every person has a page of his own.** A card of the permissions screen opens the person's page (`#/permissions/<person>`). The page shows his rows in groups, a switch per row, and one save for all the changes. The level control and the accountant account control move from the card to this page.
- **Two shortcuts on the page.** "Sees everything, changes nothing" switches on every screen row, the "view as" row and every reading row (what a read-only admin has today). "Clear" switches every row off.
- **The server checks the row for every request.** A request without its row is refused. A screen the person has no row for is not in his navigation, and its data is refused.
- **Under "view as"** the "view as" row alone opens an empty workspace. Each item the person reads needs its own row, and each change he tries needs its own row. A file opens only with the files row, from every place that shows it.
- **A row switches on the row it needs.** An action row needs the row that shows its item: "delete a client" switches on "see the client list".
- **Full admin stays as it is**: it holds every row, and only a full admin changes a person's rows.
- **BREAKING**: the "read-only admin" level goes. A person who is a read-only admin when this is deployed gets the rows of the shortcut "sees everything, changes nothing", so nothing changes for him. `PUT /api/admin/users/:userId/admin-access` is replaced by one route that saves a person's rows. `/api/me` reports `adminLevel` as `none`, `limited` or `full`, and the person's rows.
- **Out of scope**: permissions per accountant (a limited admin's rows apply to every accountant he views as); permissions for staff viewers (unchanged); the person's own accountant workspace (unchanged: there he is an accountant like any other).

The owner's example, "sees the accountants list and may view as them, changes nothing", is **see the accountants screen**, **view as an accountant**, and one reading row for each item he may read there (for example the client list and the conversation). Every action row stays off.

## Capabilities

### New Capabilities
- `admin-permissions`: the list of permissions, what each row allows, how the server and the screens apply a person's rows in the admin panel and under "view as", and the rule that a credential is shown only with its row.

### Modified Capabilities
- `user-permissions`: the kinds of access (the admin level becomes none, limited admin with a set of rows, or full admin); the permissions screen opens a page per person; a full admin changes the rows on that page; the audit of a change lists the rows added and removed.
- `admin-viewer-access`: the requirements about the read-only admin are removed (replaced by `admin-permissions`); the rule that alerts and admin-only duties stay with full admins is kept.
- `admin-impersonation`: a "view as" session needs the "view as" row on every request, not an admin level.
- `accountant-staff-access`: a staff address cannot be the address of a full admin or of a limited admin.

`user-permissions` and `admin-viewer-access` come from the change `admin-viewer-permissions`, which is built and not archived. That change is archived first (task 1.1), so its requirements are in `openspec/specs/` before this one changes them.

## Impact

- **Database**: migration 117: a new table of a person's rows; the existing read-only admins get their rows; `users.is_admin_viewer` and its check are dropped.
- **Server**: a new catalog file (the list of rows, pure); `requireAdmin` becomes a check of the row each admin route names (`src/api/router.ts`, about 115 admin routes); the gate of "view as" (`src/api/auth.ts`, `src/api/adminViewerAccess.ts`) maps each workspace and account route to its row; `src/api/adminLevel.ts`, `accessRules.ts`, `peopleList.ts`, `peopleAdmin.ts`, `adminAccess.ts`, `adminAudit.ts`; the three replies that hold back a credential; `GET /api/me`.
- **Web**: `ViewerContext` carries the person's rows in place of `viewOnly`; the about 30 components that hide controls today ask for the row of each control; the admin navigation shows only the screens the person has; a new person page; the permissions screen cards become links; `web/src/api.ts`, `App.tsx`, `AdminDashboard.tsx`, `routePaths.ts`, `i18n.tsx`.
- **Tests**: the route guard test now checks that every admin route names a row of the catalog and that every workspace route is in the "view as" map; pure tests of the catalog; database tests of the gates; browser checks per group of rows.
- **Docs**: `docs/agents.md` ("Read-only admin" section becomes "Admin permissions") and the rule in `CLAUDE.md` (a new admin route names its row; a new control asks for its row).
- **No change** for accountants, staff viewers, the monday surface and full admins.
