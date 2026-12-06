## Why

The admin accountants list mixes two kinds of people: accountants (the accounts that own agents and clients) and their staff (tax advisors who only view an accountant's workspace). In production most rows are staff of one accountant, so the list no longer answers "which accounts do I have". Admin tools for multi-tenant products (Stripe, Google Workspace, Slack, Auth0, WorkOS) list accounts at the top level and show each account's people inside the account's own page.

## What Changes

- The accountants list shows accountants only. A person who is on an accountant's staff list no longer gets a row of their own.
- The count badge at the top of the list counts accountants only.
- The list gets a "team" column with the number of people on each accountant's staff list.
- The accountant page gets a read-only "team" card: one entry per person on the staff list, with the email, the name when the person has signed in, the date added, and whether they have signed in yet. It also lists people who were added but never signed in, which the admin panel does not show today.
- The search box in the list also matches a staff member's email or name. The match shows the accountant's row with a note naming the matched staff member, and opening it opens the accountant's page.
- An old link to a staff member's own admin page opens the page of their accountant instead.
- Managing the staff list (add, remove) stays where it is: the Staff tab in the workspace Settings, which the admin reaches with "enter account".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `accountant-staff-access`: the admin-panel requirement changes. Staff are no longer rows in the accountants list labelled "staff of"; they are shown inside their accountant's page, counted in a list column, and reachable through the list search.

## Impact

- Server: `GET /api/admin/accountants` (`src/api/admin.ts`) stops returning staff viewers as accountants and returns each accountant's staff list; `src/db/queries/accountantStaff.ts` gets one query for all staff with their names; `src/db/queries/users.ts` `listAll` keeps the `staff_of_email` join only as the filter.
- Web: `web/src/api.ts` (`Accountant` type), `web/src/components/admin/shared.tsx` (row model, `StatusBadge`), `AccountantsTable.tsx` (column, search, count), `AccountantPage.tsx` (team card), `AdminDashboard.tsx` (old staff link), `web/src/i18n.tsx` (new texts, drop the "staff of" badge texts).
- No migration. No change to sign-in, viewer permissions, or the workspace Staff tab.
- A staff member's own `users` row can no longer be opened or deleted from the admin panel. Removing the address from the staff list already ends their access.
