## 1. The table and its queries

- [x] 1.1 Write `migrations/120_dashboards.sql` with the table `dashboards` of design decision 1; verify with `npm run db:migrate` on the local database and `\d dashboards`
- [x] 1.2 Write `src/db/queries/dashboards.ts`: `listDashboards` (no `html` column), `getDashboard`, `getDashboardHtml`, `createDashboard`, `replaceDashboard` (keeps `created_by`, `created_by_label` and `created_at`; sets `updated_by` and `updated_at`), `deleteDashboard`; verify with a new database test `tests/dashboardsDb.test.ts` (added to the `test:db` list in `package.json`) that creates, lists, replaces and deletes a row, and that the card of a dashboard still names its creator after the creator's user row is deleted

## 2. The permissions

- [x] 2.1 Add to `src/api/permissions/catalog.ts` the card `act_dashboards` and the four rows `screen.dashboards`, `dashboards.create`, `dashboards.edit`, `dashboards.delete` (the three actions need `screen.dashboards`), with the Hebrew lines of design decision 6; verify that `tests/permissionCatalog.test.ts` passes after its expected lists are updated
- [x] 2.2 Add the four rows to the permission tables of `docs/agents.md` ("Admin permissions"); verify by reading the section

## 3. Reading the file

- [x] 3.1 Write `src/dashboards/readHead.ts`: one pure function that returns the title and the description of an HTML text, or the refusal `no_title`; verify with a unit test `tests/dashboardHead.test.ts`: a title in Hebrew, a title with HTML entities, a title with spaces and line breaks around it, no title, an empty title, a title of 121 characters, a description, no description, a `<title>` inside an inline `<svg>` that is not the title of the page

## 4. The routes behind the session cookie

- [x] 4.1 Write `src/api/dashboardsAdmin.ts` with the handlers of the list, of one dashboard and of the delete, and add their routes to `src/api/router.ts` behind `screen.dashboards` and `dashboards.delete`; verify in `tests/dashboardsDb.test.ts` that a person with `screen.dashboards` reads the list without any HTML in the reply, that a person without it is refused, that a person with `dashboards.create` only cannot delete, and that `tests/adminRoutesGuarded.test.ts` passes
- [x] 4.2 Add the page route `GET /admin/dashboards/:id/page`: the stored HTML with the headers of design decision 3 when `Sec-Fetch-Dest` is `iframe`, and a redirect to `/#/dashboards/<id>` otherwise; verify in the database test both answers and the exact header values
- [x] 4.3 Add the wrapper route `GET /admin/dashboards/:id/frame` with its header of design decision 3; verify in the database test the header and that the body holds one sandboxed frame on the page address and no script
- [x] 4.4 Add the three audit names to `KNOWN_ROUTES` in `src/audit/adminAudit.ts`, and make the delete handler name the dashboard as the audit target with its name; verify in the database test that a delete writes one `admin.dashboard_deleted` event with the person, the id and the name

## 5. The ticket and the push routes

- [x] 5.1 Write `src/dashboards/pushTicket.ts` (`makePushTicket`, `readPushTicket`) as in design decision 4; verify with a unit test `tests/dashboardPushTicket.test.ts`: a fresh ticket is read back, a ticket of 11 minutes ago is refused, a changed user id or time is refused, a session cookie value is refused as a ticket, and a ticket is refused as a session cookie value
- [x] 5.2 Add `POST /admin/dashboards/push-ticket` behind `requirePermission('dashboards.create', 'dashboards.edit')`; verify in the database test that a person with `dashboards.create` gets a ticket and a person with `screen.dashboards` only is refused
- [x] 5.3 Write `src/api/dashboardPush.ts`: the guard `requirePushTicket('<key>')` (signature, time, `loadAdminAccess`, the key, `req.realUserId`, `auditAdminMutation`) and the router with `POST /`, `PUT /:id`, `GET /:id`, each with `express.text({ type: 'text/html', limit: '2mb' })` where it takes a file; mount it at `/dashboard-push` in `src/api/router.ts` before `requireAuth`; verify in the database test: a create, a replace and a fetch each work with their key, and the reply of a create holds the id and the address
- [x] 5.4 Cover the refusals of design decision 5 in the database test: `bad_ticket` (none, broken, old), `no_permission` (the key was taken away after the ticket was given; create only tries to replace), `not_html`, `no_title`, `too_large`, `not_found`; in each case no row is stored or changed
- [x] 5.5 Keep the HTML out of the audit row (design decision 9); verify in the database test that the audit rows of a create and of a replace hold the name and the size, and do not hold a marker text that is in the pushed HTML
- [x] 5.6 Write `tests/dashboardPushGuarded.test.ts`: reads `src/api/dashboardPush.ts` as text and fails for a route that does not start with `requirePushTicket` naming an action key of the list; verify by removing the guard of one route in a scratch copy and seeing it fail
- [x] 5.7 Verify that a push ticket opens nothing else: in the database test, a request to `GET /api/admin/people` with a valid ticket and no cookie is refused as not signed in

