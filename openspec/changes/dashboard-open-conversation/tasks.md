## 1. The client link: server

- [x] 1.1 Add the read `GET /api/admin/clients/:clientId/link` (design decision 6): answers `{ clientId, deleted, accountant: { id, email, name }, agent: { instanceId, agentType } }`, 404 for an unknown or malformed id, and nothing of the client itself. Verify with a unit test of the handler over stubbed queries: an existing client, a deleted client, an unknown id, a malformed id.
- [x] 1.2 Register the route in `src/api/router.ts` behind `wrap(requirePermission('view_as.start'))`. Verify that `tests/adminRoutesGuarded.test.ts` passes and that a limited admin without `view_as.start` gets the 403 of `NO_PERMISSION_ERROR`.

## 2. The client link: web

- [x] 2.1 Add `web/src/components/clientLink.ts` (pure, next to `stepLink.ts`): `clientLinkOf(clientId, origin)`, `parseClientHash(hash)`, `isClientHash(hash)`. Verify with a new unit test: a valid id, a malformed id, a hash of another screen, a stray `%`.
- [x] 2.2 Add `api.adminGetClientLink(clientId)` to `web/src/api.ts` and the Hebrew texts of the page to `web/src/i18n.tsx`: "entering the account", "not found", "no permission", "the client was deleted", "the account could not be entered", and the way back to the app. Verify with `npm run typecheck`.
- [x] 2.3 Add `web/src/components/ClientLinkPage.tsx` (design decision 5): it reads the link route, then, with no press of the person, either moves to the workspace address of the client (he already views as that accountant) or calls `api.impersonate`, sets the hash to the workspace address of the client and reloads. It shows one line and starts nothing for "not found", "no permission", a deleted client and a failed start. It has no button that starts a session and no browser popup. Verify in the browser check of task 6.2.
- [x] 2.4 Mount the page in `web/src/App.tsx` for an admin who is not on his own side, before the admin panel and before the workspace, also while he views as an accountant. Verify by hand or in task 6.2: the link ends at the conversation with no session, inside the session of the right accountant, and inside the session of another accountant; after the reload the address is the workspace address, so no second session starts; an accountant who is not an admin gets his workspace.
- [x] 2.5 Run `npm run check:permission-sample` and `tests/drawnPermissions.test.ts` and verify both pass: no permission key and no gated control were added.

## 3. The request of a dashboard

- [x] 3.1 In `web/src/components/admin/dashboardBridge.ts` add the message names `fm-dashboard-open-client` and `fm-dashboard-open-client-reply`, the codes `bad_parameter` and `no_press`, and a pure function that takes a message and returns the client id to open or the refusal (design decision 2). The data request keeps its name, its version and its behavior. Verify with new cases in `tests/dashboardBridge.test.ts`: a valid id, a text that is not an id, an address, a wrong version, a message of another type.
- [x] 3.2 In `AdminDashboardView.tsx` answer the new request in the existing message handler (same check of the source window): refuse with `no_press` when `navigator.userActivation` is missing or not active; otherwise open `clientLinkOf(id, origin)` with `window.open(address, '_blank', 'noopener,noreferrer')` and reply `ok: true` (design decisions 3 and 4). The sample of the app still creates no bridge. Verify in task 6.1.
- [x] 3.3 Confirm that `DASHBOARD_PAGE_CSP`, `DASHBOARD_FRAME_CSP` and the `sandbox` of both frames are unchanged: `git diff` shows no change in `src/api/dashboardsAdmin.ts`.

## 4. The skill

- [x] 4.1 In `skills/fiscalmind-dashboards/SKILL.md` add the `fmOpenClient(clientId)` script block after the live numbers block, and a section on a list of clients (design decision 7): client ids only, a real `<button>` per row whose click handler calls the helper directly, nothing happens when the file is opened from the disk, the two refusal codes, a plain link opens nothing. Keep the file under 500 lines.
- [x] 4.2 Copy the same file to `.claude/skills/fiscalmind-dashboards/SKILL.md`. Verify the two files are identical (`cmp`).
- [x] 4.3 Extend `tests/dashboardsSkill.test.ts`: the skill names both new message types and both codes as the bridge exports them, and the new script block runs against a stub of the screen. Verify the test passes, and that it fails when a name in the skill is changed.

## 5. Docs and rules

- [x] 5.1 `docs/dashboards.md`: add "Opening a conversation" (the request, the reply, the press rule, what the dashboard never gets) and update "The isolation" and "Changing this feature". Verify the doc names the same message types and codes as `dashboardBridge.ts`.
- [x] 5.2 `CLAUDE.md`: in "Dashboards", change the rule "The screen gives a dashboard only rows of a data page" to name the one extra request (open a client by id, after a press, no data back, never another address); add a "Client links" section (`<site>/#/clients/<id>`: it names one client, it enters the account of the accountant by itself for an admin, and how to read that client on production without opening the link). Verify by reading the two sections against the specs of this change.
- [x] 5.3 `docs/agents.md`: add the client link next to the step link, with the route and its guard. Verify the route and the key match `router.ts`.

## 6. Browser checks

- [x] 6.1 Extend `tests/checkDashboardIsolation.ts`: a pushed dashboard with a button that calls the helper of the skill opens exactly one new tab on `#/clients/<id>` after a real click; the same request sent when the dashboard loads opens no tab and is refused with `no_press`; ten requests after one click open at most one tab; a request that names an address is refused with `bad_parameter`; a plain link and a `window.open` inside the dashboard still open nothing. The owner runs `npm run dev`; then verify `npm run check:dashboard-isolation` passes.
- [x] 6.2 In the same script or by hand, check the client link page: a full admin who opens the link sees the conversation with no press, and the audit trail holds one view-as start with his name; opened inside the session of the right accountant it starts no session; opened inside the session of another accountant it moves the session; a limited admin without `view_as.start` sees the "no permission" line and gets no session; an unknown id shows "not found"; a deleted client shows "deleted" and starts no session.
- [x] 6.3 Run `npm run typecheck` and the unit tests touched by this change, and verify all pass.

## 7. After the deploy to production

- [ ] 7.1 Confirm production runs this change: `<site>/#/clients/<an existing client id>` shows the client link page.
- [ ] 7.2 With the `fiscalmind-dashboards` skill, change the flow dashboard (`#/dashboards/775c276d-8f34-42fd-b387-11af857956da`): a press on a node opens a table under the chart with the client id of each client of that node, and each row has a button that opens the conversation. Verify on the site: a press on "לא השלימו אף מסמך" lists its clients, and one press on a row opens a new tab that shows the conversation of that client.
