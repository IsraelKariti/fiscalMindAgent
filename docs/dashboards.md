# The dashboards

openspec `admin-dashboards`. The admin panel has a tab `#/dashboards`. Each
card there is one dashboard. A dashboard is **one HTML file** that an admin
builds with Claude Code on his own machine and pushes to the platform. The
file is data: it is a row of the table `dashboards` (migration 120), not part
of the code of the platform, and no deploy is needed for a new one.

## What a dashboard is

- One HTML file, at most 2 MB. Its scripts, styles and pictures are inside it.
- Its name is the `<title>` of the file (1 to 120 characters). Its description
  is `<meta name="description">`. To rename a dashboard, push the file again
  with another title (`src/dashboards/readHead.ts`).
- The table keeps the file, its size, the two dates, who changed it last and
  the original creator. The creator is kept twice: as an id (`created_by`,
  empty after the person is deleted) and as a text (`created_by_label`), so the
  card names him even after he is gone.
- A replace keeps no copy of the old file.

## The two permissions

| Key | What it allows |
| --- | --- |
| `screen.dashboards` | The tab, the cards, and opening every dashboard, whoever created it. |
| `dashboards.create` | Pushing a new dashboard. Replacing the file of a dashboard the person created, and deleting it. Fetching the stored file of every dashboard. |

`dashboards.create` needs `screen.dashboards`. The owner gives the two on the
page of a person (`#/permissions/<userId>`), by a press on the tab and on the
copy control in the sample of the app. A full admin needs neither.

### Who may change a dashboard

A person changes only a dashboard he created (openspec `dashboards-own-only`):

- its creator (`dashboards.created_by`), while he holds `dashboards.create`,
  replaces its file and deletes it;
- a full admin replaces and deletes every dashboard. The creator stays the
  creator after a full admin replaced the file;
- nobody else. No permission lets a limited admin change the dashboard of
  another person. A dashboard whose creator's account was removed has no
  creator, so only a full admin changes it.

The rule is one function, `mayChangeDashboard`
(`src/dashboards/mayChangeDashboard.ts`). The replace route, the delete route
and the card reply all ask it. The card reply carries the answer for the person
who is looking as `canChange`, and the screen of a dashboard shows the change
control and the delete button only when it is true.

A person who is refused can still fetch the file and push it as a new
dashboard of his own: he sees every dashboard anyway.

There is no permission per dashboard for reading: a person with
`screen.dashboards` opens all of them. So a dashboard never holds personal
data (the skill says so).

## The isolation: three layers

A dashboard is a file one admin wrote and another admin opens while he is
signed in. It must not be able to act as the admin who looks at it. Three
layers keep it closed, and `npm run check:dashboard-isolation` proves them in
a real browser.

1. **The page of the dashboard is sandboxed by its own headers**
   (`DASHBOARD_PAGE_CSP` in `src/api/dashboardsAdmin.ts`):
   `sandbox allow-scripts` gives it an origin of its own, with no cookie and no
   storage, no popup, no form and no way to move the top window.
   `default-src 'none'` stops every request: no `fetch`, no script, style, font
   or picture from an address. Inline scripts and styles run; `eval` does not.
2. **The file is served to a frame only.** `GET .../<id>/page` answers with the
   file only when the browser says the request is for a frame
   (`Sec-Fetch-Dest: iframe`, which a script cannot set). Anything else, such
   as a tab opened on the address, is sent to the screen `#/dashboards/<id>`.
   So the file never runs as a top page.
3. **A fixed wrapper page holds the frame.** The screen puts
   `GET .../<id>/frame` in its frame. That page is the same for every
   dashboard: one `<iframe sandbox="allow-scripts" src="page">`, with
   `frame-src 'self'`. So a dashboard that sends its own frame to another site
   is stopped by the browser.

The dashboard gets two things of the screen around it, and both are messages:
the rows of a data page ("Live numbers"), and a tab on the conversation of a
client ("Opening a conversation"). Neither needed a change of the headers or of
the `sandbox`: the dashboard itself still opens nothing and reaches no address.
The screen does the work, with the session of the person who is looking.

## Live numbers

A dashboard does not hold its numbers. When it loads, it asks **the screen
around it** for rows of a data page for analysis (`docs/analysis-data.md`).
The screen reads them from `GET /api/admin/analysis-data/<page>` with the
session of **the person who is looking**, and hands the rows to the dashboard.
So two people can see different parts of the same dashboard: a part whose data
page the viewer may not read gets `no_permission`, and the dashboard writes one
line there.

The code is `web/src/components/admin/dashboardBridge.ts` (no browser import;
`tests/dashboardBridge.test.ts`), wired in
`web/src/components/admin/AdminDashboardView.tsx`.

- The dashboard sends to `window.top`:
  `{ type: 'fm-dashboard-data', version: 1, id, page, filters }`.
