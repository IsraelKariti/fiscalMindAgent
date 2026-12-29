## Why

A limited admin who views an accountant's workspace sees a yellow notice at the top of every screen: "גישה מוגבלת: אתם רואים ומשנים רק את מה שההרשאות שלכם מתירות". In the admin panel he sees a yellow "גישה מוגבלת" badge in the top bar. Both are useful the first time and annoying after that, because they never go away. The owner asked for a button on each that hides it for good.

## What Changes

- The yellow notice of a workspace under "view as" gets a button: "הבנתי, אל תציגו שוב" (understood, don't show again).
- The yellow "גישה מוגבלת" badge in the top bar of the admin panel gets a small close button with the same meaning.
- The two share one choice: a press on either one hides both. The person says "understood" once.
- After the press neither is shown to that person again in that browser: not after a reload, not in the workspace of another accountant, and not in a later "view as" session.
- The choice is kept in the browser, per person. Another person who signs in on the same browser still sees both, and the same person on another browser sees them once more.
- Hiding them changes nothing else: what the person may see and do stays the same, and a refused action still shows the Hebrew "no permission" message.
- Kept as today: the notice of a staff viewer.
- No server change, no new route, no migration.

Decision recorded here, as the change has no design file: the choice is stored in the browser (`localStorage`) and not on the server. It is a display preference of one screen; a server column and a route for it would need a permission row and a "view as" map row for no gain.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-permissions`: the requirement "The screens show a person only what his permissions allow" says today that the workspace under "view as" shows a fixed mark. It now says the admin panel shows a mark and the workspace shows a notice, and the person can hide both for good with one press.

## Impact

- `web/src/components/Workspace.tsx`: the notice and its button.
- `web/src/components/AdminDashboard.tsx`: the badge and its close button.
- A new small file `web/src/components/limitedNotice.ts` that reads and writes the choice, with a unit test (`tests/limitedNotice.test.ts`, added to the `npm test` list).
- `web/src/i18n.tsx` (the button text) and `web/src/styles.css` (the button inside the notice and inside the badge).
- `docs/agents.md`: the sentence on the "גישה מוגבלת" mark.
- `openspec/specs/admin-permissions/spec.md` (at archive).
- Not touched: the server, the staff viewer notice.
