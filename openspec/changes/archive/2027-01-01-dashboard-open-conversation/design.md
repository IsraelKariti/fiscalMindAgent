## Context

See proposal.md for the motivation. What shapes the approach:

- The page of a dashboard runs in a frame with `sandbox="allow-scripts"` only, inside a wrapper page of the server, inside the screen (`AdminDashboardView.tsx`). It has an origin of its own and no network. A link or a `window.open` inside it does nothing. The only channel is a message to the screen, which `dashboardBridge.ts` answers today for one thing: the rows of a data page for analysis.
- The address of a conversation is `#/as/<email>/agents/<instanceId>/clients/<clientId>` (`workspaceRoute.ts`). It holds the email of the accountant. The data pages give a dashboard ids only, by design.
- A conversation is read only inside a view-as session. A session is started by `POST /api/admin/impersonate` (`view_as.start`), is a cookie, so it applies to every tab of the person, and is audited.
- An admin who opens an `#/as/...` address without a session lands on the page of that accountant and presses "view as" there. An admin who views as another accountant and opens it loses the link: the workspace does not know the address and rewrites it.
- Two id-only addresses exist already and are the pattern to follow: the step link (`#/steps/<id>`, `stepLink.ts`, `StepLinkPage.tsx`) and the call link (`#/llm-calls/<id>`).
- The closed-feature rules of the dashboards (CLAUDE.md "Dashboards") say the screen gives a dashboard only rows of a data page, and never another address.

## Goals / Non-Goals

**Goals:**

- One press inside a dashboard ends at the conversation of one client, with no second press (decided by the owner).
- The dashboard still receives nothing but rows of data pages: no address, no name, no email, no "this client exists".
- The frame, its sandbox and both content policies stay exactly as they are.
- A dashboard cannot open tabs by itself, and cannot choose where a tab goes.

**Non-Goals:**

- Names of clients inside a dashboard, or a list of clients drawn by the screen around the dashboard. A dashboard names a client by its id.
- Opening anything other than a client: no step, call, accountant or outside address.
- A session that starts from anything but the client link: the dashboard and its screen never start one.
- A new permission key.

## Decisions

### 1. Two parts: an id-only client link, and a bridge request that opens it

The bridge request carries a client id. The screen opens `<site>/#/clients/<clientId>` in a new tab and does nothing else. The new tab resolves the client with the sign-in of the person.

Alternative considered: the screen asks the server for the accountant and the agent first, then opens `#/as/<email>/...` directly. Rejected: the round trip sits between the press and `window.open`, which is where browsers block popups; the answer of the server would be in the tab that talks to the dashboard; and a person in the account of another accountant would still lose the link.

Alternative considered: loosen the sandbox with `allow-popups` so a plain link works. Rejected: the dashboard would then choose the address, and it cannot build the address of a conversation anyway.

The client link is also useful alone: a client id from a data page, a log or a dashboard table can be pasted after `#/clients/`.

### 2. The request and its reply

In `dashboardBridge.ts`, next to the data request, with the same version number:

- request: `{ type: 'fm-dashboard-open-client', version: 1, id, clientId }`
- reply: `{ type: 'fm-dashboard-open-client-reply', version: 1, id, ok: true }` or `{ ..., ok: false, code }` with `code` one of `bad_parameter` (the id is not a UUID, or the version is wrong) and `no_press`.

The bridge stays pure: a function takes the message and returns either the client id to open or the refusal. `AdminDashboardView.tsx` does the two browser things: it checks the press and opens the tab. The existing check that the message came from the page of the dashboard this screen shows covers this request too.

The reply is the same for a client that exists and one that does not. So a dashboard cannot use the request to test ids.

### 3. "Only after a press" is checked by the screen, not left to the popup blocker

The screen opens the tab only when `navigator.userActivation.isActive` is true. A press inside a frame activates the pages that hold it, so the screen sees a press made inside the dashboard. Opening a tab uses the press up, which gives "one press, at most one tab". When the browser has no `navigator.userActivation`, the screen refuses with `no_press`.

Found while building: the browser reports one "pressed a moment ago" state for the screen and for the pages it holds, and it keeps it for about 5 seconds. So the press that opened the dashboard (a press on the screen) would let a dashboard open a tab when it loads. The screen therefore also listens to its own presses (a press inside the dashboard never reaches these listeners) and refuses with `no_press` for 6 seconds after one (`SCREEN_PRESS_LIFE_MS`). What is left is a press inside the dashboard. The screen also refuses a second request within one second of an opened tab (`OPEN_CLIENT_GAP_MS`), so "one press, one tab" does not depend on the browser alone. Cost: a person who presses a row less than 6 seconds after a press on the screen gets `no_press` once, and the dashboard tells him to press again.

Alternative considered: always call `window.open` and let the browser block what has no press. Rejected: the rule would then depend on the popup setting of each person, and a person who allowed popups for the site would get tabs with no press.

### 4. The tab is opened with `noopener` and `noreferrer`

The screen calls `window.open(address, '_blank', 'noopener,noreferrer')`. The app does not keep a handle to the new tab, and the dashboard never had one. With `noopener` the call returns nothing, so the screen cannot tell that the browser blocked the tab; the reply `ok: true` means "asked for", which is what the spec says.

### 5. The client link page enters the account by itself

