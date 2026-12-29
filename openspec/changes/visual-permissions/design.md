## Context

See `proposal.md` for the motivation, and the mock-up (https://claude.ai/artifact/JvFqJQWrihQhPcVqtfaADK) for the look the owner agreed.

What the code looks like today:

- `web/src/components/admin/AdminPerson.tsx` draws the person page: the access level buttons, then one box per group of `catalog.sections`, each with `PermissionSwitchRow` rows. `toggle(key)` computes the next set with `switchOn` / `switchOff` (`permissionSwitches.ts`), opens the warning dialog when more than one row goes off, and `apply()` saves the whole set through a queue. This logic is correct and stays.
- The screens decide what to show with `useViewer().can(key)` (`web/src/agents/ApiContext.tsx`): 114 uses in 40 files. Most are `can('x') && <element>`; some gate a request or pass `undefined` as a handler.
- Every screen imports the one global `api` object of `web/src/api.ts` (73 component files). All its calls go through `request()` and the module-level `transport`. Two components open an `EventSource` (`Workspace.tsx`, `ClientView.tsx`).
- The admin dashboard and the workspace are routed by the hash of the address (`useAdminRoute`, `workspaceRoute.ts`).
- The server sets framing headers only on `/monday-object`; the main document of the app can be framed by its own origin.
- The tests are `node --test` files with no browser DOM. Playwright is a dev dependency.

## Goals / Non-Goals

**Goals:**

- The sample is the app's real screens, so it looks like the app and stays like it.
- The save logic, the dependency rules and the dialog of the person page are reused as they are.
- The change can ship in steps: a permission the sample does not draw yet is a row of the box, so the page is whole after every step.
- The normal app behaves exactly as today.

**Non-Goals:**

- No change to the server, the catalog, the keys, the guards, the "view as" map or the audit rows.
- No sample of what an accountant sees in his own account outside "view as", and no sample of the monday embed.
- No sample on a phone layout beyond what the real screens already do.
- No way to edit the fictional data from the app.

## Decisions

### 1. The sample is the real screens with fictional data, not a drawn copy

A drawn copy (what the mock-up is) must be redrawn by hand every time a screen changes, and the owner already rejected drawings that did not look like the app. The real components, fed fictional data, cannot drift in layout.

Alternative considered: static screenshots with click areas on top. Rejected: they go out of date the same way, they cannot show a held and a not held state per part, and they would hold real data unless staged by hand.

### 2. The sample runs in a frame that loads the same web app in "sample mode"

The person page hosts an `<iframe>` of the app's own document at a fixed path (`/permission-sample`, served by the existing SPA fallback), with a hash route like the real app.

Why a frame and not the same React tree:

- 73 files import the global `api`. In the same tree a fictional `api` would need a context threaded through all of them. In a frame the module is loaded a second time, so the frame's own `api` can answer from fictional data while the person page keeps the real one for its saves.
- The hash router, the modals (drawn on the document body) and the global styles all work unchanged inside their own document.
- The fictional data can never reach a real request, and a real answer can never reach the sample: the two do not share module state.

Alternative considered: an `ApiProvider` context and rendering `AdminDashboard` inline. Rejected for the size of the refactor and because modals and hash routes of the sample would collide with those of the real page.

### 3. Sample mode is decided once, at start, from the path

`main.tsx` checks `location.pathname === '/permission-sample'` before the first render and calls one function that:

- replaces the transport of `api.ts` with the sample transport (decision 4);
- makes `App` skip the sign-in request and render the admin shell or the workspace shell directly, with a fictional "me";
- provides a viewer whose `can()` is always true and whose `limited` is true: the app as a limited admin with every permission sees it, so controls that only a full admin has do not appear (they cannot be given).

Opening `/permission-sample` directly, outside the person page, shows fictional data with every part grey and no way to save: harmless.

### 4. A sample transport that never touches the network

`request()` in `api.ts` gets one seam: when a sample transport is set, a `GET` is answered from a table of path patterns to fictional answers, and every other method is refused locally without sending. `tokenizedUrl()` consumers (the two `EventSource` uses, file views, downloads) get a guard: in sample mode no stream is opened and file links are inert.

The fictional answers live in `web/src/sample/fixtures/`, one file per screen, and are written against the answer types of `api.ts` with `satisfies`, so `npm run typecheck` fails when an answer type changes and a fixture does not. A `GET` with no fixture answers `404`, the screen shows its own empty or error state, and dev mode logs the path. The fixtures are in a chunk of their own, loaded only in sample mode.

All names, addresses and numbers are fictional (`@example.com`, the `+972 50-000-00xx` range). Dates are built from "now" so the sample never looks old.

### 5. One component, `Gate`, marks what a permission shows or hides

New in `web/src/agents/`: `<Gate permission="accountants.add">…</Gate>` (and `anyOf` for `canAny`).

- Normal app: it renders its children when `can(key)` is true, and nothing otherwise. The same result as `can(key) && …` today.
- Sample mode: it always renders its children, adds `data-permission`, the held / not held class, `role` and label for a screen reader, makes the element focusable, and catches the press in the capture phase so the real handler never runs. The press is sent to the page (decision 6).
- `kind="place"` for a tab: the press is not caught (the tab opens), only the mark is drawn. The tab rows (`ADMIN_TABS`, the client tabs, the settings tabs) are places.
- `shownAlways` for a control the normal app shows to everybody and switches off without the permission (`disabled={!canChange}`): the gate hides nothing in the normal app, and in the sample it marks the control and catches its press.
- The client list is both a permission (`see.clients`) and the way to a client. Its rows are a place (a press opens the client), and the search box and the status buttons above it are the control of the permission: they exist only with the list.
- A tab of the account settings that two permissions open (the test tab) is named by the first of them, the test client form.

The 114 uses are moved to `Gate` where they show or hide an element. A `can()` that only gates a request or a handler stays, and gets a `Gate` around the element that the handler belongs to when there is one. In sample mode `can()` is true, so requests the screens send are answered by fixtures.

Alternative considered: no refactor, and a table of CSS selectors per permission. Rejected: selectors break silently when a screen changes, which is the drift this change exists to remove.

### 6. The page and the frame talk with messages; the page keeps the logic

The frame is only a view. `AdminPerson` stays the owner of the access, the save queue and the dialog.

- Page to frame: `{ held, fullAdmin, editable }` after load and after every change.
- Frame to page: `{ pick: key | null }` for a pressed part (null for a pressed tab or another screen; see the correction below), `{ place: key }` when the open place changes (derived from the route with the existing `screenPermission(route)`, and its workspace twin), `{ hover: key | null }` for the sentence line, `{ height }` from a `ResizeObserver` so the frame takes the height of its content and never scrolls inside.

Both sides check `event.origin === location.origin` and that the source is the expected window. Nothing new is saved or computed.

**Correction after the first build (the owner's rule): no press inside the sample changes a permission.** The first build let a press on a part switch its permission. With the rule "a permission switches on what it needs", a press on the route switch of a site, on a tab the person did not hold, also gave the tab, with no word before it. Now the frame has no message that changes access. A press on a part sends `pick`: the bar of the page speaks of that permission (`picked ?? place`), the part gets the green line, and the bar says which other permissions its button would switch together with it. The one button of the bar runs the existing `toggle(key)`. The page sends `picked` back with the access, so the frame draws the green line on the part and not on the open tab. A pressed tab, another address or another client tab sends `pick: null`.

### 7. The bar, the place switch and the sentence line are part of the page, outside the frame

Order on the page: the person card, the access level card, then the sample block: the place switch ("לוח הניהול" / "חשבון של רואה חשבון"), the bar of the open place with its one button ("מתן גישה" / "ביטול גישה"), the sentence line, the frame; then "remove admin". The rows of the permissions the sample does not draw are a third button of the place switch, "הרשאות ניתוח" (the `data.*` rows) and "הרשאות אחרות" (the rest), asked for by the owner in place of one tab "הרשאות בלי תמונה": a press shows the cards of the tab in place of the bar, the line and the frame, and the frame stays loaded, so the sample is where the admin left it. The three are drawn as tabs joined to one box (`perm-sample-tab`, `perm-sample-panel`), not as three buttons: as buttons it was not clear that they are three separate views of which one is open. (The first build drew these rows as a closed box under the sample; the owner asked for the third button. Below, "the box" means these rows.) Nothing is drawn between the tab row and the screen, because both are inside the frame. The bar and the sentence line are one thin row (`perm-sample-top`) that sticks to the top of the scrolling area: the owner first asked that it scroll with the page, because the first, tall version covered the tabs, and then asked for it back at the top, small and without the sentence of the open tab. The bar holds a switch (`role="switch"`, the `perm-switch` of the rows), not a state badge next to a "give / cancel" button: the owner found the pair redundant, and a switch is the usual control for one on/off setting that is saved at once (Nielsen Norman Group's toggle switch guidelines, Material, Apple, GitHub Primer). In the card of the sample a switch that is on is purple, as a held permission. The place switch sets the frame's address to the admin shell or to the workspace of a fictional accountant.

### 8. `DRAWN_PERMISSIONS`: the list that splits the sample from the box

`web/src/sample/drawnPermissions.ts` lists every key the sample draws, with the sample route where its part is shown. The box of rows shows the catalog keys that are not in it. So:

- a new catalog key with no entry is a row of the box at once (spec: "A new permission");
- the work can ship screen by screen: a key moves from the box to the sample when its screen is done;
- `data.*` keys are never listed.
- a key whose control the app never shows, or shows only inside a dialog, is not listed either and stays a row of the box. Found while building: `ws.client.add` (both agent types take their clients from an import only, so no add button is shown), `ws.client_sources.import` (both agent types turn the "import now" button off), `see.fetch_evidence` (it only opens a part of the step dialog), `wa.templates` (no control in the web app).
- the list is kept in one file per group of screens (`web/src/sample/drawn/`), next to the fictional data of the same group (`web/src/sample/fixtures/`), and the walk can open one group alone (`--group`).

Two checks keep the list true: a `node --test` file (each listed key is a catalog key, is not a `data.*` key, and is the `permission` of a `Gate` or of a tab table in the web sources), and a Playwright walk (`npm run check:permission-sample`) that opens each listed route of the built web app and fails with the key when no element with that `data-permission` is on it. The walk needs no sign-in and no server data, since sample mode sends nothing.

### 9. The two marks are drawn by styles of the sample document

Held: the element's own look plus a 2px solid outline in the purple of the app (`--primary`); a held tab also gets a light purple fill. Not held: grey (`saturate(0)`), a 2px broken outline, lower contrast. The open tab (`aria-selected`) gets a green outline in place of it, solid when held and broken when not, and is not greyed, since the grey would hide the green. The owner asked for this split after the first build: green says "open now", purple says "has access". The bar above the sample speaks of the open tab, so it has the same green line. An open place that is not held puts the grey on its screen. The outline is solid or broken, so the states differ without color. The styles apply only under the sample root class, so the normal app is untouched.

## Risks / Trade-offs

- [The refactor to `Gate` touches 40 screen files] → It is mechanical and has one behavior in the normal app. `tests/viewAsPermissions.test.ts` and `tests/adminRoutesGuarded.test.ts` guard the server side, which does not move. Do it file by file with a typecheck after each group, and check the real app as a limited admin before the sample is wired.
- [A fixture goes stale and a screen of the sample shows its error state] → Fixtures are typed against the answer types; the Playwright walk fails when a listed part is no longer shown.
- [A part exists only for some data (the "activate" button of an accountant who is not activated, a failed message with "retry")] → The fictional data holds one item per such state; the route in `DRAWN_PERMISSIONS` points at it. A part that cannot be staged stays a row of the box.
- [A control inside a dialog cannot be reached, because the button that opens the dialog is itself a part] → When the opener and the dialog action are the same permission, the opener is the control. When they differ, the inner permission stays a row of the box in the first version.
- [The frame loads the app a second time] → The files are already cached; the fixtures are a separate small chunk; the frame is created when the sample block scrolls into view.
- [Fictional data could be mistaken for real] → The sample block says in words that the data is not real, and every address is `@example.com`.
- [Two saves race when the owner presses fast] → Unchanged: the existing save queue of `AdminPerson` orders them.

## Migration Plan

No data migration. The order of work keeps the page whole at every step:

1. `Gate` and the refactor, with no visible change.
2. Sample mode with the admin shell and the accountants screens; the person page shows the sample and the box, and `DRAWN_PERMISSIONS` holds only what is ready.
3. The other admin screens, then the account of an accountant, each moving its keys from the box to the sample.

Rollback is a revert of the web build; nothing is stored.

## Open Questions

- Which of the permissions inside dialogs (for example buying a number) are worth a staged state of their own, and which stay rows of the box. This can be decided screen by screen during the work and does not change the approach.
