## Why

The owner wants a second person (a friend who analyses the agents' usage and productivity) to see everything the owner sees in the admin panel, including the workspace of every accountant, and to change nothing. The same person should also have a normal accountant account of his own, where he can try the system freely. Today there are two kinds of access only: a full admin, who can change everything, and an accountant. There is also no screen that shows who has which access: admins are a list inside the settings screen, accountants are on another screen, and staff members are on each accountant's page.

## What Changes

- A new permission, the read-only admin ("מנהל צופה"). A person with it opens every admin screen and reads everything a full admin reads. He can view the workspace of any accountant through "view as", including test clients and deleted clients. He can change nothing there: every request that would change data, cost money or send a message is refused by the server.
- A read-only admin never receives a credential, also not through a read: the last characters of an API key, a live Google token, a link that connects an outside account to an accountant, and the link that starts a client's conversation are held back from him.
- A read-only admin can also be an activated accountant. In his own workspace he is a normal accountant and can do everything an accountant can. The app lets him move between the admin panel and his own workspace.
- A full admin stays as today: not an accountant, no workspace of his own. Making an activated accountant a full admin is now refused with a reason (today it is accepted and the accountant silently disappears from the accountants list).
- A new admin screen, "הרשאות" (permissions): one card per person, with the access that person has, each line in plain words, and controls to change it. A full admin can set the admin access of a person (none, read-only, full), activate or deactivate his accountant account, and add a person by email. A read-only admin sees the screen and cannot change it.
- The "מנהלי מערכת" section of the settings screen is removed; the permissions screen replaces it.
- **Security fix that this change needs:** today a "view as" session is not checked again against the admin right. A person who loses the admin right keeps his open "view as" session, with the right to change data, for as long as he keeps using it, when he is also an activated accountant. From now on every request under "view as" checks the person's current permission, and the session ends when the permission is gone.
- Every change of a person's admin access is written in the audit trail and raises an alert to the full admins.
- A button the screens forgot to hide answers with a clear "view only" message. Today such a refusal shows an empty message.

Not in this change: dashboards the friend builds (the change `analytics-read-access` is the base for them and gets its own update), a permission per screen or per accountant, and any change to what staff members of an accountant can do.

## Capabilities

### New Capabilities

- `admin-viewer-access`: what a read-only admin can read, what is refused, what is held back from him, his own accountant account, and how the screens look for him.
- `user-permissions`: the kinds of access a person can hold, which of them go together, the permissions screen, and the rules for changing a person's access.

### Modified Capabilities

- `admin-impersonation`: a new requirement: a "view as" session is valid only while the person who started it holds an admin permission, checked on every request.
- `accountant-staff-access`: the requirement "Addresses that cannot be staff" also names the address of a read-only admin.

## Impact

- Database: one migration adds a column to `users` for the read-only admin right, with a rule that a person is not both a read-only admin and a full admin. (`analytics-read-access` also plans a migration; the number is taken at build time.)
- Server: `src/api/auth.ts` (`requireAdmin`, `requireAuth`, `/me`), a new pure rule file next to `src/api/viewerAccess.ts`, a new gate in the cookie chain of `src/api/router.ts`, `src/api/admin.ts` (the admin access route, the list for the permissions screen, the start of "view as", the activation and delete rules), `src/api/staff.ts`, the two places that return the hint of a dedicated Anthropic key, the client sources settings answer, `src/audit/adminAudit.ts`, `src/alerts/adminAlert.ts` (alerts go to full admins only).
- Web: `web/src/App.tsx` (which surface a person sees), the account menu, a new `AdminPermissions` screen and its address, `AdminSettings.tsx` (section removed), a "view only" state in the 16 admin components that change data and in the workspace cards and settings panels, `web/src/api.ts` (the "view only" message).
- Tests: the two rules as pure tests, a test that every admin route passes through the admin check, database tests for the rules of changing access.
- Docs: `docs/agents.md` ("Admin view as session" and a new part on the read-only admin), `CLAUDE.md` (the rule for a new route).
- The `judge-comparisons` skill writes results with an admin route, so it does not work for a person who is a read-only admin. The owner is a full admin, so nothing changes for him.
- No change to the agents, the prompts, the monday surface or the staff viewers.
