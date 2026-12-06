## 1. Server

- [x] 1.1 Add `listAllWithNames()` to `src/db/queries/accountantStaff.ts`: every staff row with the `users` name and the signed-in flag, oldest first
- [x] 1.2 In `adminListAccountants` (`src/api/admin.ts`): leave out users that are on a staff list and not whitelisted; add `staff: { id, email, name, signedIn, createdAt }[]` to each accountant; drop `staffOf`
- [x] 1.3 Add a test in `tests/` for the response: a signed-in staff member is not an accountant row, and appears in their accountant's `staff` together with a never-signed-in address

## 2. Web data model

- [x] 2.1 `web/src/api.ts`: add `staff` to the `Accountant` type, remove `staffOf`
- [x] 2.2 `web/src/components/admin/shared.tsx`: remove `staffOf` from `AccountantRow` and `buildAccountantRows`; remove the staff branch of `StatusBadge`
- [x] 2.3 `AccountantPage.tsx`: remove the `!row.staffOf` guard on `AnthropicKeysCard`

## 3. Accountants list

- [x] 3.1 `AccountantsTable.tsx`: add the team column (count, or a dash when empty)
- [x] 3.2 `AccountantsTable.tsx`: extend the search to staff emails and names; show the "in the team: …" note under the name when only a staff member matched
- [x] 3.3 `AdminDashboard.tsx`: `rowByEmail` falls back to the accountant whose `staff` holds the email

## 4. Accountant page

- [x] 4.1 `AccountantPage.tsx`: add the read-only team card after the agents card (name, email, date added, signed-in mark, empty state, a line saying the list is managed in the workspace Staff tab)
- [x] 4.2 `web/src/i18n.tsx`: add the team column, card, note and empty-state texts; remove `staffOfBadge` and `staffOfTitle`

## 5. Verify

- [x] 5.1 `npm run typecheck` and the test suite pass
- [x] 5.2 Check in the local admin panel: the list has no staff rows and the count is right; the team column and card show the staff; searching a staff email shows the accountant's row with the note; `#/accountants/<staff email>` opens the accountant's page
- [x] 5.3 Update `docs/agents.md` if it describes the admin accountants list
