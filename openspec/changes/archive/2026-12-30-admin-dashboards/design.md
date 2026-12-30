## Context

See `proposal.md` for the reason. What shapes the approach:

- The admin panel is one React app with a fixed table of tabs (`ADMIN_TABS` in `web/src/components/admin/routePaths.ts`). Each tab names the `screen.*` permission that opens it, and the addresses are hashes (`#/fallbacks`).
- Every `/api/admin` route starts with a guard of `src/api/requireAdmin.ts`. The guard reads the person's permissions from the database on every request and writes every changing request to the audit trail (`auditAdminMutation`). `tests/adminRoutesGuarded.test.ts` fails for a route without a guard.
- Every request of the app is authorized by the session cookie `fm_session` (`src/api/auth.ts`), signed with `DASHBOARD_SESSION_SECRET`. No route accepts a key or a token of a person today.
- The data pages for analysis already let Claude Code work for an admin with no key: it opens a tab in the admin's signed-in Chrome and runs `fetch` there (`skills/fiscalmind-analysis-data/SKILL.md`). The answer of a browser tool is short (about 1.5 KB), and a browser tab cannot read a file of the machine.
- The data pages are GET routes under `/api/admin/analysis-data`, each behind one `data.*` key. A reply holds `rows` and `next`, at most 5000 rows. The refusals are `403 no_permission`, `400 bad_parameter` and `503 too_slow`. The list route (`GET /api/admin/analysis-data`) returns the pages the person may read, with their filters.
- `express.json()` is the only body parser (limit 100 KB). There is no multipart parser.
- The app already serves one HTML that it does not trust: the HTML copy of a download step (`src/api/fetchEvidenceAdmin.ts`), with the header `Content-Security-Policy: sandbox; default-src 'none'; ...`.
- The page of a person gives a permission by a press on its place in a sample of the app with fictional data (`web/src/sample/`). The sample never touches the network: a GET is answered from fixtures.
- The next migration number is 120.

## Goals / Non-Goals

**Goals:**

- A dashboard pushed by a limited admin cannot do anything in the name of the full admin who opens it.
- No lasting secret on the machine of an admin.
- The file goes from the disk to the server as it is. It does not pass through the model, so a large file costs nothing and cannot be damaged on the way.
- The four permissions work like every other permission: guard on the route, `can(key)` on the screen, a place in the sample.
- Live numbers without a new route and without a hole in the isolation: the dashboard gets rows of the data pages for analysis and nothing else, by the permissions of the viewer.
- The owner's rule for the live numbers: they are read when the dashboard is loaded, never periodically. The screen keeps the rule, not the good will of the file.

**Non-Goals:**

- Numbers that update while a dashboard is open (a timer, a live stream). The owner chose a read at load only.
- Live data other than the data pages for analysis (names, messages, a screen of the admin panel). A dashboard that needs a number the data pages do not hold needs a new data page first, by the rules of `analysis-data`.
- Showing a viewer the numbers by the permissions of the creator. The viewer's own `data.*` rows decide.
- Building or changing a dashboard inside the admin panel (an editor, a file picker). The file is made on the admin's machine.
- Old versions of a dashboard. A replace keeps no copy of the file before it.
- Permissions per dashboard (this person sees that dashboard only), and "edit only my own". The four permissions cover all dashboards.
- A check of what a dashboard says. The platform cannot know if a number in a file is true or if a text in it is personal data.

## Decisions

### 1. A dashboard is a row of a new table

`dashboards` (migration `120_dashboards.sql`):

- `id uuid` primary key;
- `name text NOT NULL`, `description text`;
- `html text NOT NULL`, `size_bytes integer NOT NULL`;
- `created_by uuid REFERENCES users(id) ON DELETE SET NULL`, `created_by_label text NOT NULL` (the name or the email of the creator at the time of the push, so the card still names him after his account is removed);
- `updated_by uuid REFERENCES users(id) ON DELETE SET NULL`;
- `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`.

The list query never selects `html`. Queries live in `src/db/queries/dashboards.ts`.

Alternative: the blob storage that holds the client files. Rejected: a dashboard is small (2 MB at most), there are few of them, and a row is deleted, backed up and tested with the rest of the database with no extra code.

A delete removes the row. Alternative: mark it deleted and keep it. Rejected for now: nobody asked for a way to restore, and the audit trail names who deleted what.

### 2. The name and the description come from the file

