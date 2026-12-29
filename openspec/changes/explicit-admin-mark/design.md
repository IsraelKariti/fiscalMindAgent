## Context

See proposal.md for the motivation. The facts of the code that shape the approach:

- The admin level of a person is derived, never stored: `adminLevelOf` (`src/api/adminLevel.ts`) answers `full` for `users.is_admin`, `limited` for a person with at least one row of `user_permissions`, `none` otherwise. Every reader goes through it: `loadAdminAccess` and `adminLevelOfUser` (`src/api/permissions/access.ts`), the three guards of `src/api/requireAdmin.ts`, `resolveAccess` and `GET /api/me` (`src/api/auth.ts`), the staff rule (`userPermissions.hasAdminAccessByEmail`), the delete rule of an accountant (`admin.ts`) and the people list (`peopleList.ts`).
- The web app decides where a person lands from `GET /api/me`: `adminLevel !== 'none'` opens the admin panel (`web/src/App.tsx`). A limited admin with no screen row already gets a page that says so (`adminNoScreenTitle` in `AdminDashboard.tsx`). A limited admin who is an activated accountant already has the button to his own workspace (`#/my`).
- One request saves the whole access of a person: `PUT /api/admin/users/:userId/permissions { fullAdmin, permissions }` (`adminAccess.ts`), stored by `userPermissions.replaceAccess` in one transaction. The refusal rules are pure (`accessRules.ts`).
- `POST /api/admin/people` refuses an address that has a users row or is activated (`already_listed`).
- `GET /api/admin/people` builds one entry per person the platform knows (`buildPeople`), and `?userId=` returns one of them for the page of the person.

## Goals / Non-Goals

**Goals:**

- One stored fact says "this person is an admin", set and cleared only on purpose.
- Every place that asks "is this person an admin" keeps asking the same function, so a zero-row admin is handled everywhere at once.
- No person loses or gains access at the deploy.

**Non-Goals:**

- No change to the list of permissions, to the guards of the admin routes, or to the "view as" map.
- No change to how an admin who is an accountant reaches his own workspace (see Open Questions).
- No "make admin" control on the accountants screen. The two places are the page of the person and the add form.
- No change to the full admin rules: a full admin cannot be an accountant, and the last full admin cannot be lowered.

## Decisions

### 1. The mark is a column of `users`

`users.is_limited_admin boolean NOT NULL DEFAULT false`, with a check that a person is not `is_admin` and `is_limited_admin` together (the same shape as the `users_one_admin_level` check that migration 116 had).

Alternatives considered:

- A special row in `user_permissions` (for example the key `admin`). Rejected: every reader of the rows would have to skip it, and `tests/adminRoutesGuarded.test.ts` fails for a row of the list that guards nothing.
- One `admin_level` text column in place of `is_admin`. Rejected: `is_admin` is read in many places (`countAdmins`, `listAdminEmails`, the alerts), and they do not need to change.

### 2. The level names stay: `none`, `limited`, `full`

`limited` now means "marked as an admin and not a full admin", with zero or more rows. `adminLevelOf` takes `{ isAdmin, isLimitedAdmin }` and no longer looks at the rows.

This keeps every `=== 'limited'` check right without an edit. A zero-row admin fails `requirePermission` (he holds none of the keys), cannot start "view as" (no `view_as.start`), and passes `requireAnyAdmin`. The three routes behind `requireAnyAdmin` are safe for him: stop "view as", the LLM outage banner, and the list of data pages (empty for him).

Alternative considered: a fourth level name for the zero-row admin. Rejected: nothing on the server treats him differently from an admin who holds rows he does not need for the request.

### 3. Rows belong to a marked person only

- `replaceAccess` writes the two flags and the rows in one transaction. With `admin: false` it clears both flags and deletes every row.
- `loadAdminAccess` returns no permission for a person whose level is `none`, so a stray row of an unmarked person opens nothing.
- The save refuses rows for a person who is not an admin (below). No database trigger: the two writers (`replaceAccess`, the migration) are the only ones.

### 4. The save request gets one field

`PUT /api/admin/users/:userId/permissions { admin, fullAdmin, permissions }`:

- `admin: false` → `fullAdmin` must be false and `permissions` empty; anything else is refused with the new code `not_admin` (400).
- `admin: true, fullAdmin: false` → a limited admin with exactly these rows (none is allowed).
- `fullAdmin: true` → `admin` must be true; the rows are ignored, as today.

`ChosenAccess` gets `admin`. In `refuseAccessChange` the staff rule fires for `to.admin` (today: for `fullAdmin` or any row), so a staff address cannot be marked even with no row. The rules `own_level`, `last_full_admin` and `accountant_account` are unchanged; removing a full admin is "full admin lowered", so `last_full_admin` covers it.

The audit detail gets `adminBefore` and `adminAfter` next to `fullAdminBefore` and `fullAdminAfter`. `accessChangeAlerts` is unchanged, so "make admin" with no row and "remove admin" of a limited admin are warnings with no alert.

Alternative considered: two new routes, "make admin" and "remove admin". Rejected: the page already saves the whole access in one request, with one queue and one refusal path; two more routes would need the same rules again.

### 5. The add request accepts an existing address