A new hash parser (`clientLink.ts`, pure, next to `stepLink.ts`) and a page (`ClientLinkPage.tsx`), mounted in `App.tsx` before the admin panel and before the workspace, for an admin who is not on his own side, as the step link is. It must be mounted also while the person views as an accountant: the workspace would otherwise rewrite the address.

The page asks one new route (decision 6) and then does one of:

- the person already views as the accountant of the client: it moves the hash to `#/as/<email>/agents/<instanceId>/clients/<clientId>`, and the workspace shows the conversation. No request that starts a session is sent;
- the person has no session, or views as another accountant: it calls the existing `api.impersonate(<accountant user id>)`, sets the hash to the workspace address of the client and reloads, exactly as the button of the accountant's page does. Starting a session while another one is open replaces it (`startImpersonation` sets the cookie), so one call serves both cases. While this runs the page shows one line ("entering the account");
- a line and nothing else for "not found", for "no permission" (403 of the route), for a deleted client, and for a start that the server refused or that failed.

After the reload the address is the workspace address, not the client link, so the page cannot start a session twice.

The owner decided that the link enters the account with no press. The first version of this plan had a card with one button here, so that a session starts only from a deliberate press on a control of the app. It was dropped: two presses per client is too slow for the use this change is for, going through a list of clients.

What keeps the automatic start contained:

- it is the same request as the button of the accountant's page, behind the same guard (`view_as.start`), with the same audit and the same idle rules (openspec `admin-impersonation`);
- the client link does nothing but enter and show: it changes no data and sends nothing;
- the workspace shows, as always, whose account is open and the control that leaves it.

The session is started by the client link page, in the new tab. The dashboard and its screen start nothing: the screen only opens a tab (decision 3), and only after a press.

### 6. One new read route, guarded by `view_as.start`

`GET /api/admin/clients/:clientId/link` answers `{ clientId, deleted, accountant: { id, email, name }, agent: { instanceId, agentType } }`, or 404. It returns nothing of the client itself: no name, no phone, no status.

It is guarded by `requirePermission('view_as.start')`. The route answers "which account do I enter for this client", and only a person who may enter accounts can use the answer. That person already sees every accountant and his agents (`view_as.start` requires `screen.accountants`). No new key: the route is a read that serves an existing action, as the other reads behind `see.*` keys do.

Alternative considered: guard by `see.clients`. Rejected: a person with `view_as.start` and without `see.clients` can still enter the account, and the link should take him as far as his permissions go.

The route is under `/admin`, so it needs no row in `viewAsMap.ts`; `tests/adminRoutesGuarded.test.ts` covers its guard.

### 7. The skill

`skills/fiscalmind-dashboards/SKILL.md` gets a second script block, `fmOpenClient(clientId)`, which posts the request and resolves with the reply, and a short section: a list of clients names each client by its id; each row has a real `<button>` whose click handler calls `fmOpenClient` directly (the call must run inside the press); opened from the disk the helper does nothing; a plain link opens nothing. The rule "no personal data" does not change.

`tests/dashboardsSkill.test.ts` takes the first html block as "the script of the live numbers". The new block comes after it, and the test gets a second reader for it and checks that it names the message types of the bridge.

`.claude/skills/fiscalmind-dashboards/SKILL.md` is a copy of the same file. Both are changed together.

### 8. Stored dashboards and the order of the deploy

A dashboard that uses the helper on a platform without this change gets no reply, and nothing opens. So the flow dashboard is changed only after the change is deployed to production. The helper gives up after a short wait, so a dashboard on an older platform does not hang.

## Risks / Trade-offs

- [A dashboard written by another admin turns any press inside it into "enter the account of an accountant"] → The tab is a page of the app itself, on an address the screen built from a client id. It opens only after a press, at most one tab per press. Entering needs `view_as.start` of the person who pressed, is audited with his name, changes no data, and the workspace shows whose account is open. A limited admin without `view_as.start` gets the "no permission" line and no session.
- [Any client link starts a session, also one that somebody sent the person in a chat] → Same containment as above: an address of this app with a client id can only enter an account the person may enter anyway, and show it. It cannot act inside the account.
- [Entering an account changes the session of every tab of the person, also the tab of the dashboard] → This is how view-as works today. The admin routes keep answering during a session, so the open dashboard keeps its numbers and the next press on a row still works. After a reload that tab shows the workspace; the person leaves the account with the usual control. A press on a client of another accountant moves the session there, and a workspace tab that was open on the first accountant shows the new one after its next reload.
- [The press is not seen by the screen in some browser, so nothing opens] → The behavior is part of the HTML standard and works in current Chrome, Edge, Safari and Firefox. `npm run check:dashboard-isolation` gets a case that presses a button inside a pushed dashboard and expects one new tab, and a case with no press that expects none.
- [The person has popups blocked for the site] → A tab opened right after a press is not treated as a popup. If a browser still blocks it, the dashboard cannot know; the skill says to keep the client id visible in the row, so the person can paste it after `#/clients/`.
- [The rule "the screen gives a dashboard only rows of a data page" gets an exception, and exceptions tend to grow] → The rules in CLAUDE.md and `docs/dashboards.md` name exactly this one request and say it returns no data. The non-goals above list what was refused.

## Migration Plan

No migration and no data change. Deploy as usual (sandbox on push, production by `deploy.yml`). Rollback is a revert: stored dashboards that call the helper then open nothing, and everything else in them works.

After production runs the change, push the flow dashboard with the skill (see tasks).
