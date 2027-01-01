## Why

A dashboard shows groups of clients as numbers, and a person who sees "6 clients completed no document" wants to open those 6 conversations. Today he cannot: a dashboard runs in a closed frame, so a link inside it opens nothing, and the address of a conversation holds the email of the accountant, which a dashboard never gets.

## What Changes

- **A client link.** Every client gets an address that holds only its id: `<site>/#/clients/<clientId>`. An admin who opens it is taken straight to the conversation: the app enters the account of the accountant of that client by itself (a view-as session, with the same permission and the same audit as always) and opens the conversation. There is no second press.
- **One new request of a dashboard to its screen.** A dashboard can ask the screen that shows it to open the client link of one client, by the client id, in a new tab. The screen opens it only right after a press of the person inside the dashboard. So one press on a client row inside a dashboard ends at the conversation of that client. The dashboard gets back no data: no address, no name, no email, and no word on whether the client exists.
- **The skill** gets a short helper (`fmOpenClient`) and the rules for a list of clients inside a dashboard: rows of client ids, each with a button that opens the conversation.
- **The closed-feature rules** of the dashboards (CLAUDE.md, `docs/dashboards.md`) name this one extra request. The frame, its sandbox and both content policies do not change.
- After the deploy, the flow dashboard ("זרימת הלקוחות") gets a table under the chart: a press on a node lists the clients of that node, and each row opens its conversation. That is a push of a dashboard file (data), not a change of this repo.

No **BREAKING** change: stored dashboards keep working as they are, and the message of the live numbers keeps its name and its version.

## Capabilities

### New Capabilities
- `client-links`: the address of one client that holds only its id, and how it takes an admin straight to the conversation by entering the account of the accountant.

### Modified Capabilities
- `admin-dashboards`: a dashboard may ask its screen to open the conversation of one client; the isolation requirement and the live numbers requirement say that this is the only request besides the rows of a data page; the skill teaches the helper.

## Impact

- **Web**: `web/src/components/admin/dashboardBridge.ts` (the new message, pure), `AdminDashboardView.tsx` (opens the tab), a new client link page and its hash parser next to `stepLink.ts` / `StepLinkPage.tsx`, `App.tsx` (mounts the page for an admin), `web/src/api.ts`, `web/src/i18n.tsx`.
- **Server**: one new read route, `GET /api/admin/clients/:clientId/link`, guarded by `view_as.start`. No migration, no new permission key.
- **Skill and docs**: `skills/fiscalmind-dashboards/SKILL.md` and its copy in `.claude/skills/`, `docs/dashboards.md`, `docs/agents.md`, `CLAUDE.md` (the "Dashboards" rules and a new "Client links" section).
- **Tests**: `tests/dashboardBridge.test.ts`, `tests/dashboardsSkill.test.ts`, `tests/adminRoutesGuarded.test.ts`, a new unit test of the client link parser, and `npm run check:dashboard-isolation`.
- **Not touched**: `DASHBOARD_PAGE_CSP`, `DASHBOARD_FRAME_CSP`, the `sandbox` of the frame, the push routes, the data pages for analysis.