`POST /api/admin/people { email, name?, fullAdmin, permissions }` always makes an admin:

- no users row → an invited row is created (as today) and marked;
- a users row that is not an admin → it is marked, with the chosen rows; `name` is ignored for an existing row;
- already an admin → refused with `already_listed` (its text becomes "already an admin: change the access on his page");
- a staff address → `staff_address`;
- `fullAdmin` for an activated address → `accountant_account`.

`refuseNewPerson` takes `{ admin, staff, accountant, to }` in place of `{ exists, staff, to }`. The answer is 201 for a new row and 200 for an existing one. An activated address with no users row yet (never signed in) gets an invited row; the sign-in by email (migration 069) joins it.

### 6. The people list returns admins only

`GET /api/admin/people` without `userId` keeps only people whose level is not `none`. With `userId` it returns that one person whatever his level, so the page of a person who is not an admin opens. The `kind` filter accepts `full` and `limited` only.

`buildPeople` still builds every person: the single-person read needs `accountant` and `staffOf` of a person who is not an admin (the page says why "make admin" is blocked for a staff address). The admins-only step is in `filterPeople`.

### 7. The page of the person has three states

`AdminPerson.tsx` decides from `person.adminLevel`:

- `none` → one card: the line "not an admin", the "make admin" button, and the staff reason when blocked. No access level card, no row group.
- `limited` → the access level card (first button renamed "no permissions"), the row groups, and a "remove admin" button.
- `full` → as today, plus the "remove admin" button.

"Make admin" and "remove admin" go through the same `apply` queue and the same `ConfirmModal` as the access level buttons. Every save of a row or of an access level button sends `admin: true`. `levelOf` is unchanged: its `none` now means "an admin with no row", and it is asked only for an admin.

### 8. No change where a person lands

`web/src/App.tsx` needs no edit: a marked person gets `adminLevel: 'limited'` with an empty `permissions` list from `GET /api/me`, so the admin panel opens, `AdminDashboard` shows the existing "no screen" page, and the button to his own workspace shows when he is an activated accountant. The browser check of the tasks proves it.

### 9. The Hebrew texts

- `personNotAdmin`: "האדם הזה אינו מנהל."
- `personMakeAdmin`: "הפיכה למנהל"
- `personMakeAdminConfirm`: "האדם ייכנס ללוח הניהול בהתחברות הבאה שלו. הוא לא יראה שם דבר עד שתדליקו לו הרשאות."
- `personRemoveAdmin`: "הסרת הניהול"
- `personRemoveAdminConfirm`: "האדם יפסיק להיות מנהל, וכל ההרשאות שלו יוסרו."
- `personLevelOption.none`: "ללא הרשאות" (was "ללא גישה")
- `permissionsAddAccessOption.none`: "ללא הרשאות בינתיים"
- `permissionsLead`: "כל המנהלים, ומה כל אחד רשאי לעשות."
- `permissionsLineLimitedNoRows`: "עדיין אין לו הרשאות."
- `personBack`: "לכל המנהלים"
- `permissionsRefusal.already_listed`: "האדם הזה כבר מנהל: שנו את ההרשאות בעמוד שלו."
- `permissionsRefusal.not_admin`: "אי אפשר לתת הרשאה למי שאינו מנהל."

## Risks / Trade-offs

- [An accountant who is made an admin lands on the admin panel, not on his workspace] → The dialog of "make admin" says so, and the admin panel shows him the button to his own workspace.
- [People who were added with "no access yet" and never got a row are no longer listed] → They hold nothing today, so they lose nothing. The add form now accepts their address and makes them admins.
- [The open change `analytics-api-access` edits "Admin access is a set of separate permissions" and "A full admin changes a person's access on the person's page"] → The deltas of this change already hold its wording (six groups, the analysis data rows). Archive `analytics-api-access` first, then this change, so the last text written holds both. Note: the delta of `analytics-api-access` for the page of the person still describes the old access level switch; archiving it puts that wording back until this change is archived.
- [A zero-row admin passes `requireAnyAdmin`] → The three routes behind it show him nothing personal (decision 2). A new route behind `requireAnyAdmin` must keep that in mind; the comment of the guard says so.
- [A stray permission row of an unmarked person] → It is ignored when read (decision 3), and the migration leaves none.

## Migration Plan

1. One migration (the next free number, 119 today): add `users.is_limited_admin`; set it for every person who is not `is_admin` and holds at least one row of `user_permissions`; delete the rows of `is_admin` people (there should be none); add the check `users_one_admin_level`.
2. Deploy as usual: production runs migrations during its deploy flow, and the server and the web app ship in one image, so the new request field arrives with the code that reads it.
3. Rollback: deploy the older image. It derives the level from the rows again and ignores the new column. An admin with no row is then not an admin until a row is switched on; nobody else changes.

## Open Questions

- The owner also asked that an admin reach his own accountant account by "view as" in place of the button to his own workspace. This change keeps the button. Under "view as" a limited admin can do only what his permissions allow, so he could lose actions in his own account. It can be decided later as a change of its own: it touches the requirement "A limited admin can hold his own accountant account" of `admin-permissions`, and nothing in this change depends on the answer.
