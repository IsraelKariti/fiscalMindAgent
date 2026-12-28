## Context

See `proposal.md` for the motivation. The base is the change `admin-viewer-permissions` (built, on the sandbox, not on production):

- A person's admin level is two booleans on `users`: `is_admin` (full) and `is_admin_viewer` (read-only), read by `adminLevelOf` (`src/api/adminLevel.ts`).
- One pure rule, `adminViewerMayRequest(method, path)` (`src/api/adminViewerAccess.ts`), says what a read-only admin may send: every GET except four, and the start and stop of "view as". It is applied in `requireAdmin` (every `/admin` route) and in `adminViewerGate` (workspace and account routes under "view as").
- `requireAuth` reads the real user on every request under a "view as" cookie and ends the session when his level is none.
- The screens read one flag, `useViewer().viewOnly`, in about 30 components. Each place already marks one control that changes data.
- `tests/adminRoutesGuarded.test.ts` reads `router.ts` as text and fails for an `/admin` route without `requireAdmin`.

A scan of the routes gives the size: 64 admin GETs and 50 admin routes that change something (`src/api/router.ts`), and 22 workspace and account routes that change something (`src/api/workspace.ts`, `src/api/account.ts`, `src/agents/declarationOfCapital/router.ts`, `src/agents/shared/clientSourcesRoutes.ts`).

## Goals / Non-Goals

**Goals:**
- One list of permissions in one file, used by the server, the screens and the tests.
- Every route is tied to a permission in a way a test can check, so a new route cannot be open by mistake.
- The work already done is reused: the places that read `viewOnly` are the places that now ask for a permission.
- A read-only admin of today keeps exactly what he has.

**Non-Goals:**
- Permissions per accountant ("may view as accountant A only"). The rows apply to every accountant.
- Changes to staff viewers (`viewerAccess.ts`) and to an accountant's own workspace.
- A permission that lets a limited admin change permissions.
- Groups or roles that people share. The access level switch of the page replaces the rows; nothing is stored but the rows.

## Decisions

### 1. The catalog is one pure file