The server reads `<title>` and `<meta name="description" content="...">` from the pushed file (`src/dashboards/readHead.ts`, one pure function, with the HTML entities of a title decoded). No name is sent next to the file.

Why: the push is then one request with one body, with no JSON around the HTML and no Hebrew text in an address or a header, where a shell on Windows damages it. The file on the admin's disk is the whole dashboard.

Alternative: `?name=` in the address, or a JSON body `{ name, html }`. Rejected: the first needs URL encoding of Hebrew by the model, the second needs the model or a script to put a whole HTML file inside a JSON string.

### 3. The page is isolated by three layers

A dashboard is written by one admin and opened by another, maybe the full admin. On the app's own origin its script could call every admin route with the viewer's cookie. So:

1. **The stored page is served with a sandbox header.** `GET /api/admin/dashboards/:id/page` answers with
   `Content-Security-Policy: sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`,
   `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: private, no-store`.
   `sandbox` without `allow-same-origin` gives the page an origin of its own, so it has no cookie and no storage of the app. `default-src 'none'` stops every request. Inline scripts and styles run; `eval` does not.
2. **The page route answers a frame only.** It serves the HTML only when the request header `Sec-Fetch-Dest` is `iframe`. Any other request (a tab opened on the address) is redirected to `/#/dashboards/<id>`. A page script cannot set this header. So the HTML never runs as a top page, where a sandboxed page may still move itself to another site.
3. **The screen shows the page through a wrapper frame.** `GET /api/admin/dashboards/:id/frame` returns a fixed page of a few lines, with no script, that holds one `<iframe sandbox="allow-scripts" src=".../page">` in its full size. Its header is `Content-Security-Policy: default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'`. The `frame-src 'self'` of the wrapper is what stops the dashboard from moving its own frame to another site: a browser checks every navigation of a frame against the `frame-src` of the page that holds it. The React screen puts the wrapper in its own `<iframe>`.

Why the wrapper and not `frame-src` on the app itself: the app has no content security policy today, and it opens frames of Google (the file picker) and runs inside monday. A policy on the app is a wider change with its own risks.

The frame has a fixed height (the window minus the header), with its own scroll. The React screen listens to one kind of message of the frame only, the data request of decision 11, and to nothing else.

A browser test (headless Playwright, as `tests/checkPermissionSample.ts` does) proves the layers on a dashboard that tries each thing: read `document.cookie`, `fetch('/api/admin/people')`, load a script from another address, set `location` to another site, `window.top.location = ...`, open a window, and each wrong data request of decision 11.

### 4. The push uses a short ticket, not a key

The two existing ways do not fit alone:

- Through the Chrome tab only: the tab cannot read the file from the disk, so the model would have to type the whole HTML again inside a script. Slow, costly and easy to damage.
- A lasting personal key: it works without a browser, but it is a new kind of secret on every admin's machine, with a screen to make it, to list it and to cancel it.

So: Claude Code asks for a ticket in the signed-in tab (`POST /api/admin/dashboards/push-ticket`, one short answer), then sends the file with `curl` and the header `Authorization: Bearer <ticket>`.

The ticket is `dp1.<userId>.<expiresAtMs>.<hmac>`. The signature is an HMAC with the session secret over `dashboard-push|<userId>|<expiresAtMs>`. The fixed word inside the signed text makes a ticket useless as a session cookie, and a session cookie useless as a ticket. It lives 10 minutes. Nothing is stored for it (`src/dashboards/pushTicket.ts`: `makePushTicket`, `readPushTicket`).

A ticket holds no permission. The guard of the push routes (`requirePushTicket('<key>')`, `src/api/dashboardPush.ts`) checks the signature and the time, then loads the person's access with `loadAdminAccess(userId)`, as the cookie guards do, and checks the key. So a permission that was taken away stops the push at once, and a person who is no longer an admin holds a dead ticket.

The ticket can be used more than once in its 10 minutes. This is wanted: a push that is refused for a missing title is sent again with the same ticket.

The ticket route is guarded by `requirePermission('dashboards.create', 'dashboards.edit')`. It goes by the real signed-in person, also while he views as an accountant.

### 5. The routes

Behind the session cookie, in `src/api/router.ts` (handlers in `src/api/dashboardsAdmin.ts`):

