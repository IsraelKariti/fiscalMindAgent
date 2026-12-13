## 1. Landing places of a file

- [x] 1.1 Add `web/src/components/fileOrigin.ts` with the pure function `fileOriginTargets(file, files)`: own chip, then the parent's chip (child only), then the message bubble (only when `message_id` is set). Verify with `npx tsc -p web --noEmit`.
- [x] 1.2 Add `tests/fileOrigin.test.ts`: a client-sent file, a fetched file, a child with its parent, a child whose parent is missing from the list, the parent of a split, a file with no `message_id`. Verify the test file passes.

## 2. The request

- [x] 2.1 In `web/src/components/ClientView.tsx` add `focusFile(fileId)` and `focusedFileId` beside `focusMessage` / `focusedMessageId` (same tab switch, one shared clear). Add both to `ClientTabContext` in `web/src/agents/types.ts`. Verify with `npx tsc -p web --noEmit`.
- [x] 2.2 In `web/src/agents/declarationOfCapital.tsx` pass `focusedFileId` to `Timeline` and `onFocusFile={ctx.focusFile}` to `DocumentsCard`. Verify the annual report agent compiles with the shared tabs (`npx tsc -p web --noEmit`).

## 3. The button on the documents card

- [x] 3.1 Add `showFileInConversation: 'הצגה בשיחה'` to `web/src/i18n.tsx`. In `FileActions` (`web/src/components/DocumentsCard.tsx`) add the third `icon-btn` after download, shown only when `file.message_id` is set and `onFocusFile` is given, not hidden by `readOnly`. Pass `onFocusFile` through `FileItem` and both row kinds. Verify in the browser that every file entry on the documents tab shows three icons with the Hebrew tooltip.
- [x] 3.2 Keep the chosen status tab of the card per client in a module-level map (the `lastViewedTab` pattern of `ClientView`). Verify: choose "קבצים ללא שיוך", open the conversation tab, return, and the card shows "קבצים ללא שיוך".

## 4. The timeline lands on the file

- [x] 4.1 In `web/src/components/Timeline.tsx` give `AttachmentChip` a `data-file-id` attribute and a `highlighted` prop; add the chip highlight style to `web/src/styles.css` (reuse the `bubble-highlight` keyframes). Verify with `npx tsc -p web --noEmit`.
- [x] 4.2 Change `focusHoldRef` to hold a CSS selector, and make the resize follower re-centre that element. Verify the existing jump from a "stated in chat" note still scrolls to its message and highlights the bubble.
- [x] 4.3 Add the `focusedFileId` effect: take the first target of `fileOriginTargets` that exists in the list, unpin the follow, scroll it to the centre, highlight it for 2 seconds, then report the request as handled. When no target exists, report it as handled and do nothing else. Verify by clicking the button on a file the client sent: the conversation opens on that message and the chip glows.
- [x] 4.4 For a child file with the code-steps toggle on and the trace not loaded yet, keep the request until the trace arrives or fails, then resolve it. Verify as an admin with the toggle on: the jump lands on the child's chip under the `validate_file_split` row; with the toggle off it lands on the parent's chip.
  - Note (2026-12-13): the request for a message and the request for a file now share one clear (`clearFocusedMessage` clears both); only one of the two is open at a time.

## 5. Check and commit

- [x] 5.1 Local browser check (headless, as the local UI check does) on a client that has a sent file, a split file and a downloaded file: each of the scenarios in the spec lands where the spec says, for an accountant and for an admin with the code-steps toggle on. If the dev stack is not running, ask the owner to start it.
  - Note (2026-12-13): checked with a headless browser on the running dev stack, 11 of 11 cases. The local database holds no split file and no downloaded file, so the check added them to the API answers inside the browser only (a split file with two children, its `validate_file_split` step, a downloaded file on a delivered agent message, a small image, a file with no message); the database was not changed. The sent file and the "stated in chat" note are real local rows.
- [x] 5.2 Run `npm run typecheck` and `npm test`; verify both pass.
  - Note (2026-12-13): `tests/fileOrigin.test.ts` is added to the `test` script of `package.json` (the script lists its files by name). The module reads `CSS.escape` off `globalThis`, because the root typecheck compiles it without the DOM types.
- [x] 5.3 Add a row for the new jump to the workspace UI part of `docs/agents.md` (where the "stated in chat" jump is described, if it is; otherwise next to the documents tab). Verify the doc names `fileOriginTargets`.
- [x] 5.4 Commit and push per the Git workflow in `CLAUDE.md`; verify `git status` is clean for the files of this change.
