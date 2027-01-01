## Why

A press on "open the conversation" in a dashboard opens the workspace on the right client, but the list of clients in the sidebar stays at its top. The row of the open client is often far below the visible part, so the person must scroll the list to see which client is open. The same happens on a pasted client address and on a refresh.

## What Changes

- When a client is opened, the sidebar list moves by itself so that the row of that client is visible. This holds for every way a client is opened: a client link, a pasted or refreshed client address, the browser's back and forward buttons, and a press on a row.
- A row that is hidden or partly hidden is brought to the middle of the visible part of the list. A row that is already fully visible does not move the list.
- The list moves by itself only when a client is opened. A new order of the list (a message was sent or received) and a scroll of the person leave the list where it is.
- A client link opens the list with no filter: the search box empty, the color button "all", the tax advisor picker on "הכל", the questions button off, the deleted-clients switch off. So the row of the client is always in the shown list. Every other way of opening a client leaves the filters as they are.
- No change to the order of the list, to the server or to the data.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `client-list-order`: two new requirements — the row of the open client is shown when the client is opened, and a client link opens the list with no filter.

## Impact

- `web/src/components/Sidebar.tsx`: the list and the row of the open client are measured, and the list is moved once per opened client.
- `web/src/App.tsx`: a comment only. The client link page is drawn in place of the workspace, so the workspace and its filters are built anew after a client link; the new requirement relies on it.
- A new small file in `web/src/components/` with the rule "where the list must stand to show a row", and its test in `tests/` (added to the `test` script of `package.json`).
- `docs/agents.md`: one line next to the description of the client list.
- The copy of the app with fictional data (`permission-sample-app`) draws the same sidebar, so `npm run check:permission-sample` runs again.
- No API, no migration, no new dependency.