- The screen answers the window of the dashboard only:
  `{ type: 'fm-dashboard-data-reply', version: 1, id, ok: true, rows, next }`,
  or `{ ..., ok: false, code }`.
- `page` is one of the names of `DATA_PAGE_NAMES`, a fixed list that a test
  keeps equal to the pages of the server. Anything else (an address, a path
  with `..`) is `unknown_page`, and nothing is read.
- `filters` are the seven of the data pages: `accountantId`,
  `agentInstanceId`, `clientId`, `from`, `to`, `limit`, `after`. Another name
  is dropped. The request is always a GET.
- The codes: `no_permission`, `bad_parameter`, `too_slow`, `unknown_page`,
  `limit_reached` (more than 200 reads in one opening), `failed`.
- A message is answered only when it comes from the page inside the wrapper of
  the frame of this screen. Another frame, or the top page itself, gets no
  reply.

### The rule: read at load only

The numbers of an open dashboard never change by themselves. The screen keeps
every answer by its question for as long as the dashboard is open, so a
dashboard that asks the same question again gets the same rows and the server
is not asked again. A refresh of the page, or opening the dashboard again,
reads the numbers again. The screen shows when they were read. The skill tells
Claude Code to set no timer.

## Opening a conversation

A dashboard can show a list of clients by their ids, and lead the person to
the conversation with one of them. A link inside a dashboard opens nothing, and
the address of a conversation holds the email of the accountant, which a
dashboard never gets. So the dashboard **asks the screen** to open the
conversation, with the client id and nothing else.

The rules are in `dashboardBridge.ts` (`openClientRequest`,
`mayOpenClientNow`, `openClientReply`; `tests/dashboardBridge.test.ts`), wired
in the same message handler of `AdminDashboardView.tsx`.

- The dashboard sends to `window.top`:
  `{ type: 'fm-dashboard-open-client', version: 1, id, clientId }`.
- The screen answers the window of the dashboard only:
  `{ type: 'fm-dashboard-open-client-reply', version: 1, id, ok: true }`, or
  `{ ..., ok: false, code }`.
- `clientId` is the id of a client and nothing else. An address, a path, a
  text or another version is `bad_parameter`, and nothing opens. The dashboard
  cannot name an address, a screen or another target.
- The screen builds the address itself: the client link
  `<site>/#/clients/<clientId>` (`web/src/components/clientLink.ts`), opened
  with `window.open(address, '_blank', 'noopener,noreferrer')`. The new tab
  and the screen hold no handle to each other.
- **Only right after a press inside the dashboard.** The screen opens the tab
  only when the browser says the person pressed a moment ago
  (`navigator.userActivation.isActive`), and he did not press on the screen
  itself in the last 6 seconds (`SCREEN_PRESS_LIFE_MS`). The screen hears its
  own presses and never those inside the dashboard, so what is left is a press
  inside the dashboard. The press that opened the dashboard counts as a press
  on the screen: a dashboard cannot open a tab when it loads. A browser that
  cannot say whether the person pressed opens nothing. Otherwise the code is
  `no_press`.
- **One press, at most one tab.** Opening a tab uses the press up in the
  browser, and the screen also refuses a second request within one second
  (`OPEN_CLIENT_GAP_MS`) with `no_press`.
- **No data goes back.** The reply says only that the tab was asked for, or the
  code. The screen never asks the server about the client, so the reply is the
  same for a client that exists and for one that does not. The dashboard learns
  no name, no email and no address.

What the person sees in the new tab is decided there, by his own permissions:
the client link enters the account of the accountant of that client by itself
for a person who holds `view_as.start`, and shows one line to anyone else
(`docs/agents.md`, "The client link"). A press in a dashboard that another
admin wrote can therefore move the person into the account of an accountant,
in all his tabs. The skill tells Claude Code to open a conversation only from a
button whose words say so.

## The routes

Behind the sign-in of the app (`src/api/router.ts`, handlers in
`src/api/dashboardsAdmin.ts`):

| Route | Guard | What it does |
| --- | --- | --- |
| `GET /api/admin/dashboards` | `screen.dashboards` | The cards, the one that changed last first. No file. |
| `GET /api/admin/dashboards/:id` | `screen.dashboards` | One card. No file. |
| `GET /api/admin/dashboards/:id/frame` | `screen.dashboards` | The fixed wrapper page. |
| `GET /api/admin/dashboards/:id/page` | `screen.dashboards` | The file, for a frame only. |
| `DELETE /api/admin/dashboards/:id` | `dashboards.create`, and the creator or a full admin | Deletes the dashboard. Anyone else gets `403 not_creator`. |
| `POST /api/admin/dashboards/push-ticket` | `dashboards.create` | Gives a push ticket. |

