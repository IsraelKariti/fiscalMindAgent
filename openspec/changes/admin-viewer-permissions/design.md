## Context

See `proposal.md` for the reason. How access works today, as read from the code:

- Every request after sign-in passes one chain in `src/api/router.ts`: `requireAuth` (sets `req.realUserId`, and `req.userId` = the accountant under "view as"), `resolveStaffViewer`, `viewerReadOnlyGate`, `requireWhitelisted`. Admin routes add `requireAdmin` one by one (`src/api/admin.ts`). There are 114 admin routes; 50 of them are not GET.
- Admin is one column, `users.is_admin`. An activated accountant is a row in `whitelisted_emails`. A staff member is a row in `accountant_staff`.
- "View as" is a signed cookie (`fm_impersonate`) and nothing in the database. `requireAuth` checks its signature and its age, and does not check `is_admin` again. Only `requireWhitelisted` stops a former admin, and it lets him through when he is himself an activated accountant.
- The staff viewer rule (`src/api/viewerAccess.ts`) is one pure function with a test. It allows GET under `/agents` and five conversation-flow writes, and refuses the rest.
- Eight places assume that an admin is not an accountant: activation refuses an admin, the accountants list drops admins, an admin cannot be a "view as" target, cannot be deleted, cannot have dedicated keys, cannot be staff, receives the alert emails, and counts for the last-admin rule.
- The web app shows the admin panel when `isAdmin && !impersonating` (`web/src/App.tsx`). An admin has no way to a workspace of his own. A refused `read_only` request is turned into an empty message in `web/src/api.ts`.
- Some GET requests are not harmless: `/google-connection/picker` returns a live Google token, `/monday-connection/url` and `/google-connection/url` return a signed link that connects the caller's own outside account to the viewed accountant, the client sources settings return the link that starts a client's conversation, and the spreadsheet meta read may renew and store a Google token.
- No test fails when a new route is left out of an access rule.

## Goals / Non-Goals

**Goals:**

- The lock is on the server and is one rule, so a route added later is refused for a read-only admin without anyone remembering to list it.
- The read-only admin is a new right next to `is_admin`, so none of the eight places that mean "full admin" changes its meaning.
- One screen to see and change who has what.

**Non-Goals:**

- A right per screen, per accountant or per agent type. There is one read-only level.
- Hiding personal data from the read-only admin. He sees what the owner sees, by the owner's decision.
- Changing what a staff viewer may do, or the monday surface.
- The friend's own dashboards (`analytics-read-access` and its later update).
- Cleaning the audit attribution of workspace actions under "view as" (some rows carry the wrong actor type today). A read-only admin writes no such rows, so it does not block this change.

## Decisions

### 1. A new column, not a role enum

`users.is_admin_viewer boolean NOT NULL DEFAULT false`, with `CHECK (NOT (is_admin AND is_admin_viewer))`. The admin level of the spec is derived: `full` when `is_admin`, `viewer` when `is_admin_viewer`, else `none`.

Alternative: replace `is_admin` with one `admin_level` text column. Cleaner on paper, but `is_admin` is read in about 20 places, in the bootstrap from `ADMIN_EMAILS` and in SQL of other features; each would need a careful rewrite for no gain. With a second column, every place that reads `is_admin` keeps meaning "full admin", which is exactly what the eight places need.

An invited person (a `users` row with no Google id yet) can carry the flag, and sign-in already takes such a row over by email. So "add a person by email" needs no new table.

### 2. One pure rule for the read-only admin, applied in two places

A new file `src/api/adminViewerAccess.ts`, next to `viewerAccess.ts`, with one pure function: `adminViewerMayRequest(method, path)`. The path is the one relative to `/api`.

- Allowed: every `GET`, except the paths of decision 4.
- Allowed: `POST /admin/impersonate` and `POST /admin/impersonate/stop`.
- Everything else: refused.

It is used by:

