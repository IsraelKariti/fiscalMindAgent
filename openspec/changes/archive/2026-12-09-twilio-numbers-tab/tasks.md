## 1. Server

- [x] 1.1 Add `classifyOwnedNumber()` to `src/twilio/numberOwnership.ts` (returns `in_use_here | available | other_environment`) and cover it in `tests/numberOwnership.test.ts`: assigned here, pool label, stale local label, label of an unknown instance, no label. Verify the test file passes.
- [x] 1.2 Add `waSenders.listAllWithAccountant()` in `src/db/queries/waSenders.ts` (sender + agent type + accountant email, name, Hebrew name). Verify with `npm run typecheck`.
- [x] 1.3 Add the handler `adminListWaNumbers` in `src/api/waAdmin.ts` and the route `GET /api/admin/wa-numbers` (admin only) in `src/api/router.ts`: every owned number with status and assignment, plus assigned numbers the account does not own, ordered by state then purchase date; 503 when Twilio is not configured. Verify by calling the endpoint on the dev stack as an admin and as a non-admin.

## 2. Web

- [x] 2.1 Add the `TwilioNumber` type and `api.adminListWaNumbers()` in `web/src/api.ts`. Verify with `npm run typecheck`.
- [x] 2.2 Add the route `{ screen: 'twilio' }` ↔ `#/twilio` in `web/src/components/admin/route.ts` (type, `routeHash`, `parseHash`, header comment) and the "Twilio" tab button and screen in `AdminDashboard.tsx`. Verify that `#/twilio` opens and highlights the tab after a refresh.
- [x] 2.3 Build `web/src/components/admin/AdminTwilio.tsx`: loading, error, empty note, and one card per number in a single column with the phone number as title, purchase date, status badge, accountant + agent link for a number in use here, and the "not on the Twilio account" note. Add the `adminTwilio*` strings to `web/src/i18n.tsx` and the card styles. Verify in the browser that each of the three states renders as the spec describes.
- [x] 2.4 Add the release button with `ConfirmModal` on available cards only; on success remove the card, on failure show the error. Verify by releasing nothing: open the confirmation and cancel, and check that cards in use have no button.
- [x] 2.5 Remove the unassigned-numbers section from `AdminSettings.tsx` (state, loader, markup, confirm modal) and delete the unused `adminOrphanNumbers*` strings. Verify that the settings tab shows no number list and `npm run typecheck` passes.

## 3. Finish

- [x] 3.1 Check the pool picker on an agent page still lists unassigned numbers (it still reads `orphaned`).
- [x] 3.2 Run `npm run typecheck` and the test suite, then commit and push per the repo Git workflow.