With a push ticket, and no cookie (`src/api/dashboardPush.ts`, mounted at
`/api/dashboard-push` before the sign-in check):

| Route | Permission of the ticket's person | What it does |
| --- | --- | --- |
| `POST /api/dashboard-push` | `dashboards.create` | Stores a new dashboard. The body is the file, `Content-Type: text/html`. Replies `201` with `id`, `name`, `address`. |
| `PUT /api/dashboard-push/:id` | `dashboards.create`, and the creator or a full admin | Replaces the file. The creator and the creation date stay. Anyone else gets `403 not_creator`. |
| `GET /api/dashboard-push/:id` | `dashboards.create` | Returns the stored file of any dashboard, to change it or to copy it. |

### The push ticket

Claude Code on the admin's machine has no cookie of the site, and must never
be given a lasting key. So the admin's signed-in Chrome asks for a ticket, and
Claude Code sends the file with it (`src/dashboards/pushTicket.ts`).

- The ticket is `dp1.<userId>.<expiresAtMs>.<signature>`, signed with the
  session secret. It works for 10 minutes. Nothing is stored for it.
- It names the person and nothing else. **It carries no permission**: every
  push reads the person's permissions again, so a permission that was taken
  away stops the next push.
- It works only on the three push routes. It is not a session.

### The refusals of the push routes

Each is JSON with a `code` (`PUSH_REFUSALS`):

- `401 bad_ticket`: no ticket, a broken one, or one older than 10 minutes.
- `403 no_permission`: the person does not hold `dashboards.create`.
- `403 not_creator`: a replace of a dashboard another person created. Only its
  creator and a full admin can change it. The delete route answers the same
  code.
- `400 not_html`: the body is not sent as `text/html`.
- `400 no_title`: no `<title>`, an empty one, or one longer than 120 characters.
- `413 too_large`: the file is larger than 2 MB.
- `404 not_found`: no dashboard has this id.

### The audit

A new dashboard, a replace, a delete and a given ticket each write an audit
row (`admin.dashboard_created`, `admin.dashboard_replaced`,
`admin.dashboard_deleted`, `admin.dashboard_push_ticket_given`). The file is
never in the row. A push that the server refuses for a person with a valid
ticket is written too, with its refusal. A replace or a delete that is refused
with `not_creator` is written with the id and the name of the dashboard and
the refusal in the detail of the row (a refused request has its route as the
target).

## Giving a person the skill

The skill `skills/fiscalmind-dashboards/` teaches Claude Code to build the
file, to read live numbers in it and to push it. It is one `SKILL.md` in the
open Agent Skills format, with no script file, no key and no column names.
`tests/dashboardsSkill.test.ts` keeps it in step with the routes, the refusal
codes and the messages of the screen.

**The skill gives no access by itself.** The access is the person's sign-in
and his permissions.

1. Switch on his permissions on his page: `screen.dashboards` and
   `dashboards.create`. For live numbers he also needs the
   `data.*` rows of the data pages he will use.
2. Run `npm run pack:skill`. It writes `dist/fiscalmind-dashboards.zip`, with
   the folder at the top level of the zip.
3. Send him the zip. In Claude Code he unzips it into `~/.claude/skills/`, so
   the file is `~/.claude/skills/fiscalmind-dashboards/SKILL.md`.
4. He needs the Claude in Chrome extension, and Chrome signed in to
   `https://agent.fiscalmind.app`.
5. He presses the copy control above the cards (or above a dashboard, to
   change it) and pastes the line into Claude Code, with what he wants to see.

## Changing this feature

- A new route of the dashboards gets its guard in `router.ts`
  (`tests/adminRoutesGuarded.test.ts`) or `requirePushTicket`
  (`tests/dashboardPushGuarded.test.ts`).
- A change of an address, a limit, a refusal code or a message of the screen
  also changes `skills/fiscalmind-dashboards/SKILL.md`; its test fails until
  it does.
- A new data page for analysis is added to `DATA_PAGE_NAMES`;
  `tests/dashboardBridge.test.ts` fails until it is.
- A change of the headers of the page or of the wrapper is checked with
  `npm run check:dashboard-isolation` (it needs the local stack running).
- The screen gives a dashboard two things only: rows of a data page, and a tab
  on the client link of a client id after a press. A new request of a
  dashboard is a change of the spec `admin-dashboards`, never a quiet addition
  to the message handler. The open request never gets a second target (an
  address, another screen) and never returns data; the same check proves it in
  a real browser.
- The fictional dashboards of the sample of the app are
  `web/src/sample/fixtures/dashboards.ts`; the places of the two permissions
  there are `web/src/sample/drawn/dashboards.ts`. Two of the fictional
  dashboards are shown as the person's own, with the change control and the
  delete button; the third is of another creator and shows neither.
