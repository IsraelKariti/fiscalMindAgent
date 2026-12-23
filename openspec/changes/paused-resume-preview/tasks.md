## 1. Rules

- [x] 1.1 Create `web/src/components/pausedView.ts` with the pure rules `pausedLine` (nothing / paused / overdue / declined) and `resumeTiming` (`scheduled` / `send_now` / `awaiting_approval`), as described in design decisions 1 and 2; verify with `npm run typecheck`
- [x] 1.2 Add `tests/pausedView.test.ts` and list it in the `test` script of `package.json`. Cases for `pausedLine`: paused with a preserved message, paused with none, declined, overdue, held first message being drafted (no line), failed first draft (no line), not paused (no line), goal complete (no line). Cases for `resumeTiming`: time ahead, time passed, time exactly now, awaiting approval with time ahead, awaiting approval with time passed. Verify with `npm test`

## 2. Paused line in the timeline

- [x] 2.1 In `web/src/components/Timeline.tsx` draw the "scheduled" divider and the scheduled bubble only when the client is not paused, and remove the `paused` branches inside the bubble (note, icon, Resume button, the `paused` class); verify with `npm run typecheck`
- [x] 2.2 Draw the one paused line from `pausedLine` for both paused cases (with and without a preserved message), with the Resume button hidden for a read-only view; verify by opening a locally paused client that has a preserved message and seeing only the pause icon, "מושהה" and the Resume button
- [x] 2.3 In `web/src/i18n.tsx` add the string for the paused line and delete `pausedScheduledNote`, `declinedScheduledNote`, `overdueScheduledNote` and `pausedNotice`; in `web/src/styles.css` delete the `.timeline-item.paused .bubble-scheduled` rule; verify that a search of `web/src` finds no use of the deleted names and that `npm run typecheck` passes

## 3. Resume modal

- [x] 3.1 Create `web/src/components/ResumePreviewModal.tsx` (portaled to `<body>`, Hebrew, RTL): title, the message text with `dir="auto"` (and the subject for an email, or the "draft not available" line when the text is missing), the timing block for the three cases of `resumeTiming`, cancel and confirm; add its strings to `web/src/i18n.tsx` and its message-box style to `web/src/styles.css`; verify with `npm run typecheck`
- [x] 3.2 In the modal, recompute `resumeTiming` on a short interval and again in the confirm handler, and do not resume when the handler finds `send_now` while the modal was last drawn as `scheduled` (design decision 4); verify by opening the modal on a client whose planned time is one minute ahead, waiting, and seeing the wording switch and the first confirm press only redraw
- [x] 3.3 In `web/src/components/Timeline.tsx` make Resume open the modal when a preserved message exists and resume at once when none exists; pass the live `nextScheduled` to the modal so it follows refreshes and closes when the message disappears; remove `requestResume`'s past-due branch, the `confirmingResume` `ConfirmModal` and the strings `resumePastDueTitle` and `resumePastDueNote`; verify with `npm run typecheck` and by pressing cancel (client stays paused) and confirm (client resumes) on a local client

## 4. Dashboard tile

- [x] 4.1 Add a `paused` prop to `web/src/components/StatTiles.tsx` and pass `ctx.client.paused` from `web/src/agents/declarationOfCapital.tsx`; for a paused client with an open goal show "מושהה" as the tile value and leave out the hour; verify by opening the dashboard tab of a locally paused client with a preserved message and seeing no date and no hour on the "next follow-up" tile

## 5. Docs and end-to-end check

- [x] 5.1 Update the paused-note sentence in `docs/agents.md` (first-message approval paragraph) and the "Past-due warning before the resume" row of `docs/pipeline.md` to name the paused line and the Resume modal; verify that neither file still mentions the paused note with a planned time
- [x] 5.2 Run `npm run typecheck` and `npm test`; verify both pass
- [x] 5.3 Check the screen in a headless browser against the user's running dev stack, on a local test client whose client read is patched in the browser to each state and whose write requests are blocked (so nothing is really paused, resumed or sent): paused with a message planned ahead (line only; modal shows text and time; cancel keeps the client paused; confirm sends one resume request), paused with the planned time passed (modal warns, confirm label says resume and send now), message waiting for the admin (badge and statement in the modal, no warning), nothing preserved (no modal, one resume request), the time passing while the modal is open (first press only redraws, second press resumes; the wording also switches by itself), a deleted client (line without Resume), a not-paused client (scheduled bubble unchanged) and the dashboard tile; verify by the script's assertions and screenshots
- [ ] 5.3b Owner check with a real resume on a local test client (the server code is unchanged, so this only confirms the whole path): resume a paused client whose message is planned ahead and see the scheduled bubble come back with the same time; resume one whose time passed and see the same text arrive on WhatsApp; resume one with nothing preserved and see the agent draft
- [x] 5.4 Check the two stopped states on a local client: due date passed and declined, each with a preserved message; verify the line shows the stop's explanation with no planned time and that Resume opens the modal
- [x] 5.5 Open the paused client as admin view-as and verify the paused line and the modal; open a deleted paused client as admin and verify the line has no Resume button (both done in the headless check of 5.3)
- [ ] 5.5b Owner check: open the same paused client as a staff viewer; verify the paused line and the modal are the same as for the accountant, and that confirm resumes
- [ ] 5.6 Run `npm run build:gui` and open the client in the monday widget; verify the paused line and the Resume modal work there too