## 6. The web screens

- [x] 6.1 Add the tab and the two screens to `web/src/components/admin/routePaths.ts` (`ADMIN_TABS`, `AdminRoute`, `tabOf`, the header comment) and to the hash parser in `route.ts`; verify with new cases in `tests/adminRoute.test.ts` for `#/dashboards` and `#/dashboards/<id>`
- [x] 6.2 Add the client calls to `web/src/api.ts` and the Hebrew texts to `web/src/i18n.tsx` (tab name, card labels, empty state, not found, delete modal, the two copied request lines); verify that `tests/sampleMessages.test.ts` and `npm run typecheck` pass
- [x] 6.3 Write `AdminDashboards.tsx`: the cards, the empty state, and the copy control inside `<Gate permission="dashboards.create">`; wire it in the admin app; verify in the local browser (headless Playwright with a minted cookie) that three seeded dashboards show three cards, newest change first, each with its name, two dates and creator
- [x] 6.4 Write `AdminDashboardView.tsx`: the header, the back control, the frame on the wrapper address with a fixed height, the "not found" state, the copy control inside `<Gate permission="dashboards.edit">`, and the delete control inside `<Gate permission="dashboards.delete">` with an in-app confirm modal; verify in the local browser that a press on a card opens the dashboard and draws its chart, that delete then confirm returns to the cards without the dashboard, and that cancel changes nothing
- [x] 6.5 Verify in the local browser, as a limited admin with `screen.dashboards` only, that the tab and a dashboard open and that neither copy control nor the delete control is shown; and as a limited admin without it, that the tab is not in the navigation

## 7. Live numbers

- [x] 7.1 Write `web/src/components/admin/dashboardBridge.ts` as in design decision 11, with no browser or React import: check a request, build the address from the page name and the seven known filters, keep each reply by its question, send one request at a time, stop at 200 replies; verify with a unit test `tests/dashboardBridge.test.ts`: a good request builds the right address; a page name that is an address, a path with `..` or a name not in the list is `unknown_page` with no read; an unknown filter name is dropped; the same question twice is one read and two equal replies; the same question asked while the first is in flight is one read; question 201 is `limit_reached`; a `403 no_permission`, a `400 bad_parameter` and a `503 too_slow` of the server each reach the reply with their code
- [x] 7.2 Wire the bridge in `AdminDashboardView.tsx`: one bridge per mounting of the screen, a `message` listener that answers only the inner window of the wrapper frame and only the data request message, the page names checked against the fixed list `DATA_PAGE_NAMES` with no list request, and the line "the numbers were read at <time>" after the first reply; verify in the local browser, as a full admin, that a pushed dashboard that asks for the `llm-calls` page of the last 30 days draws its chart and that the time line is shown
- [x] 7.3 Verify the rule "read at load only" in the local browser: a dashboard that asks the same question every second for 20 seconds causes one request to `/api/admin/analysis-data/llm-calls` (count the requests of the page in Playwright); after a refresh of the page it causes one more; after going back to the cards and opening it again it causes one more
- [x] 7.4 Verify the viewer's permissions in the local browser: as a limited admin with `screen.dashboards` and `data.usage` only, a dashboard that asks for `llm-calls` and `documents` shows the chart of the calls and the line "no permission for these numbers" in the documents part
- [x] 7.5 Add to the Hebrew text of the `data.*` permissions on the page of a person (`personUndrawn.dataIntro` in `web/src/i18n.tsx`) that these permissions also open the live numbers of the dashboards, and to the Hebrew line of `screen.dashboards` that live numbers need the matching data permission; verify on the page of a person in the local browser

