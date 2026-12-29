## Why

Today nobody is "made an admin". A person becomes a limited admin when the first permission row is switched on for him, and stops being one when the last row is switched off. So the permissions screen lists every person the platform knows, the page of a plain accountant shows every admin permission row, and the add card refuses the email of a person who already has an account. The owner wants the admin role to be a step of its own: he marks a person as an admin on purpose, and only then the single permissions appear and are switched on one by one.

## What Changes

- A person is an admin only when a full admin marked him as one. The mark is stored on its own, apart from the permission rows.
- A person can be an admin with no permission row switched on. At sign-in he lands on the admin panel and sees the page that says he has no screen yet. The full admin then switches rows on one by one.
- The states of a person are now four: not an admin, admin with no row yet, admin with rows, full admin. A plain accountant is "not an admin".
- The page of a person who is not an admin shows one button, "make admin", and no permission row and no access level button.
- The page of an admin shows the three access level buttons and the permission rows, as today, and a new button "remove admin". Removing the admin role takes every row away with it.
- The first access level button is renamed from "no access" to "no permissions": it switches every row off and the person stays an admin.
- **BREAKING** The permissions screen lists only admins (full admins and marked admins). Accountants, staff members and people with no access are no longer listed there.
- **BREAKING** The add card accepts every email address, also the address of a person who already has an account, for example an activated accountant. It marks him as an admin and opens his page. It still refuses a staff address and a person who is already an admin.
- A permission row can be held only by a marked admin. A request that gives a row to a person who is not an admin is refused.
- Every person who holds at least one permission row today gets the mark by a migration, so nobody loses access.
- Kept as today: an admin who is also an activated accountant reaches his own workspace with the existing button, as a normal accountant, and comes back with one button. A full admin cannot be an accountant. A staff member cannot be an admin. Only a full admin changes a person's access.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `user-permissions`: a new requirement for the explicit admin role (the "make admin" and "remove admin" buttons, the hidden rows); the kinds of access name the admin with no row; the permissions screen lists only admins; the page of a person shows rows only for an admin; the add card accepts an existing address and always makes an admin; the audit entry names the role given or taken.
- `admin-permissions`: the requirement "Admin access is a set of separate permissions" defines a limited admin as a person marked as an admin, with zero or more permissions, in place of "holds at least one permission".

## Impact

- Database: one migration adds the mark to `users` and sets it for every person who holds a row of `user_permissions`.
- Server: `src/api/adminLevel.ts`, `src/api/permissions/access.ts`, `src/db/queries/userPermissions.ts`, `src/db/queries/users.ts`, `src/api/accessRules.ts`, `src/api/adminAccess.ts`, `src/api/peopleList.ts`, `src/api/peopleAdmin.ts`.
- API: `PUT /api/admin/users/:userId/permissions` gets one more field (`admin`); `POST /api/admin/people` accepts an existing address; `GET /api/admin/people` returns admins only, and one person of any kind with `?userId=`.
- Web: `web/src/components/admin/AdminPerson.tsx`, `AdminPermissions.tsx`, `web/src/api.ts`, `web/src/i18n.tsx`.
- Tests: `tests/accessRules.test.ts` (the refusal rules and the people list) and `tests/adminViewerDb.test.ts` (the guards, the saves and the add against a real database).
- Docs: `docs/agents.md` ("Admin permissions"), one line of `CLAUDE.md`, and the main specs at archive.
- Order with the open change `analytics-api-access`: it edits two of the same requirements, so it is archived first (see design.md).
- Not touched: the list of permissions (`catalog.ts`), the guards of the admin routes, the "view as" map, the own workspace of an admin who is an accountant, the accountants screen, the staff lists.
