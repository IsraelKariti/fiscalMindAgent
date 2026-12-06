## Context

`GET /api/admin/accountants` (`adminListAccountants` in `src/api/admin.ts`) returns every non-admin `users` row. `users.listAll()` joins `accountant_staff` and gives each row a `staff_of_email`. The web builds one `AccountantRow` per person (`buildAccountantRows` in `web/src/components/admin/shared.tsx`), and `StatusBadge` shows "staff of <email>" for a row with `staffOf` and no whitelist entry. So a signed-in staff member is a full row in `AccountantsTable.tsx` and has an own `AccountantPage`.

Facts that shape the design:

- `accountant_staff` holds `accountant_user_id`, `email`, `created_at`, `created_by`. It has no name. A name exists only on the `users` row, after the person signs in with Google.
- A staff member who never signed in has no `users` row, so the admin panel does not show them at all today.
- `accountantStaff.listForAccountant()` already returns one accountant's list with `signed_in`. The workspace Staff tab uses it through `GET /api/staff`.
- `AdminDashboard.tsx` resolves the page by email: `rowByEmail(route.email)`.

## Goals / Non-Goals

**Goals:**

- The accountants list holds accountants only, with a team count column.
- The accountant page shows the team, read-only.
- Search by a staff member's email or name leads to the accountant.

**Non-Goals:**

- Adding or removing staff from the admin panel. It stays in the workspace Staff tab (admin uses "enter account").
- A global "all users" screen.
- Deleting a staff member's `users` row from the admin panel.
- Any change to sign-in, viewer permissions, or the `accountant_staff` table.

## Decisions

**1. The staff list travels inside the existing accountants response.**
`adminListAccountants` adds `staff: { id, email, name, signedIn, createdAt }[]` to each accountant, and drops the `staffOf` field. One new query, `accountantStaff.listAllWithNames()`, reads every staff row with `u.name` and the signed-in flag (`LEFT JOIN users u ON lower(u.email) = s.email`, ordered by `created_at`), and the handler groups it by `accountant_user_id`. The list needs the count and the search needs the emails and names, so the data must be in the list response anyway. A second per-page endpoint would add a request and a loading state for no gain; staff lists are a handful of rows per accountant.

**2. The server leaves staff viewers out of `accountants`.**
The handler filters out a user when `staff_of_email` is set and `whitelisted` is false. This is the same condition `StatusBadge` uses today for the "staff of" label, so the same people leave the list. A whitelisted address stays an accountant row even if an old staff row exists for it. Filtering on the server keeps the count, the dashboard totals and every other reader of this response consistent. `users.listAll()` keeps the join; only its use changes.

**3. Search result = the accountant's row plus a note.**
`AccountantsTable` computes, per row, the first staff entry whose email or name contains the query. A row is visible when the accountant matches or a staff entry matches. When only a staff entry matches, a small muted line under the accountant's name says "in the team: <name or email>". No separate result type, no dropdown.

**4. Old staff links fall back to the accountant.**
`rowByEmail` in `AdminDashboard.tsx` first looks for the accountant with that email, then for the accountant whose `staff` holds it. The URL is left as it is.

**5. The team card is a plain read-only list on `AccountantPage`.**
Placed after the agents card, shown when the accountant has a `users` row. It reuses the existing `doc-list` / `doc-row` markup and badges already used by the agents card. Name is shown when present, else the email is the title. The card states where the list is managed (workspace Settings, Staff tab).

**6. Cleanup.**
`AccountantRow.staffOf`, `Accountant.staffOf`, the `StatusBadge` staff branch, the `!row.staffOf` guard on `AnthropicKeysCard`, and the texts `staffOfBadge` / `staffOfTitle` are removed, since no staff row can reach them.

## Risks / Trade-offs

- A staff member's `users` row cannot be opened or deleted from the admin panel → Access ends when the address is removed from the staff list; the leftover row is harmless (it shows the "not activated" screen). If deletion is needed later, add a remove control to the team card in a follow-up change.
- A person who signed in and is waiting, and is later added to a staff list, disappears from the list → Intended; they now appear in that accountant's team card.
- The response grows by the staff rows → Small; one row per staff address.
