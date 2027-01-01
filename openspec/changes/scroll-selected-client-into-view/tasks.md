## 1. The rule

- [x] 1.1 Add `web/src/components/rowIntoView.ts` with `scrollTopToShowRow(list, row)` as design.md decision 2 describes it. Verify: `npm run typecheck` passes.
- [x] 1.2 Add `tests/rowIntoView.test.ts` and add it to the `test` script of `package.json`. Cases: a fully visible row gives `null`; a row below the visible part gives the middle position; a row above it gives the middle position; a row cut by the lower edge and a row cut by the upper edge give a position; a row near the top of the list never gives a value below 0. Verify: `node --import tsx --test tests/rowIntoView.test.ts` passes.

## 2. The sidebar

- [x] 2.1 In `web/src/components/Sidebar.tsx`, put a ref on the `<ul class="client-list">` and a ref on the `<li>` of the open client, and add the layout effect of design.md decision 3, which sets the `scrollTop` of the list from `scrollTopToShowRow`. Verify: `npm run typecheck` passes.
- [x] 2.2 Check in a browser against the local dev stack (the user runs it), with a list longer than the sidebar: open the address of a client low in the list and read that the top and the bottom of its row are inside the visible part of the list; refresh and read the same; press a fully visible row and read that `scrollTop` did not change; scroll the list, let another client's message arrive (or change the order by a sent message) and read that `scrollTop` did not change.
- [x] 2.3 In `web/src/App.tsx`, add to the comment of the client link block that the client link page is drawn in place of the workspace, so the filters of the list start cleared after a client link (openspec `client-list-order`), and that the workspace must not stay on the screen under it. Verify: the comment is there and `npm run typecheck` passes.
- [x] 2.4 Check in a browser against the local dev stack, as an admin who views as an accountant: type a search text that does not match a client low in the list, press the red color button, then open the client link of that client in the same tab. Read that the search box is empty, that the color button "all" is pressed, and that the row of the client is inside the visible part of the list and marked. Repeat with the deleted-clients switch turned on before the link, and read that the live list is shown.
- [x] 2.5 Run `npm run check:permission-sample` (the sample app draws the same sidebar). Verify: it passes.

## 3. Docs and the full checks

- [x] 3.1 Add one line to `docs/agents.md`, next to the description of the client list of the workspace: the list shows the row of the open client when a client is opened (openspec `client-list-order`). Verify: the line is there.
- [x] 3.2 Run `npm run typecheck` and `npm test`. Verify: both pass.

## 4. Owner check

- [ ] 4.1 After the deploy, the owner presses "open the conversation" of a client in a dashboard on production and confirms that the row of that client is visible and marked in the list with no scroll.