- `requireAdmin`: a full admin passes. A read-only admin passes when the rule allows the request, and otherwise gets 403 `read_only` (the existing `READ_ONLY_ERROR`). Anyone else gets "Admin access required." as today. `auditAdminMutation` keeps running only for requests that pass.
- A new gate `adminViewerGate` in the cookie chain, right after `requireAuth`: it acts only when the request is under "view as" (`realUserId !== userId`) and the real user is a read-only admin. It applies the same rule to the workspace and account routes.

Because the gate depends on "view as", the person's own workspace is untouched: there `realUserId === userId`, and the gate passes. The monday chain has no "view as", so it needs no gate.

Why not reuse `viewerReadOnlyGate` and `req.viewerRole = 'viewer'`: that rule allows five real writes and refuses account routes, and setting `viewerRole` makes `isViewingAs` false, which hides test clients, deleted clients and roster cost. The read-only admin must see those.

Why allow by method and not by a list of routes: with 114 admin routes and 22 non-GET workspace and account routes, a list is wrong the day a route is added. No POST route of the app only reads (search, preview, export and live updates are all GET), so "GET" loses nothing.

### 3. The permission is read on every request under "view as"

`requireAuth` already loads the signed-in user. Under an impersonation cookie it now also checks that the real user is a full admin or a read-only admin. When he is neither, the cookie is cleared and the request gets 409 `impersonation_ended`, the existing response and dialog. This is the security fix of the proposal: it closes the case of a former admin who is an activated accountant and keeps a writing session. The flags are put on `req` (`req.adminLevel`) so the gate of decision 2 and the serializers of decision 4 read them without another query.

### 4. Credentials are held back in the rule and in three serializers

Refused by the rule although they are GET (the request only hands out a credential, or renews a token):

- `/google-connection/picker`
- `/google-connection/url`, `/monday-connection/url`
- `/agents/:id/client-sources/google/spreadsheets/:id/meta`

Returned without the value, when the caller is a read-only admin:

- the client sources settings: `kickoffWebhookUrl` left out;
- the dedicated keys list (`anthropicKeysAdmin.ts`): `hint` left out;
- an LLM call (`toAdminCall` in `llmAdmin.ts`): `dedicatedKeyHint` left out.

`/agents/:id/client-sources/monday/boards` stays allowed: it reads board names with the accountant's token and returns no credential.

Staff viewers can read `kickoffWebhookUrl` today. That is a finding about another feature; it is reported to the owner and not changed here.

### 5. A full admin stays "not an accountant"; the read-only admin is the level that can be both

The eight places keep reading `is_admin`, so for a read-only admin who is an accountant they behave as for any accountant: he is in the accountants list, can be a "view as" target, can have dedicated keys, and gets no alert emails. Three rules are added so the combinations of the spec hold:

- giving the full level to an activated accountant is refused (today it is accepted and leaves a broken state);
- deleting the account of a person with any admin level is refused, as today for an admin;
- the staff list refuses the address of a read-only admin, as today for an admin, and giving an admin level to a staff address is refused.

### 6. One route sets the level; the old two routes go

`PUT /admin/users/:userId/admin-access` with `{ level: 'none' | 'viewer' | 'full' }` replaces `POST /admin/admins` and `DELETE /admin/admins/:userId`. The old refusals stay (own level, last full admin, no such person), and the combination rules of decision 5 are added. It gets a named audit action, `admin.access_level_set`, with the levels before and after; a raise is `critical` and raises the alert, as `admin.whitelist_added` does.

`POST /admin/people` adds a person by email with a level and the accountant choice. For the accountant part it calls the same code as `POST /admin/whitelist`, so activation is one behavior in two places of the UI.

`GET /admin/people` feeds the screen: one row per person with the level, the activation, the enabled agent types, the staff membership and "signed in yet". Staff addresses that never signed in have no `users` row and are added from `accountant_staff`. The list is filtered and searched on the server, with paging, because the number of people grows with every accountant and staff member.

### 7. The web app: two surfaces for one person, and a view-only state

