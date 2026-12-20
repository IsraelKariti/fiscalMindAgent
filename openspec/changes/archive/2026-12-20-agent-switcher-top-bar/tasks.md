## 1. Top line with the logo and the agent picker

- [x] 1.1 Create `web/src/components/AgentSwitcher.tsx`: the top line with a tabs slot, the agent picker (open agent's icon and name) and the FiscalMind logo and name at the left end. Move the `AgentOption` type here. Export a context that gives the slot element to the screens. Verify `npm run typecheck` passes.
- [x] 1.2 Add the picker's list: opens below on click, lists every agent with icon and name, check mark on the open one, closes on a second click, a click outside and Escape; choosing another agent calls the switch handler, choosing the open one only closes. Verify by reading the handlers against each scenario of the picker requirement in the `agent-switcher` spec.
- [x] 1.3 Render the picker as a plain label (a `div`, no arrow) when no agent options are passed. Verify `npm run typecheck` passes.
- [x] 1.4 In `Workspace.tsx`, wrap the main area in a column with the top line above `main.main` and provide the slot context around the screens; pass the open agent, the options (same rule as today: not pinned and more than one agent) and the switch handler. Verify `npm run typecheck` passes.
- [x] 1.5 Add the styles in `web/src/styles.css`: the column, the line (24px side padding, 1440px maximum width, centered, bottom border), the picker button with hover and open highlight, its list; shrink the top padding of `.main` so the gap between the tabs and the first panel stays as today. Verify `npm run build:gui` succeeds.

## 2. Tabs on the top line, with the arrow for tabs that do not fit

- [x] 2.1 Add the pure function `web/src/components/tabFit.ts` (tab widths, free width, arrow width, open tab index → visible tab indexes) and `tests/tabFit.test.ts` covering: all fit, some hidden, open tab hidden takes the last visible place, a wide open tab drops more tabs, only the open tab fits. Add the test file to the `test` script in `package.json`. Verify `npm test` passes.
- [x] 2.2 Create the shared tab component (`web/src/components/TabLine.tsx`): draws its tabs into the top line's slot through a portal, measures tab widths with a hidden copy, watches the slot width, shows the tabs `tabFit` returns and the downward arrow after them, and opens the list of hidden tabs (name, admin chip, badge; closes on a second click, a click outside and Escape). The arrow carries a badge mark when a hidden tab has a badge. Add the arrow's hover title to `web/src/i18n.tsx`. Verify `npm run typecheck` passes.
- [x] 2.3 In `ClientView.tsx`, replace the own `.client-tabs` row with the shared tab component (same tabs, admin chip, badge, `selectTab`); keep drawing no tabs when the screen has a single tab. Verify `npm run typecheck` passes and the client screen's grid rows still give the tab pane the full height (`.client-view.dashboard` no longer has a tab row).
- [x] 2.4 In `Settings.tsx`, replace the own `.client-tabs` row with the shared tab component and keep the title "הגדרות" as the first element of the page column. Verify `npm run typecheck` passes.
- [x] 2.5 Add the styles for the arrow button, its badge mark and its list; make sure tabs never wrap. Verify `npm run build:gui` succeeds.

## 3. Account menu cleanup

- [x] 3.1 In `Sidebar.tsx`, remove the brand box, the agent rows, the single agent label and the "all agents" item from the account menu; show the divider only when the "viewing as" box is above the settings item. Remove the props `agentName`, `agentIcon`, `agentOptions`, `activeAgentId`, `onSwitchAgent`, `onShowAgents` and the icons that are no longer used. Verify `npm run typecheck` passes.
- [x] 3.2 In `Workspace.tsx`, stop passing the removed props and delete the unused `showAgentsHome`. Verify `npm run typecheck` passes.
- [x] 3.3 Remove CSS rules that only the removed menu parts used (`.account-menu-brand`, `.account-menu-agent`), after a search shows no other user. Verify `npm run build:gui` succeeds.

## 4. Check in the browser

- [x] 4.1 With the user's dev stack running, open the workspace of an account with two agents in headless Playwright (minted cookie, as in earlier local UI checks). Verify by screenshot: the logo and the agent picker at the top left, on the same line as the tabs, on a client screen, on the settings page and on an agent with no clients.
- [x] 4.2 In the same session, open the picker, switch to the other agent, and verify the client list and the picker's name change; verify Escape and a click outside close the list.
- [x] 4.3 Under admin view-as (most tabs), narrow the window until tabs do not fit. Verify by screenshot: the arrow appears after the last visible tab, no tab is under the picker, the list shows the hidden tabs, choosing one opens it and shows it on the line; widen the window and verify the arrow goes away.
- [x] 4.4 Open the account menu and verify by screenshot that it shows only settings and logout (plus the "viewing as" box under view-as) and no agent.
- [x] 4.5 Open an account with one agent and verify the picker is a plain label. Check a 768px-high window: the conversation tab has the same height as before the change.
- [x] 4.6 Run `npm run typecheck` and `npm test`, then commit and push per the Git workflow.
