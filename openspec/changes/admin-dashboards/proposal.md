## Why

The admin panel shows fixed screens only. An admin who wants another view of the numbers (a cost chart for one month, a table of slow downloads) must ask for a code change of the platform. The owner wants each admin to build such a view himself, with Claude Code on his own machine, and to put it on the platform for the other admins to open.

## What Changes

- A new admin tab, "dashboards". It shows one card per dashboard. A card holds the name of the dashboard, the date it was created, the date it was last changed and the person who created it.
- A press on a card opens a screen that shows the full dashboard. The screen has its own address, so a link to one dashboard can be shared.
- A dashboard is one HTML file. It is data of the platform (a row in the database), not code of the platform. Nobody commits it and no deploy is needed for it.
- An admin makes the file with Claude Code on his own machine and sends it to the platform through a dedicated API. The same API replaces the file of an existing dashboard and returns the stored file for editing.
- Claude Code holds no lasting key. The admin's sign-in in Chrome stays the only lasting credential, as for the data pages for analysis. Through that sign-in Claude Code asks the server for a short push ticket (10 minutes), and sends the file with the ticket.
- The name of a dashboard is the `<title>` of its file, and its description is the `<meta name="description">` of its file. So the file is the whole dashboard, and a rename is a push.
- The dashboard is shown isolated from the app. Its scripts run, but they cannot read the cookie of the viewer, cannot call the API of the platform and cannot reach the network at all. So the file must hold its own scripts and styles.
- A dashboard can show live numbers. It asks the screen around it for a data page for analysis (the existing pages under `/api/admin/analysis-data`), and the screen reads the page from the server and hands the rows to the dashboard. This is the only thing a dashboard can ask for. It is read only, and the rows hold no personal data.
- The screen reads with the permissions of the person who is looking. A person without the matching `data.*` permission gets "no permission" for that part of the dashboard, and the rest of the dashboard still works.
- The numbers are read when the dashboard is opened, and again only when the page is loaded again or refreshed. They never update by themselves while the dashboard is open: the screen answers the same question from the server once per opening.
- Four new permissions, each given by the full admin on the page of a person:
  - `screen.dashboards`: see the tab, the cards and every dashboard;
  - `dashboards.create`: push a new dashboard;
  - `dashboards.edit`: replace the file of any dashboard;
  - `dashboards.delete`: delete any dashboard.
- The sample of the app on the page of a person draws the new tab, so the full admin gives each of the four permissions by a press on its place.
- A new skill, `skills/fiscalmind-dashboards/`, teaches Claude Code how to build a dashboard file that works in isolation, how to read live numbers in it, and how to push, replace and fetch it.
- Every push, replace and delete is written to the audit trail with the person, the dashboard and the size of the file. The file itself is not written there.

## Capabilities

### New Capabilities

- `admin-dashboards`: the dashboards tab and its cards, the screen of one dashboard, what a dashboard file is, how it is shown in isolation, how it reads live numbers through the screen, the push API and its ticket, the limits and the refusals, the audit of every change, and the skill for Claude Code.

### Modified Capabilities

- `admin-permissions`: the list of screen permissions gains `screen.dashboards`, and a new requirement adds the three action permissions of the dashboards (`dashboards.create`, `dashboards.edit`, `dashboards.delete`).

## Impact

- Database: one new migration (`120_dashboards.sql`), one new table `dashboards`.
- API: new routes under `/api/admin/dashboards` (the list, one dashboard, its page, delete, the push ticket), and a new small router `/api/dashboard-push` that is guarded by the ticket and not by the session cookie. It is the first API route that a non-browser program calls for an admin.
- Permissions: four new rows and one new card (`act_dashboards`) in `src/api/permissions/catalog.ts`; the keys are stored and are never renamed.
- Web: a new tab in `ADMIN_TABS`, two new screens (`AdminDashboards`, `AdminDashboardView`), new addresses `#/dashboards` and `#/dashboards/<id>`, the code that answers the data requests of a dashboard (`dashboardBridge.ts`), Hebrew texts in `web/src/i18n.tsx`.
- Data pages for analysis: no new route and no changed route. The dashboard screen becomes a second reader of the same pages, next to a person's script. The Hebrew text of the `data.*` permissions on the page of a person also says that they open the live numbers of the dashboards.
- Sample of the app: fictional dashboards in `web/src/sample/fixtures/`, and the four keys in `web/src/sample/drawn/`.
- Audit: three named actions in `src/audit/adminAudit.ts`.
- Skill and docs: `skills/fiscalmind-dashboards/SKILL.md`, `npm run pack:skill` packs it too, a new page `docs/dashboards.md`, a short section in `CLAUDE.md`, and the permission tables of `docs/agents.md`.
- No change to the agents, the prompts, the conversations or the workspace of an accountant.
