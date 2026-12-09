## Why

The admin sees the Twilio phone numbers only as a small section at the bottom of the settings tab, and that section lists only the numbers no agent uses here. A number an agent uses is not listed at all, so the admin cannot see in one place every number the account pays for and who uses each one.

## What Changes

- A new admin tab "Twilio" (`#/twilio`) lists every phone number the Twilio account owns.
- Each number is one card. The cards are stacked vertically, one per row.
- Each card states one of three usage states:
  - **In use in this environment** — with the accountant and the agent that use it, linking to that agent's page.
  - **In use in another environment** — its Twilio name records an agent that does not exist in this database.
  - **Not in use, available** — no agent uses it anywhere.
- An available card keeps the "release" button (with the existing confirmation modal). The two other states have no release button on this tab.
- A number assigned to an agent here that the Twilio account does not own (typed in by hand) is also listed, as in use here, with a note that it is not on the Twilio account.
- The "unassigned WhatsApp numbers" section is removed from the settings tab.
- The pool picker on the agent page (choose an unassigned number) is unchanged.

## Capabilities

### New Capabilities
- `admin-twilio-numbers`: the admin Twilio tab — the list of every owned number as cards, the usage state on each card, and the release action for available numbers.

### Modified Capabilities
- `whatsapp-sender`: the requirement "Numbers owned by another environment are not offered" names the orphaned-numbers section of the settings tab as the place of the release action; it now names the Twilio tab.

## Impact

- API: new `GET /api/admin/wa-numbers` (admin only). `GET /api/admin/wa-numbers/orphaned` and `POST /api/admin/wa-numbers/release` stay as they are.
- Server: `src/api/waAdmin.ts`, `src/api/router.ts`, `src/twilio/numberOwnership.ts`, `src/db/queries/waSenders.ts`.
- Web: new `web/src/components/admin/AdminTwilio.tsx`; `AdminDashboard.tsx`, `admin/route.ts`, `AdminSettings.tsx`, `api.ts`, `i18n.tsx`, styles.
- No database migration. No change to assignment, purchase, or webhook behavior.