`src/api/permissions/catalog.ts` holds the list: for each row `key`, `group` (`screen`, `view_as`, `see`, `workspace`, `action`), `section` (the card the row is shown in on the person's page), `requires` (the keys it depends on: a list, because `see.client_dashboard` needs two), `nameHe` and `doesHe`. It imports nothing. The web app does not import the file: it reads the list through `GET /api/admin/permissions/catalog` (guard `screen.permissions`), so the page always shows the rows of the server it talks to and the two sides cannot drift. The rule of the switches on the page is a small pure file of the web app (`admin/permissionSwitches.ts`), and a test runs it against `closeUnder` and `brokenRequires` on the real list. The Hebrew texts live in the catalog and not in `i18n.tsx`, so one row is one place.

Pure helpers in the same folder: `closeUnder(keys)` (adds what each key requires, and what those require), `brokenRequires(keys)` (the keys whose requirement is missing: the server refuses the save), `PRESET_SEES_EVERYTHING` (every `screen.*` key, `view_as.start` and every `see.*` key).

*Alternative*: keys in the database. Refused: a row must match code (a route, a control), so a key the code does not know is useless, and a list in code is checked by the compiler and the tests.

### 2. Storage: one table of rows, and `is_admin_viewer` goes

Migration 117:

```sql
CREATE TABLE user_permissions (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission text NOT NULL,
  granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, permission)
);
INSERT INTO user_permissions (user_id, permission)
  SELECT u.id, p FROM users u, unnest(ARRAY[ ...the preset keys... ]) p WHERE u.is_admin_viewer;
ALTER TABLE users DROP CONSTRAINT users_one_admin_level;
ALTER TABLE users DROP COLUMN is_admin_viewer;
```

The admin level is derived: `full` when `is_admin`, `limited` when the person has at least one row, else `none`. A person is made a full admin by `is_admin = true` and his rows are deleted in the same transaction, so he is never both.

*Alternative*: a `text[]` column on `users`. Refused: `granted_by` and `granted_at` per row are worth having, and a row per permission makes "who holds X" one query.

*Alternative*: keep `is_admin_viewer` as a "limited" flag next to the table. Refused: two sources for one fact.

A key in the table that the catalog no longer knows is ignored when read (and listed by a startup log line), so removing a row from the catalog later does not break a person.

### 3. One read per request

`requireAuth` already reads the users row under "view as", and `requireAdmin` reads it for every admin route. Both now call one function, `loadAdminAccess(userId)` → `{ level, permissions: Set<string> }` (one query with a left join), and put it on the request: `req.adminLevel`, `req.adminPermissions`. A helper `can(req, key)` is true for a full admin and for a limited admin who holds the key. No cache: the level must change on the next request, and one indexed read per admin request is what the code does today.

`req.adminViewOnly` goes. The three replies that hold back a credential ask `can(req, <key>)`.

### 4. Every admin route names its permission

`requireAdmin` is replaced by two guards, used as the first handler of every `/admin` route:

- `requirePermission(...keys)`: passes a full admin, and a limited admin who holds any one of the keys. Otherwise `403 { code: 'no_permission' }`. A person with no admin access gets "Admin access required.", as today.
- `requireFullAdmin`: the three routes that change a person's access.

The audit of admin changes (`auditAdminMutation`) runs in both, as in `requireAdmin` today.

The mapping, from the scan (a route that is not listed here is a bug: the test of decision 7 fails):

| Routes | Keys (any one) |
| --- | --- |
| `GET accountants`, `GET whitelist` | `screen.accountants`, `screen.overview`, `screen.agent_types`, `screen.usage`, `screen.llm_calls` |
| `GET accountants/:userId/agents`, `GET accountants/:userId/anthropic-keys`, `GET agents/:id/clients` | `screen.accountants` |
| `GET wa-senders*`, `GET wa-numbers*`, `GET wa-templates` | `screen.accountants`, `screen.twilio` |
| `GET llm-usage/daily` | `screen.usage` |
| `GET site-access` | `screen.site_access` |
| `GET document-fetch/:id/evidence*` | `screen.site_access`, `see.fetch_evidence` |
| `GET version-cost` / `GET llm-fallbacks` | `screen.versions` / `screen.fallbacks` |
| `GET audit-events`, `GET alerts` | `screen.audit` |
| `GET audit-events/:id*` (one step and its file) | `screen.audit`, `screen.review`, `screen.llm_calls`, `see.code_steps` |
| `GET model`, `llm-budget`, `message-timing`, `tied-rows-repair`, `kill-switch`, `app-logo` | `screen.settings` |
| `GET llm-outage` | any admin permission (the red bar is on every screen) |
| `GET people` | `screen.permissions` |
| `GET review/messages`, `GET review/count` | `screen.review` |
| `GET clients/:id/conversation` (the trace of one client) | `see.llm_calls`, `see.code_steps`: the reply holds the calls only with the first and the steps only with the second |
| `GET clients/:id/llm-calls` | `see.llm_calls`, `see.cost` |
| `GET agents/:id/message-analytics` / `GET agents/:id/document-cost` | `see.message_analytics` / `see.document_cost` |
| `GET llm-calls`, `GET llm-calls/:id`, `…/payload` | `screen.llm_calls`, `screen.model_testing`, `see.llm_calls` |
| `GET llm-calls/:id/file*`, the file of `GET audit-events/:id*` | the keys of its row above, and `see.files` when the person passes by a `see.*` key |
| `GET llm-calls/:id/rerun-options`, `…/reruns`, `GET llm-call-reruns/:runId`, `GET llm-call-checks/*` | `screen.model_testing` |
| `GET llm-stages` | `screen.llm_stages` |
| `GET agent-types/*` | `screen.agent_types` |
| `POST whitelist` / `PATCH whitelist/:email` / `DELETE whitelist/:email` / `DELETE accountants/:userId` | `accountants.add` / `.rename` / `.deactivate` / `.delete` |
| `POST accountants/:userId/agents` / `DELETE …/agents/:agentType` | `agents.enable` / `agents.disable` |
| `POST agent-emails` / `agent-tax-year` / `agent-collection-window` / `agent-first-message-approval` / `agent-review-mode` / `agent-admin-pause` | `agents.email` / `.tax_year` / `.collection_window` / `.first_message_approval` / `.review_mode` / `.pause` |
| `PUT`, `DELETE agents/:id/logo` | `agents.logo` |
| `PUT`, `DELETE accountants/:userId/anthropic-keys/:slot` / `POST …/check` | `anthropic_keys.edit` / `anthropic_keys.check` |
| `POST wa-senders` / `POST wa-senders/provision` / `DELETE wa-senders/:id` | `wa.assign` / `wa.buy` / `wa.detach` |
| `POST wa-senders/:id/release`, `POST wa-numbers/release` | `wa.release` |
| `POST`, `DELETE wa-templates*` | `wa.templates` |
| `PUT site-access/routes/:provider` | `site_access.route` |
| `POST alerts/:id/ack` | `alerts.ack` |
| `POST review/messages/:id/approve` / `…/regenerate` / `POST clients/:id/admin-pause` | `review.approve` / `review.regenerate` / `review.pause_client` |
| `POST llm-calls/:id/rerun` / `DELETE llm-calls/:id/reruns` | `model_testing.rerun` / `model_testing.remove` |
| `PUT llm-call-checks/answer/:callId/:turn`, `PUT llm-call-checks/:id/reviews/:key` | `model_testing.judge` |
| `PUT model`, `PUT agent-types/:type/models/*` | `agent_types.models` |
| `PUT agent-types/:type/judge` / `PUT agent-types/:type/question-forms/:key` | `agent_types.judge_mode` / `agent_types.forms` |
| `PUT kill-switch` / `PUT llm-budget` / `PUT message-timing` / `PUT`, `DELETE app-logo` / `POST tied-rows-repair` | `settings.kill_switch` / `.budget` / `.message_timing` / `.logo` / `.tied_rows_repair` |
| `POST llm-outage/probe` | `outage.probe` |
| `POST impersonate` | `view_as.start` |
| `POST impersonate/stop` | any signed-in admin (`requireAnyAdmin`). A person whose access was just removed needs no route: `requireAuth` ends his session on his next request |
| `PUT users/:userId/permissions` (new), `POST people` | full admin only |

A person who passes a route by a `see.*` key and holds none of its screen keys reads one client at a time: `GET llm-calls` then needs a `clientId`, as the workspace sends it. The handlers take the key that let the request pass from the guard (`req.passedBy`).

The accountants list is one request that five screens share (`AdminDashboard` loads it once). It is served to a person who holds any of those five screens. So a person with only the costs screen receives the accountants' names: the costs screen shows them anyway.

`PUT /admin/users/:userId/admin-access` goes. `PUT /admin/users/:userId/permissions { fullAdmin, permissions[] }` saves the whole access of a person in one transaction and writes one audit entry (`admin.permissions_set`: `added`, `removed`, `fullAdmin` before and after; critical and alerted when a the full level or every row of "sees everything" is given, else a warning: one row given alerts nobody, by the owner's choice of 2026-12-28, as each switch is saved on its own). `POST /admin/people` takes the same two fields in place of `level`.

### 5. "View as": one pure map from a request to its permission

`adminViewerMayRequest` becomes `viewAsPermissionFor(method, path)` in the same file. It returns the key the request needs, or `null` for a request no limited admin may send. A request that is not in the map is refused, a GET too: a new workspace read is closed until it has a row. `adminViewerGate` asks `can(req, key)`.

| Request (under `/agents/:agentId` unless it starts with `/`) | Key |
| --- | --- |
| `GET /agents`, `GET events`, `GET clients/:id/events` (ticks with no data) | `view_as.start` |
| `GET dashboard` | `see.agent_dashboard` |
| `GET clients` | `see.clients` (test clients only with `see.test_clients`, the cost of each row only with `see.cost`) |
| `GET clients?deleted=1`, and a deleted client by its id | `see.deleted_clients` |
| `GET clients/:id` | `see.clients`: the reply holds the name and the conversation state; the contact fields and the deadline only with `see.client_details`, `documents` only with `see.documents`, `teamQuestions` only with `see.team_questions`, the stored form only with `see.questionnaire_form` |
| `GET clients/:id/messages` | `see.conversation` |
| `GET clients/:id/files`, `files.zip`, `files/:fileId/download`, `files/:fileId/view` | `see.files` |
| `GET clients/:id/documents` | `see.documents` |
| `GET clients/:id/answers`, `answers.pdf` | `see.answers` |
| `GET /mailbox`, `GET /monday-connection`, `GET /google-connection`, `GET /wa-business`, `GET email-sender`, `GET wa-sender` | `see.settings_connections` |
| `GET /staff` | `see.settings_staff` |
| `GET client-sources/settings` | `see.settings_client_sources` |
| `GET /google-connection/url`, `GET /monday-connection/url`, `DELETE /monday-connection`, `DELETE /google-connection` | `ws.integrations.edit` |
| `GET /google-connection/picker`, `GET client-sources/monday/boards`, `GET client-sources/google/spreadsheets/:id/meta`, `PUT client-sources/settings` | `ws.client_sources.edit` |
| `POST client-sources/scan` | `ws.client_sources.import` |
| `POST /wa-business`, `DELETE /wa-business` | `ws.whatsapp_business.edit` |
| `POST /staff`, `DELETE /staff/:id` | `ws.staff.edit` |
| `POST clients` | `ws.client.add` |
| `PATCH clients/:id`, `PUT clients/:id/due-date` | `ws.client.edit` |
| `PUT clients/:id/whatsapp` | `ws.client.whatsapp` |
| `DELETE clients/:id` | `ws.client.delete` |
| `PUT clients/:id/pause` | `ws.conversation.pause` |
| `POST clients/:id/send-now`, `POST clients/:id/retry-send` | `ws.conversation.send` |
| `POST clients/:id/redraft` | `ws.conversation.redraft` |
| `POST clients/:id/team-questions/:id/close` | `ws.team_question.answer` |
| `PATCH`, `DELETE clients/:id/documents/:docId` | `ws.documents.edit` |
| `POST clients/test` | `ws.test_client.add` |
| `POST clients/tax-advisor-backfill` | `ws.tax_advisor.reread` |
| any other request | `null` (refused) |

A reply that carries more than one item is built part by part: the handler asks `can(req, key)` for each part and leaves the part out without the key. A full admin, an accountant and a staff viewer get the whole reply, as today.

The deleted clients are the one case the path does not decide: the handlers that pass `includeDeleted: isViewingAs(req)` today pass `canSeeDeleted(req)`, true for a full admin and for a limited admin with the row. `kickoffWebhookUrl` is left out without `ws.kickoff_link.see`. The key hint is masked without `anthropic_keys.edit`.

In `requireAuth`, the per-request check of a "view as" cookie becomes "full admin, or holds `view_as.start`". Without it the session ends as today (`409 impersonation_ended`, the cookie is cleared, one audit row).

*Alternative*: a permission check inside each workspace handler. Refused: the handlers serve accountants and staff too, and one map before them is what the read-only gate already is, and what a test can cover whole.

### 6. The screens ask for a key

`ViewerContext` drops `viewOnly` and gains `can(key): boolean` (always true outside an admin session, so an accountant's own workspace and the monday surface do not change). `App.tsx` builds it from `/api/me`: `adminLevel` (`none` | `limited` | `full`) and `permissions` (the keys; not sent for a full admin). Under "view as" `can` answers by the admin's rows; in the admin's own workspace it is always true.

Each place that reads `viewOnly` today becomes `!can('<the key of that control>')`. The key of each control is the key of the route its handler calls (decisions 4 and 5), so the screens and the server agree by construction. A few places need more than a rename:

- `AdminDashboard`: the navigation lists only the screens the person holds; a route to another screen falls to the first one he holds; the shared requests (accountants, whitelist, review count, alerts count) are sent only with a key that allows them.
- `AccountantPage`: the "enter account" control needs `view_as.start`.
- `Workspace` / `Sidebar` / `ClientView` / `Timeline` / `Settings`: each client tab, each settings tab and each list is shown by its `see.*` key (the conversation tab by `see.conversation`, the documents tab by `see.documents`, and so on); the deleted clients toggle by `see.deleted_clients`; in the conversation the LLM calls by `see.llm_calls` and the code steps by `see.code_steps`; a file chip opens only with `see.files`. A person with no client tab sees the client header only. The requests of a hidden item are not sent.
- The mark in the header says "גישה מוגבלת" for a limited admin.
- `web/src/api.ts`: `403 no_permission` becomes a Hebrew "no permission" message. `403 read_only` stays for staff viewers.

The person page `AdminPerson` (`#/permissions/<userId>`): the header, one access level switch of three choices ("no access", "sees everything, changes nothing", "full admin"; `AccessLevelSwitch`, which the add form also uses), then one card per group (the page holds permissions only; an accountant account is activated on the accountants screen) with a row per permission (name, sentence, switch). The action rows are in one card per screen, in the order of the navigation. Switching follows `requires` on the client (decision 1). There is no save bar (the owner asked for it on 2026-12-28): every change is saved at once, each save sends the whole set, and the saves of quick clicks go out one after the other. A choice of the access level, and a row whose switching off takes other rows with it, ask first in one in-app warning dialog; one row on or off does not. A refused save shows a message that stays in view and the stored access again. The cards of `AdminPermissions` become links to this page and lose their controls; the add-a-person form stays there, with the email and the same three choices of access (it starts on "no access yet" and never creates an accountant account), and opens the new person's page after the add.

### 7. Tests

- `tests/permissionCatalog.test.ts` (pure): keys are unique and match `group.name`; every `requires` names a key; `closeUnder`, `brokenRequires`, the preset.
- `tests/adminRoutesGuarded.test.ts` (text of `router.ts`): every `/admin` route starts with `wrap(requirePermission(` or `wrap(requireFullAdmin)`; every key it names is in the catalog; every `action` and `screen` key of the catalog guards at least one route.
- `tests/viewAsPermissions.test.ts` (pure, with the text of the four route files): every route of `workspace.ts`, `account.ts`, the agent router and `clientSourcesRoutes.ts` that is not a GET has a row in the map of decision 5, and each row of the table above gives its key.
- `tests/adminViewerDb.test.ts` grows: the two guards for a person with one row, with another row, with none; a row given and taken between two requests; "view as" ended when `view_as.start` is taken and other rows stay; the save route (requires, full admin replaces rows, own access, last full admin, the audit entry); the migration backfill on a users row.
- Browser (headless, as in the first change): a person with `screen.accountants` and `view_as.start` only sees one screen, the "enter account" control and an empty workspace; with `see.clients` and `see.conversation` added he reads the list and the conversations and sees no file, no document, no trace and no control that changes data; then, for each group, the full set of rows gives the same controls as a full admin on that screen, and the set without one row hides exactly that control.

## Risks / Trade-offs

- [About 115 route guards and about 30 components change in one change] → The route guard test fails for a route left on the old guard, and the old guard is deleted, so the compiler finds every use. The components are found by `viewOnly`, which is deleted too.
- [A key is mapped to the wrong route or control] → The server is the lock and its map is tested row by row. A wrong key on a control only hides or shows a control: the server still decides.
- [91 rows are a lot to read on one page] → Groups with a card each, the access level switch, and the rule that a row switches on what it needs. The owner's example is a few switches.
- [One reply holds several items: `GET clients/:id` carries the client, his documents and his team questions] → The handler builds the reply part by part and leaves a part out without its key. A test reads the reply for a person with each single key.
- [The dashboard tab of a client is drawn from the messages and the documents, so the server cannot guard it alone] → Its row needs `see.conversation` and `see.documents`, and only the screen hides the tab.
- [A limited admin with the costs screen sees the accountants' names] → Stated in decision 4. The costs screen shows them itself.
- [A person holds a row whose screen he never opens, for example `outage.probe`] → Harmless: the row allows one action.
- [The column `is_admin_viewer` is dropped] → Production has no read-only admin today (the first change is not deployed there). The sandbox rows are moved by the migration.

## Migration Plan

1. The first change `admin-viewer-permissions` is archived, so the specs this change modifies exist.
2. Deploy to the sandbox by the push. Migration 117 creates the table, moves each read-only admin to the preset rows and drops the column. Code and migration go together, as every migration here.
3. On the sandbox: a second Google account gets the rows of the example; check it; then one more row; check it.
4. Production deploy with the owner's yes. Production gets migrations 116 and 117 in one run when the first change was not deployed there before.

Rollback: redeploy the previous image and run `ALTER TABLE users ADD COLUMN is_admin_viewer boolean NOT NULL DEFAULT false; UPDATE users SET is_admin_viewer = true WHERE id IN (SELECT user_id FROM user_permissions);` plus the check constraint of migration 116. The table can stay.

## Open Questions

- The exact Hebrew name and sentence of each row. They are written with the catalog and are easy to change after the owner reads the page.