| Route | Guard | What it does |
| --- | --- | --- |
| `GET /admin/dashboards` | `screen.dashboards` | The cards: id, name, description, dates, creator. No HTML. |
| `GET /admin/dashboards/:id` | `screen.dashboards` | The same fields of one dashboard. |
| `GET /admin/dashboards/:id/frame` | `screen.dashboards` | The wrapper page of decision 3. |
| `GET /admin/dashboards/:id/page` | `screen.dashboards` | The stored HTML, with the headers of decision 3. |
| `DELETE /admin/dashboards/:id` | `dashboards.delete` | Removes the dashboard. |
| `POST /admin/dashboards/push-ticket` | `dashboards.create` or `dashboards.edit` | Returns `{ ticket, expiresAt, pushAddress }`. |

Behind the ticket, a router of its own (`dashboardPushRouter`) mounted at `/api/dashboard-push` before `requireAuth`, as `/monday` is:

| Route | Key | What it does |
| --- | --- | --- |
| `POST /dashboard-push` | `dashboards.create` | Stores the body as a new dashboard. Returns `{ id, name, address }`. |
| `PUT /dashboard-push/:id` | `dashboards.edit` | Replaces the file. Returns the same. |
| `GET /dashboard-push/:id` | `dashboards.edit` | Returns the stored HTML as a download. |

The two routes that take a file read the body with `express.text({ type: 'text/html', limit: '2mb' })` on the route itself.

Refusals, each a JSON `{ error, code }`:

- `401 bad_ticket`: no ticket, a broken one or an old one;
- `403 no_permission`: the existing reply (`NO_PERMISSION_ERROR`);
- `400 not_html`: the content type is not `text/html`, or the body is empty;
- `400 no_title`: no `<title>`, an empty one, or one longer than 120 characters;
- `413 too_large`: more than 2 MB;
- `404 not_found`: no dashboard with this id.

The push routes are outside `/admin`, so `tests/adminRoutesGuarded.test.ts` does not see them. A new test reads `src/api/dashboardPush.ts` as text and fails for a route that does not start with `requirePushTicket('<an action key of the list>')`.

### 6. The permissions

In `src/api/permissions/catalog.ts`:

- `screen.dashboards`: group `screen`, card `screens`, needs nothing;
- `dashboards.create`, `dashboards.edit`, `dashboards.delete`: group `action`, a new card `act_dashboards`, each needs `screen.dashboards`.

The Hebrew line of `screen.dashboards` says that the person sees whatever the creators put in the dashboards, because a dashboard can hold numbers of a screen he has no permission for. The Hebrew line of `dashboards.create` says that the dashboard is shown to every person who holds the screen.

`viewAsMap.ts` gets no row: these are admin routes, not requests of a workspace.

### 7. The web screens

- `ADMIN_TABS` gains `{ tab: 'dashboards', permission: 'screen.dashboards' }`, right after `overview`. `AdminRoute` gains `{ screen: 'dashboards' }` and `{ screen: 'dashboard'; id: string }`; `tabOf` maps `dashboard` to `dashboards`. Addresses: `#/dashboards`, `#/dashboards/<id>`.
- `AdminDashboards.tsx`: the cards, in the card layout of the other admin screens (Hebrew, right to left, full width). The control that copies the request for a new dashboard sits in `<Gate permission="dashboards.create">`.
- `AdminDashboardView.tsx`: the header (name, dates, creator, back), the copy control in `<Gate permission="dashboards.edit">`, the delete control in `<Gate permission="dashboards.delete">` with an in-app confirm modal (never `window.confirm`), and the frame.
- The copied lines follow the checks screen of the model testing tab: one line that names the skill and the address, no credential.

### 8. The sample of the app

- `web/src/sample/fixtures/dashboards.ts`: three fictional dashboards for `GET /admin/dashboards` and `GET /admin/dashboards/:id`, with invented names of people.
- In the sample the frame cannot ask the server for the page. `AdminDashboardView` reads `useSample()`: in the sample it gives the frame a fixed fictional page through `srcDoc` (still `sandbox="allow-scripts"`), built in the fixture file.
- `web/src/sample/drawn/dashboards.ts`: `screen.dashboards` and `dashboards.create` at `#/dashboards`; `dashboards.edit` and `dashboards.delete` at `#/dashboards/<the id of the first fixture>`. The group is added to `DRAWN_GROUPS`.

The change `visual-permissions` is still open (one task left). This change builds on its code as it is on `master`, and changes none of its requirements.

### 9. The audit

