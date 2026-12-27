> How the server tasks were checked: the gates, the stored rules and the access routes have database tests (`tests/adminViewerDb.test.ts`). The refusal rules and the people list are pure files with pure tests (`tests/accessRules.test.ts`), so the cases "last full admin" and "one row of each kind" are checked there. The start of "view as" (2.5), the kickoff link (3.1) and the staff list refusal (4.3) were checked with requests to the running dev server, and the screens of group 5 in a headless browser.

## 1. The right in the database and on the request

- [x] 1.1 Add the migration (next free number): `users.is_admin_viewer boolean NOT NULL DEFAULT false` and the check that a person is not both; add the field to `UserRow` and to the user queries; verify with `npm run db:migrate` and `npm run typecheck`
- [x] 1.2 Add `adminLevel(user)` ('none' | 'viewer' | 'full') in one place and put `req.adminLevel` on the request in `requireAuth`; add `adminLevel` to `GET /api/me` (and leave `isAdmin` = full); verify with a unit test of `adminLevel` and by reading `/api/me` locally for a full admin
- [x] 1.3 In `requireAuth`, under an impersonation cookie, end the session (clear the cookie, 409 `impersonation_ended`) when the real user's level is none; verify with a database test: a whitelisted person with a valid cookie and no admin right gets 409 on a workspace request, and 200 on his own workspace

## 2. The rule and the two gates

- [x] 2.1 Write `src/api/adminViewerAccess.ts`: `adminViewerMayRequest(method, path)` as in design decisions 2 and 4; write `tests/adminViewerAccess.test.ts` (every GET group allowed, the two "view as" writes allowed, the four refused GETs, one write of each kind refused) and add it to the `test` list in `package.json`; verify that the test passes
- [x] 2.2 Change `requireAdmin`: full passes; read-only passes when the rule allows, else 403 `read_only`; others "Admin access required."; the audit of admin changes runs only for a request that passes; verify with a database test over three users (full, read-only, none) on one GET and one PUT admin route
- [x] 2.3 Add `adminViewerGate` to the cookie chain of `src/api/router.ts` after `requireAuth`: under "view as" by a read-only admin it applies the rule; verify with a database test: a GET of a client passes, `PUT .../pause`, `POST .../send-now` and `POST /staff` get 403 `read_only`, and the same person's own workspace accepts a write
- [x] 2.4 Write `tests/adminRoutesGuarded.test.ts`: walk the router and fail for a route under `/admin` without `requireAdmin`; verify that it passes today and fails when `requireAdmin` is taken off one route in a scratch edit
- [x] 2.5 Let a read-only admin start "view as" (`startImpersonation` accepts level viewer; still refuses himself and a full admin; accepts a read-only admin who is an accountant as a target); verify with a database test of the four cases

## 3. Credentials held back

- [x] 3.1 Leave `kickoffWebhookUrl` out of the client sources settings answer, `hint` out of the dedicated keys list and `dedicatedKeyHint` out of `toAdminCall`, when `req.adminLevel` is viewer; verify with a test per serializer for a full admin (value present) and a read-only admin (value absent)
- [x] 3.2 Verify by a database test that a read-only admin under "view as" gets 403 `read_only` on `/google-connection/picker`, `/google-connection/url`, `/monday-connection/url` and the spreadsheet meta read

## 4. Changing access

- [x] 4.1 Add `PUT /admin/users/:userId/admin-access` with the refusals of the spec (own level, last full admin, full for an activated accountant, any level for a staff address, no such person) and remove `POST /admin/admins` and `DELETE /admin/admins/:userId`; verify with a database test of each refusal and of each accepted change
- [x] 4.2 Add the audit action `admin.access_level_set` (levels before and after; critical and alerted on a raise) to `src/audit/adminAudit.ts`; verify in the database test of 4.1 that the row is written with the right severity
- [x] 4.3 Add the rules of design decision 5: activation refuses a full admin (as today) and accepts a read-only admin; delete of an account refuses any admin level; the staff list refuses a read-only admin's address; verify with database tests of the three
- [x] 4.4 Add `GET /admin/people` (search, filter by kind of access, paging; staff addresses that never signed in included) and `POST /admin/people` (add by email with a level and the accountant choice, using the activation code of `POST /admin/whitelist`); verify with a database test: the list holds one row of each kind, and an invited person keeps the read-only level after the first sign-in
- [x] 4.5 Send alert emails to full admins only (`src/alerts/adminAlert.ts`) and keep `countAdmins` on `is_admin`; verify with a test that a read-only admin is not a recipient

## 5. The web app

- [x] 5.1 `web/src/api.ts`: turn 403 `read_only` into the Hebrew "view only" message; verify in a local browser check as a staff viewer that a refused action shows the message
- [x] 5.2 `App.tsx` and the account menu: the admin panel for `adminLevel !== 'none'`; the `#/my/...` address and the two controls for a read-only admin who is an activated accountant; verify in a local browser check: reload keeps the side, and a read-only admin without an accountant account sees no control
- [x] 5.3 Add the `viewOnly` value for the admin panel and the fixed "view only" mark in its header; verify in a local browser check that the mark is on every admin screen
- [x] 5.4 Hide or disable the controls that change data in the admin components of design decision 7 (first half: AccountantPage, AddAgentModal, AddAccountantModal and its entry points, AgentPage, AnthropicKeysCard, AdminSettings, OutageBar, TiedRowsRepairCard); verify each in a local browser check as a read-only admin
- [x] 5.5 The same for the second half: AdminAudit, AdminCompare, AdminReview, AdminSiteAccess, AdminTwilio, AgentTypeForms, AgentTypeJudge, AgentTypeModels; verify each in a local browser check as a read-only admin
- [x] 5.6 The workspace under "view as" for a read-only admin: the client cards, Timeline and TeamQuestionsTab controls, the add and delete client controls, and the five settings panels (controls disabled, tabs still visible), plus the "view only" mark; verify in a local browser check that a test client and a deleted client are listed and that no control changes data
- [x] 5.7 Build `AdminPermissions` at `#/permissions` with its nav entry, by the layout rules of the admin screens (Hebrew, right to left, one card per person, full width, no table): the cards with a line per kind of access, search, filter, links, the level control, the accountant toggle, the add-a-person form and the confirmation dialog; verify in a local browser check with one person of each kind
- [x] 5.8 Remove the "מנהלי מערכת" section from `AdminSettings.tsx` and its API calls; verify that `npm run typecheck` passes and the settings screen shows no admins list

## 6. Docs and the whole suite

- [x] 6.1 Update `docs/agents.md`: the read-only admin, the rule file, the gate, the per-request check of "view as", the refused GETs; and add the rule to `CLAUDE.md`: a new route that changes data is not GET, and a new GET that returns a credential is added to the refused list in the same commit; verify by reading both
- [x] 6.2 Run `npm run typecheck`, the whole test suite and `npm run test:db`; all pass

## 7. Deploy and live check (owner)

- [ ] 7.1 Commit and push; verify on the sandbox that the migration ran and the permissions screen opens
- [ ] 7.2 On the sandbox, give a second Google account the read-only level and an accountant account; as that account: open every admin screen, start "view as", try one change on an admin screen and one in a workspace (both must show the "view only" message), then add a client in the account's own workspace (must work)
- [ ] 7.3 Run the production deploy (owner's yes needed), then add the friend on the permissions screen and enable an agent type for him on his accountant page