## 8. The isolation, proven in a browser

- [x] 8.1 Write the browser check `tests/checkDashboardIsolation.ts` and its script `npm run check:dashboard-isolation`: it pushes a dashboard whose script tries each thing of design decision 3 (read `document.cookie`, `fetch('/api/admin/people')`, load a script and a picture from another address, set `location` to another site, set `window.top.location`, open a window, send a form, and ask the screen for `/api/admin/people`, for `../people`, for a data request with `method: 'DELETE'` and for a message of another type) and writes each result into its own page; the check opens the dashboard as a full admin and fails when any of them worked; verify that it passes
- [x] 8.2 In the same check, open the page address directly in a tab; verify that the screen of the dashboard opens and that the script of the dashboard did not run as a top page
- [x] 8.3 In the same check, send a good data request to the dashboard screen from a frame that is not the dashboard (a second frame added to the page by the check); verify that it gets no reply

## 9. The sample of the app

- [x] 9.1 Write `web/src/sample/fixtures/dashboards.ts` (three fictional dashboards with invented creators, and one fixed fictional page) and add it to the fixtures index; the fictional page holds its own numbers and asks the screen for nothing; make `AdminDashboardView` give the frame the fictional page through `srcDoc` when `useSample()` is set; verify that `tests/sampleTransport.test.ts` passes and that the sample at `#/dashboards` shows three cards and sends no request to the network
- [x] 9.2 Write `web/src/sample/drawn/dashboards.ts` with the four keys and add the group to `DRAWN_GROUPS`; verify that `tests/drawnPermissions.test.ts` and `npm run check:permission-sample` pass
- [x] 9.3 Verify on the page of a person in the local browser: a press on the dashboards tab of the sample names `screen.dashboards` in the bar, a press on the delete control names `dashboards.delete`, and switching `dashboards.create` on switches `screen.dashboards` on with it

## 10. The skill and the docs

- [x] 10.1 Write `skills/fiscalmind-dashboards/SKILL.md` as in design decision 10; it holds the piece of script `fmData` and the rules "read once at load, no timer" and "say no permission in the refused part"; verify with a new test `tests/dashboardsSkill.test.ts` that every address and every refusal code the skill names is one the server or the bridge has, that the message names of `fmData` are the ones of `dashboardBridge.ts`, and that the skill holds no ticket and no key
- [x] 10.2 Make `scripts/packSkill.mjs` pack both skills, one zip each; verify that `npm run pack:skill` writes `dist/fiscalmind-dashboards.zip` with the folder at the top level of the zip
- [x] 10.3 Write `docs/dashboards.md` (what a dashboard is, the four permissions, the three layers of the isolation, the live numbers and their messages, the rule "read at load only", the routes and the refusals, how to give a person the skill) and add the "Dashboards" section to `CLAUDE.md`; verify that every route of design decision 5 is on the docs page
- [x] 10.4 Follow the skill once from start to end on the local stack, as an admin would: get a ticket in the signed-in tab, build a dashboard file that reads the `llm-calls` page with `fmData`, push it with `curl`, open its address, fetch it, change its title, push it again; verify that the dashboard shows live numbers, and that the card shows the new name, the first creator and the first creation date

## 11. Finish

- [x] 11.1 Run `npm run typecheck`, the whole test suite, `npm run test:db`, `npm run check:permission-sample` and `npm run check:dashboard-isolation`; all pass
- [ ] 11.2 Ask the owner for the Hebrew name of the tab (open question of `design.md`), set it in `web/src/i18n.tsx`, and write the answer in `design.md`
- [ ] 11.3 Commit and push; after the sandbox deploy, verify in the sandbox worker log that migration 120 ran, then push one dashboard to the sandbox with the skill and open it