`requirePushTicket` sets `req.realUserId` and calls `auditAdminMutation`, so the push routes are audited by the same code as the admin routes. `KNOWN_ROUTES` gains `admin.dashboard_created`, `admin.dashboard_replaced` and `admin.dashboard_deleted` (all `info`). The handlers name the dashboard as the target (`res.locals.auditTarget`) and add the name and the size (`res.locals.auditDetail`).

`auditAdminMutation` writes `req.body` to the audit row. On the push routes the body is the whole HTML. So the handler takes the HTML into a local value and sets `req.body` to `{}` before it answers. A test reads the audit row of a push and fails when it holds the HTML.

### 10. The skill and the docs

`skills/fiscalmind-dashboards/SKILL.md`, in the same format as the analysis skill:

- what a dashboard file must be (one file, its scripts and styles inside, a `<title>`, no network, no `eval`);
- the piece of script of decision 11 (`fmData`), to paste into the file as it is, and how to page through `next`;
- read the numbers once at load, set no timer, and show "no permission for these numbers" in a part whose data page was refused;
- the names of the data pages and of the columns come from the list `GET /api/admin/analysis-data`, read in the signed-in tab as the analysis skill says;
- no personal data in a dashboard;
- the steps: get the ticket in the signed-in tab, send the file with `curl` (`curl.exe` on Windows), read the reply, tell the person the address;
- to change a dashboard: read the cards in the tab to find the id, fetch the file, change it, send it with `PUT`;
- the refusal codes of decision 5 and what to do for each;
- to try a dashboard before the push: the file opened from the disk has no screen around it, so `fmData` answers there from a small sample of rows that the file holds for this case only.

`scripts/packSkill.mjs` packs both skills, one zip each. `tests/dashboardsSkill.test.ts` fails when the skill names an address or a code the server does not have, as `tests/analysisDataSkill.test.ts` does, and when the message names of the piece of script are not the ones of `dashboardBridge.ts`.

`docs/dashboards.md` explains the feature and how to give a person the skill. `CLAUDE.md` gets a short "Dashboards" section with the rules of this design that a later change must keep (the three layers, no lasting key, the file never in the audit row).

### 11. Live numbers: the screen answers the data requests of the dashboard

The page of a dashboard has no network (decision 3). So it asks the one thing that can read for it: the React screen, which runs with the viewer's sign-in.

**The messages.** The dashboard sends to the top window:

`{ type: 'fm-dashboard-data', version: 1, id, page, filters }`

`page` is the name of a data page (`llm-calls`). `filters` may hold `accountantId`, `agentInstanceId`, `clientId`, `from`, `to`, `limit`, `after`. The screen answers to the window that asked:

`{ type: 'fm-dashboard-data-reply', id, ok: true, rows, next }` or `{ ..., ok: false, code }`

with `code` one of `no_permission`, `bad_parameter` (with `parameter`), `too_slow`, `unknown_page`, `limit_reached`, `failed`.

**The code.** `web/src/components/admin/dashboardBridge.ts` holds the rules with no browser or React import, so a unit test can load it: check a request, build the address, keep the replies of this opening, count the reads. `AdminDashboardView.tsx` only wires it to `window.addEventListener('message')` and to the client call.

**What the screen checks before it reads:**

