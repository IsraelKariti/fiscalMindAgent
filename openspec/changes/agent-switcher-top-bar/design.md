## Context

See proposal.md for the motivation.

Current state, as read in the code:

- `Workspace.tsx` renders `.app > .layout > [Sidebar, main.main]`. `.layout` is a flex row. `.main` scrolls on its own (`overflow-y: auto`, padding 24px). The page is RTL (`<html dir="rtl">`), so the sidebar is on the right and the main area's left edge is the screen's left edge.
- `Sidebar.tsx` holds the account menu. It receives `agentName`, `agentIcon`, `agentOptions`, `activeAgentId`, `onSwitchAgent` and `onShowAgents`. `Workspace` builds `agentOptions` only when the account has more than one agent and the surface is not locked to one type (`pinnedAgentType`). `Workspace` never passes `onShowAgents`, so the "all agents" item never renders; `showAgentsHome` in `Workspace.tsx` is unused.
- Switching calls `enterAgent(next)`, which navigates to `{ kind: 'agent', agentId }`. The existing route logic then restores that agent's last screen. This stays as is.
- The first line differs per screen. `ClientView.tsx` draws its own `.client-tabs` row (only when it has more than one tab), sometimes under a deleted-client banner, and returns a plain "loading" text before the client arrives. `Settings.tsx` draws the title "הגדרות" and under it its own `.client-tabs` row. `Workspace` draws the staff-viewer notice above both.
- The client screen column is 1440px wide at most and centered. The settings page is 720px wide on its form tabs and 1440px on its dashboard tabs.
- `Dropdown.tsx` options are text only (`{ value, label }`). Agent rows need an icon and a check mark; tab rows need the admin chip and the badge.
- There are no component tests for the web UI; `tests/` covers pure functions, including pure modules that live in `web/src/components/`.

## Goals / Non-Goals

**Goals:**
- One place, always visible, that shows the open agent and switches agents.
- The logo and the picker on the tabs' line, with no extra row, at the same position on every workspace screen.
- Every tab stays reachable at any window width.
- No change to how switching itself works (routes, last-viewed client per agent).

**Non-Goals:**
- No change to the agents home page, the admin panel (it keeps its own tab bar) or the login screen.
- No change to the email row at the bottom of the sidebar (it keeps its logo and email).
- No server or database change.
- No other content on the top line (search, notifications) in this change.
- No change to the inner tabs of the documents card (`.doc-tabs`).

## Decisions

### 1. One top line owned by the workspace; each screen draws its tabs into it
`.layout` keeps the sidebar and gets a column next to it: `[top line, main.main]`. The top line is a flex row: a tabs slot that takes the free width (`flex: 1; min-width: 0`), then the agent picker, then the logo at the left end. `Workspace` owns the line and offers the slot element to the screens through a React context. `ClientView` and `Settings` draw their tabs into the slot with a React portal, through one shared tab component. The staff-viewer notice and the deleted-client banner stay in the main area, under the line.

Why the workspace owns the line and not each screen: the logo and picker must not move or disappear when a screen loads, has one tab only, shows a banner first, or has a narrower column (settings, 720px). A line owned by the workspace has one position in all of these cases. Only the slot's content changes.

Why a portal and not passing the tabs up as data: the tabs keep their state, handlers and labels inside the screen that owns them (`selectTab`, badges from the client context). A portal moves only where they are drawn.

Alternative rejected: an own row for the logo and picker above the tabs (the first version of this plan). The owner asked for the same line as the tabs.

Alternative rejected: floating the picker over the corner and reserving room in each screen's first row. Every first row (tabs, title, banners, loading text) would need its own reserve rule.

### 2. Geometry of the line
The line sits outside the scrolling `.main`, so it stays in place. It uses the same side padding as `.main` (24px) and the same maximum width and centering as the client screen (1440px), so the tabs start exactly above the client screen's panels. The bottom border that the tab row has today is drawn under the whole line. The top padding of `.main` shrinks so the distance between the tabs and the first panel stays what it is today. The net height change of the client screen is zero.

