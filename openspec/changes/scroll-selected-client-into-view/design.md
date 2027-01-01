## Context

See proposal.md for the motivation.

- The list is the `<ul class="client-list">` of `web/src/components/Sidebar.tsx`. It is the element that scrolls (`.sidebar-scroll > .client-list` has `overflow-y: auto`). The heading, the search box and the color buttons above it do not scroll.
- `Sidebar` receives `clients` and `selectedClientId` from `Workspace.tsx`, which reads the id from the address. On a fresh page the id is known before the clients are loaded.
- The list takes a new order without a reload when a message is sent or received (spec `client-list-order`). The same component is drawn in the copy of the app with fictional data, where a `Gate` wraps the list.
- No code moves this list today. `scrollIntoView` is used elsewhere (`Timeline.tsx`, the admin agent type tabs).

## Goals / Non-Goals

**Goals:**
- One move of the list per opened client, at the moment its row is first in the shown list.
- The rule "where must the list stand" is a pure function with a test.

**Non-Goals:**
- No way of opening other than a client link changes the filters. A pasted workspace address, a refresh and the back button leave the search, the color buttons and the tax advisor picker as they are.
- The list does not follow the open client when the order changes.
- No animation and no mark that blinks.

## Decisions

**1. Move the list by its own `scrollTop`, not with `scrollIntoView`.**
`scrollIntoView` also scrolls every ancestor that can scroll, and in the monday embed that can move the page around the app. Setting `scrollTop` of the `<ul>` touches the list only. It also lets the rule live in a pure function.

**2. The rule is one pure function in its own file.**
`web/src/components/rowIntoView.ts` exports `scrollTopToShowRow(list, row)`. It receives the visible height and the current `scrollTop` of the list, and the top and the height of the row inside the list. It returns `null` when the row is fully visible, and otherwise the `scrollTop` that puts the row in the middle, never below 0. The browser limits the value at the end of the list. Alternative considered: the nearest edge (`block: 'nearest'`). Rejected: after a client link the row would sit on the lower edge, with no rows under it, and the owner's picture of the wanted result shows the row in the middle.

**3. Move once per opened client, remembered in a ref.**
A layout effect in `Sidebar` depends on `selectedClientId` and on the shown list. A ref holds the id of the client the list was last moved for.
- The id changed, or its row is in the shown list for the first time: measure, apply the rule, store the id in the ref.
- The id is the one in the ref: do nothing. This is what keeps the list still on a new order and on a change of a row.
- The id is empty (the settings screen, the overview): clear the ref.
- The row is not in the shown list: do nothing and do not store the id, so the move happens when the row appears.

A layout effect, and not an effect, so the list is in its place before the first paint and does not jump.

**4. The row is found by a ref on the `<li>` of the open client, the list by a ref on the `<ul>`.**
The top of the row inside the list is computed from the two `getBoundingClientRect` values plus `scrollTop`, so a wrapper around the list (the `Gate` of the sample app) does not change the result.

**5. A client link clears the filters because the workspace is built anew, with no new code.**
The owner decided that a client link opens the list with no filter. This already holds by the way the link works, and the change makes it a requirement and protects it:
- `App.tsx` draws `ClientLinkPage` in place of the workspace for a client link. So `Workspace` and `Sidebar` are removed from the screen, and in the common case the page is also reloaded.
- The filters are plain state of these two components: the search text, the color button, the tax advisor choice and the questions button in `Sidebar`, the deleted-clients switch in `Workspace`. A component that is built anew starts with all of them cleared.
- The tax advisor picker starts on "אני" only for a staff viewer. A client link is for admins only, and an admin who views as the accountant starts on "הכל".

The change adds a comment at the client link block of `App.tsx` that names this requirement, and a browser check. Alternative considered: a rule in `Sidebar` that clears the filters whenever a client is opened by an address and its row is hidden. Rejected: the workspace address after a client link is an ordinary address, so the rule would also fire on the back button and erase a search the person typed.

## Risks / Trade-offs

- [A later change keeps the workspace on the screen under the client link page, and the filters stay] → The comment in `App.tsx` and the scenario "Filters were set in the same tab" of the spec, which the browser check of the tasks repeats.

- [A press on a partly hidden row moves the list to the middle, and the row changes place under the pointer] → It happens only for a row that is cut by an edge, and the result is the whole row in view. Accepted.
- [The person searches, and later clears the search, while a client that was opened from a link was never in the shown list] → The list moves to that row once. This is the rule of the spec, and it happens only once per opened client.
- [The list is measured before it has its height, on the first paint] → The effect runs again when the shown list changes, and the ref is stored only after a real measure of a row that exists.
