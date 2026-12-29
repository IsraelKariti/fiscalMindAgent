## 1. The choice in the browser

- [x] 1.1 Add `web/src/components/limitedNotice.ts`, with no browser or React import at load: `isLimitedNoticeHidden(email, storage)` and `hideLimitedNotice(email, storage)`, over a key that holds the lower-cased email of the signed-in person (`fm.limitedNoticeHidden.<email>`); a missing email or a storage that throws reads as "not hidden" and writes nothing. Verify with 1.2.
- [x] 1.2 Add `tests/limitedNotice.test.ts` and its entry in the `npm test` list of `package.json`: not hidden at first; hidden after the write; kept for the same email in any casing; not hidden for another email; a storage that throws is "not hidden". Verify: `node --import tsx --test tests/limitedNotice.test.ts` passes.

## 2. The notice

- [x] 2.1 In `web/src/i18n.tsx` add the button text `limitedNoticeDismiss`: "הבנתי, אל תציגו שוב". Verify: `npx tsc -p web --noEmit` passes.
- [x] 2.2 In `web/src/components/Workspace.tsx` show the limited-access notice only while it is not hidden for `userEmail`, with the button at its end; a press stores the choice and hides the notice at once. Leave the staff viewer notice as it is. Verify in the browser check of 3.1.
- [x] 2.3 In `web/src/styles.css` lay the notice out as one row with the text first and a small button at the end, wrapping on a narrow screen; do not change `.viewer-notice` for the staff notice. Verify in the browser check of 3.1 that the text and the button sit in one row, right to left.

- [x] 2.4 In `web/src/components/AdminDashboard.tsx` show the "גישה מוגבלת" badge of the top bar only while the choice is not hidden for `userEmail` (the same helper and the same key as the workspace notice), with a small close button inside it whose `title` and `aria-label` are the text of 2.1; a press stores the choice and hides the badge at once. Style the button in `web/src/styles.css` so the badge keeps its height. Verify in the browser check of 3.1.

## 3. Check and docs

- [x] 3.1 Check in a headless browser against the running dev stack, with a test person who is a limited admin with `view_as.start` and its needed rows: the admin panel shows the "גישה מוגבלת" badge with its close button, and under "view as" the notice shows with its button; after a press on the notice it is gone, after a reload it is still gone, and the admin panel shows no badge; in a second browser context for the same person both show again, and there a press on the badge hides the badge and the notice; in the first context signed in as another limited admin both show. Remove the test people afterwards.
- [x] 3.2 Update the sentence on the "גישה מוגבלת" mark in `docs/agents.md` ("Admin permissions", "The screens"): the badge of the admin panel and the workspace notice can be hidden for good with one press, per person and per browser (`limitedNotice.ts`). Verify by reading the paragraph.
- [x] 3.3 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`; all pass. Commit and push per the git workflow.