- The message came from the frame of this dashboard: `event.source` is the inner window of the wrapper (`wrapper.contentWindow.frames[0]`; the wrapper is on the app's own origin, so the screen may look at it). The origin of the dashboard is opaque (`"null"`), so the origin is not a check.
- `page` matches `^[a-z][a-z-]*$` and is a name of the list the server returned for this person (`GET /api/admin/analysis-data`, read once per opening and only when the dashboard asks for data). Anything else is `unknown_page`, with no request to the server.
- The address is built by the screen: `/api/admin/analysis-data/<page>?` and a `URLSearchParams` of the seven known filter names, each a short text. A dashboard never gives an address, a method or a header. The request is always a GET.

The server stays the judge: a page the person may not read answers `403 no_permission`, and the screen passes the code on. The list check only saves a request and blocks a made-up name.

**Read at load only.** The bridge object lives as long as one mounting of the dashboard screen. It keeps every reply by its question (`page` and the sorted filters). The same question again gets the kept reply (or waits for the one in flight), and no request is sent. So a timer in the file changes nothing: new numbers come only with a new mounting, which is a refresh of the page or opening the dashboard again. Nothing is kept in `localStorage`.

Alternative: only tell the skill "set no timer". Rejected: the owner's rule would then hold only for well-written files.

**The load on the server.** At most 200 replies per opening (a month of calls is a few replies of 5000 rows), sent one at a time. After that `limit_reached`. The data pages already stop a request that runs too long.

**The time line.** When the first reply arrives, the screen shows above the frame "the numbers were read at <time>".

**The piece of script for the file** (in the skill, about 20 lines): `fmData(page, filters)` returns a promise of `{ rows, next }` and rejects with the code. It posts to `window.top` and matches the reply by `id`.

Why messages to the top window and not a script in the wrapper: the wrapper has no script on purpose, so the app's origin never runs code next to a dashboard.

Why the viewer's permissions: a `data.*` row is the owner's decision about one person. A dashboard must not become a way around it. The cost is that one dashboard shows different parts to different people.

**The sample of the app.** The fictional page of the sample asks for nothing, so the sample sends no data request.

## Risks / Trade-offs

- [A person who may create or edit can put a false number or a misleading text in front of the other admins.] → The permission is for people the owner trusts. Every push is in the audit trail with the person. The card names the original creator.
- [A dashboard can hold personal data that its creator may see, and a viewer who holds only `screen.dashboards` then sees it.] → The platform cannot check the content. The skill forbids it, and the Hebrew line of the permission tells the owner. The data pages for analysis, which the skill sends Claude Code to, hold no personal data.
- [The ticket passes through the model and the shell command.] → It lives 10 minutes, opens three routes only and gives nothing the person does not already hold.
- [The isolation depends on browser behavior: `Sec-Fetch-Dest`, `frame-src` on frame navigation, the sandbox.] → All three are in current Chrome, Edge, Firefox and Safari. The browser test of decision 3 proves them on the build, and a browser that sends no `Sec-Fetch-Dest` gets the redirect, not the page.
- [`script-src 'unsafe-inline'` with no `eval` breaks a chart library that builds code from text.] → The skill says so and names the way to check: open the file from the disk first, then look at the dashboard after the push.
- [A replace or a delete cannot be undone.] → The delete asks to confirm. The admin who built the file usually still has it. Old versions are a later change if this hurts.
- [A dashboard that holds its own numbers goes stale without notice.] → The card and the screen show the date of the last change, and the skill tells Claude Code to read live numbers in place of writing numbers into the file.
- [A dashboard left open shows old live numbers.] → This is the owner's choice. The screen shows the time the numbers were read, and a refresh reads them again.
- [A dashboard written by one admin gets rows that only the viewer may read.] → The page has no network and cannot move its frame to another site (decision 3), so it has nowhere to send them. The rows are the data pages for analysis: no name, no text, no secret.
- [One dashboard shows a full chart to one person and "no permission" to another.] → Wanted. The skill makes each part say so in plain words, and the Hebrew text of the `data.*` rows on the page of a person says they open the live numbers of the dashboards.
- [A heavy dashboard loads the small production server on every opening.] → One request at a time, 200 replies at most, and the time limit of the data pages. The skill tells Claude Code to always send dates.
- [The message protocol is a contract with stored files: a change breaks old dashboards.] → The message carries `version: 1`. A later change adds a version and keeps the old one.
- [2 MB in a `text` column, read on every open.] → Few dashboards and few admins. The list never reads the column.

## Migration Plan

1. Merge and push: the sandbox deploys and runs migration 120. The new tab is seen by full admins only, because no limited admin holds the new rows.
2. Check on the sandbox: push a dashboard with the skill, open it, replace it, delete it.
3. Run the production deploy.

Rollback: revert the code. The table can stay; nothing else reads it. A later migration can drop it.

## Notes from the build

- Found while building: `web/src/components/AdminDashboard.tsx` already exists (it is the shell of the admin panel), so the screen of one dashboard is `web/src/components/admin/AdminDashboardView.tsx`.
- Found while building: with one more tab the tab row of the admin panel was wider than its 1100px width, and the last tab was cut in a 1400px window. The tabs of the admin panel are a little tighter now (`.admin-main > .client-tabs` in `web/src/styles.css`), and `npm run check:dashboard-isolation` fails when a tab is cut.
- Found while building: the browser reports a request that the rules of the page stop (`csp`) before it is sent. The browser check counts such a request apart: it never left the browser.

## Open Questions

- The Hebrew name of the tab. The first tab of the admin panel is already named "דשבורד" (the platform numbers), and the new tab would be "דשבורדים" next to it. The owner may prefer another name for one of the two. It is one text in `web/src/i18n.tsx` and changes nothing else. **Answered by the owner on 2026-12-30: both names stay as they are.**