- `/api/me` gains `adminLevel` ('none' | 'viewer' | 'full'). `isAdmin` stays and means full, so nothing else breaks.
- `App.tsx`: the admin panel shows for `adminLevel !== 'none'` when not impersonating. For a read-only admin who is `whitelisted`, an address prefix (`#/my/...`) opens his own workspace; the account menu has the control on each side. The address keeps the side on reload.
- A context value `viewOnly` for the admin panel. The 16 admin components that change data read it and hide or disable their controls: AccountantPage, AddAgentModal, AgentPage, AdminAudit, AdminCompare, AdminReview, AdminSettings, AdminSiteAccess, AdminTwilio, AgentTypeForms, AgentTypeJudge, AgentTypeModels, AnthropicKeysCard, OutageBar, TiedRowsRepairCard, AddAccountantModal (and the entry points that open it).
- In a workspace under "view as", a read-only admin gets the existing `readOnly || viewer` treatment of the client cards, plus the Timeline and TeamQuestionsTab controls. The settings tabs stay visible (he sees everything) and the five panels without a read-only mode (StaffSettings, ClientSourcesSettings, WhatsAppBusinessSettings, TestClientForm, TaxAdvisorBackfillPanel) disable their controls.
- `web/src/api.ts`: 403 `read_only` becomes the Hebrew message "הפעולה אינה זמינה במצב צפייה בלבד". This is the net under every control the screens missed, for the read-only admin and for staff viewers.
- The permissions screen `AdminPermissions` at `#/permissions`, by the layout rules of the admin screens: Hebrew, right to left, one card per person over the full width, no table, no counters on the cards.

The server is the lock. The hidden controls are comfort: a missed one is refused by the server and shows the message.

### 8. Tests

- `tests/adminViewerAccess.test.ts`: the pure rule: every GET group, the two "view as" writes, each refused GET of decision 4, and a sample of every kind of write.
- `tests/adminRoutesGuarded.test.ts`: walks the router of `src/api/router.ts` and fails when a route under `/admin` does not carry `requireAdmin`. This is the missing net: a new admin route without the check is open to every accountant today.
- A database test (in `test:db`) for the level route: the refusals of the spec, the audit row, and that an invited person keeps the level through the first sign-in.
- A database test for decision 3: a request under a valid cookie of a person whose admin right was removed gets 409, also when he is whitelisted.

## Risks / Trade-offs

- [A GET route added later returns a credential, and the read-only admin receives it.] → The rule in `CLAUDE.md` and `docs/agents.md`: a route that returns a credential is added to the refused list in `adminViewerAccess.ts` in the same commit. The existing GETs were read one by one for this change.
- [A GET route added later changes data.] → The same rule. Today no admin GET writes a row, and the workspace GETs that write are the four of decision 4.
- [The friend sees all personal data: names, ID numbers, messages, files, prompts.] → This is the owner's decision. The permissions screen shows the line "sees everything" on his card, every "view as" session of his is in the audit trail, and lowering him takes effect on his next request.
- [In his own accountant account the friend can send real WhatsApp messages and run paid model calls.] → It is a normal accountant account, under the existing spend limits and the first-message approval. The owner decides which agent types to enable for him.
- [One more read of the user row on requests under "view as".] → One indexed read on a request that already reads the user. Not measurable.
- [The level route replaces two routes the settings screen calls.] → The settings section is removed in the same change, and nothing else calls them.
- [A control is missed in one of the 21 components.] → The server refuses and the app shows the message. The owner's live check walks every screen as a read-only admin.

## Migration Plan

1. The migration adds the column and the check. No data changes: every person starts at level none or full, as today.
2. Deploy to the sandbox, then production. Nothing changes for anyone until the owner gives a person the read-only level.
3. The owner opens the permissions screen, adds the friend's address with the read-only level and an accountant account, and enables an agent type for him on the accountant page.

Rollback: set the person's level to none on the screen; it takes effect on his next request. The column can stay unused.

## Open Questions

- Which agent types the owner enables for the friend's own accountant account, and whether the first-message approval stays on for it. This is a setting the owner chooses on the existing screens after the deploy; it changes no requirement and no task.