On the settings form tabs (720px column) the tabs start at the right edge of the 1440px line and the content is centered under it. This is accepted: the line is the screen's navigation and keeps one position.

### 3. Settings: tabs on the line, title under it
`Settings` draws its tabs into the slot like the client screen. Its `settings-header` with the title "הגדרות" stays the first element of the page column, now directly above the content.

Why not put the title on the line: the picker would then sit next to a title on one screen and next to tabs on another, and the settings tabs would need a second line with their own overflow handling.

### 4. Which tabs fit: a pure function plus measuring
A new pure function (`web/src/components/tabFit.ts`) takes the width of every tab, the free width of the slot, the width of the arrow button and the index of the open tab, and returns the indexes of the visible tabs. Rules: all tabs if they fit without the arrow; otherwise the longest prefix that fits together with the arrow; if the open tab is not in that prefix it replaces the last visible tab (dropping more from the end if it is wider); at least the open tab is always visible. It is unit-tested in `tests/tabFit.test.ts`.

The shared tab component measures: it draws all tabs once in a hidden, non-interactive copy to read their widths, and watches the slot's width with a `ResizeObserver`. It redraws when the tabs, a label, a badge or the width change. The visible tabs keep `role="tab"` inside the `tablist`; the hidden ones are `menuitem` rows in the arrow's list.

Why not CSS only (horizontal scroll or wrapping): the owner asked for an arrow with a list, and wrapping changes the line's height.

### 5. Two small lists with one look, not `Dropdown`
The agent picker's list and the arrow's list reuse the row look of the account menu (`account-menu-item`, `agent-menu-icon`, `agent-menu-check`) and its open/close pattern (outside `pointerdown` and Escape close it). Both open below their button. The agent list aligns to the picker's left edge. The tab list aligns to the arrow.

Why not `Dropdown`: its options are plain text and its list is portaled with its own keyboard and blur handling. Rows here need icons, a check mark, the admin chip and the badge.

### 6. Plain label when there is nothing to switch to
The top line gets the open agent (name, icon) always, and `agentOptions` only when switching is possible. The rule that decides this stays where it is today, in `Workspace` (`!pinnedAgentType && agents.length > 1`). With no options the picker renders a `div`, not a `button`.

### 7. The sidebar loses its agent props
`Sidebar` drops `agentName`, `agentIcon`, `agentOptions`, `activeAgentId`, `onSwitchAgent`, `onShowAgents`, the brand box, the agent rows and the "all agents" item. The `AgentOption` type moves to the top line's file. `showAgentsHome` in `Workspace.tsx` is deleted as dead code. The `home` route and `AgentsHome` stay (an account with no agents still lands there).

The menu's divider above the settings item is shown only when the "viewing as" box is above it; otherwise the menu starts with the settings item.

## Risks / Trade-offs

- [Measuring flicker: tabs jump on first paint] → measure in a layout effect before the browser paints; the hidden copy is always present, so widths are known on the first pass.
- [A badge or label change alters a tab's width] → the measure step also runs when the tab list's content changes, not only on resize.
- [The monday embed is narrow] → this is the case the arrow exists for; check the embed width in the browser check.
- [Portal target missing on first render] → the slot element is kept in state by `Workspace`; the screens draw no tabs until it exists, and the line is always mounted before them.
- [Settings title now sits under the tabs] → a visible change the owner did not ask for by name; it is called out in the proposal for review.
- [The lists could be cut by a scrolling parent] → the line is outside `.main`, so nothing clips them; give the lists a `z-index` above the main area's sticky elements.
- [CSS left over from the removed menu parts] → remove `.account-menu-brand` and `.account-menu-agent` rules only after a search shows no other user.

## Migration Plan

Web-only change, shipped with the normal deploy. Rollback is a revert of the commit.
