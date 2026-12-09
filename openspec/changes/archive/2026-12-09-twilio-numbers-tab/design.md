## Context

See proposal.md for the motivation.

Today `GET /api/admin/wa-numbers/orphaned` (`src/api/waAdmin.ts`) returns the owned numbers that no agent here uses, each flagged `claimedElsewhere`. Two screens read it: the section at the bottom of `AdminSettings.tsx` and the pool picker `WaPoolModal.tsx` on the agent page. Assigned numbers live in `wa_senders` (joined to `agent_instances` by `waSenders.listAll()`), and the "in another environment" rule is `ownerElsewhere()` on the Twilio friendly name (`src/twilio/numberOwnership.ts`).

Admin tabs are hash routes in `web/src/components/admin/route.ts`, rendered by `AdminDashboard.tsx`; `AdminSiteAccess.tsx` is the closest existing example of a card-based tab.

## Goals / Non-Goals

**Goals:**
- One endpoint that returns every number with its usage state, decided on the server.
- One new tab component; the settings tab loses its section.

**Non-Goals:**
- No change to buying, assigning, unassigning, or webhooks.
- No assign / unassign actions on the new tab (they stay on the agent page).
- No change to the pool picker or to the `orphaned` endpoint it reads.
- No new data on Twilio's side (SMS capability, monthly price, sender status).

## Decisions

**New endpoint `GET /api/admin/wa-numbers` instead of widening `orphaned`.**
It returns `{ numbers: [{ phoneNumber, friendlyName, dateCreated, onTwilioAccount, status, assignment }] }` where `status` is `in_use_here | available | other_environment` and `assignment` is `{ agentInstanceId, agentType, accountantEmail, accountantName, displayName } | null`. The pool picker keeps `orphaned`, whose shape and meaning ("not assigned here") stay stable. Alternative: add assigned numbers to `orphaned` — rejected, the name would become false and the picker would need a filter.

**The usage state is one pure function.**
`classifyOwnedNumber({ assignedHere, ownerLabel, ownerExistsHere })` in `src/twilio/numberOwnership.ts` returns the status. The handler does the I/O (Twilio list, `wa_senders`, instance prefix lookup) and calls it per number. This keeps the rule in one named function and makes it unit-testable beside `numberOwnership.test.ts`. The existing `ownerElsewhere()` stays the single source of the "elsewhere" rule; the classifier takes its result.

**Accountant data comes from one widened query.**
A new `waSenders.listAllWithAccountant()` joins `wa_senders → agent_instances → users` and returns email, name and Hebrew name. The server picks the shown name (Hebrew name, else account name, else email) so the web has one string. Alternative: reuse the roster rows already loaded in `AdminDashboard` — rejected, it ties the tab to another screen's data.

**Numbers assigned here but not owned by the account are appended.**
The handler starts from Twilio's list, then adds every `wa_senders` row whose number is not in it, with `onTwilioAccount: false`, `dateCreated: null` and status `in_use_here`.

**Web: `AdminTwilio.tsx`, route `{ screen: 'twilio' }` → `#/twilio`.**
The tab button sits after "site access". Cards reuse the existing card styles in one column (`display: grid; grid-template-columns: 1fr`). The status shows as a badge: green for in use here, neutral for available, muted for another environment. The in-use card links with `navigate({ screen: 'agent', email, agentType })`. Release reuses `api.adminReleaseOrphanedWaNumber`, `ConfirmModal`, and the existing release strings; the orphan state, loader and markup are deleted from `AdminSettings.tsx`, and the `adminOrphanNumbers*` strings are replaced by `adminTwilio*` strings.

## Risks / Trade-offs

- [Each page load calls Twilio's number list once] → Same cost as the settings section today; the account holds few numbers. No caching.
- [A number assigned in two environments at once shows "in use here" in both] → This is correct for each environment's view; assignment already refuses to take a number another environment uses.
- [The `orphaned` endpoint and the new one both compute "elsewhere"] → Both call the same `ownerElsewhere()`.
