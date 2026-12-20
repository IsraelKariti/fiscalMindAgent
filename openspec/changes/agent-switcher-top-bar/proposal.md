## Why

An accountant with more than one agent switches between them inside the account menu, which opens upward from the email row at the bottom of the sidebar. That place is hidden: the accountant cannot see which agent is open without opening the menu, and switching takes two clicks in a menu that is mainly about the account (settings, logout). The agent is the main context of the whole screen, so it belongs at the top, always visible.

## What Changes

- The first line of the workspace's main area becomes one shared top line. At its left end it shows the FiscalMind logo, and next to the logo the agent picker with the open agent's icon and name. The screen's tabs sit on the same line, at the same height, and take the rest of the line. No extra row is added above the tabs.
- On an account with more than one enabled agent the agent picker is a dropdown. It lists every enabled agent, marks the open one, and a click on another agent switches the workspace to it.
- On an account with one agent, and on a surface locked to one agent type (the monday embed), the picker is a plain label with no dropdown.
- When the tabs do not all fit in the space the line has left, the tabs that do not fit are hidden and a downward arrow appears after the last visible tab. A click on the arrow opens a list with the hidden tabs; choosing one opens it.
- The settings page's tabs move to the same top line. Its title "הגדרות" stays as the heading of the page content, under the line.
- The account menu at the bottom of the sidebar no longer shows the brand box, the agent label or the agent list. It keeps the "viewing as" box, the settings item and the logout item.
- The "all agents" item is dropped from the account menu's rules. The current spec requires it, but the screen never shows it today (the workspace does not pass the handler), so nothing visible is lost.

## Capabilities

### New Capabilities
- `agent-switcher`: the top line of the workspace: the FiscalMind logo, the agent picker (how it shows the open agent, lists the agents, switches, opens and closes), and the screen's tabs on the same line, with the arrow and list for tabs that do not fit.

### Modified Capabilities
- `sidebar-account-menu`: the menu no longer holds the brand box, the agent label or agent switching; the "viewing as" box moves to the top of the menu.

## Impact

- `web/src/components/Workspace.tsx`: renders the top line above the main area and stops passing agent props to the sidebar.
- `web/src/components/Sidebar.tsx`: the account menu loses the brand box, the agent rows and the unused "all agents" item; the related props go away.
- `web/src/components/ClientView.tsx` and `web/src/components/Settings.tsx`: their tabs are drawn on the shared top line through one shared tab component, in place of their own tab rows.
- New files in `web/src/components/`: the top line with the agent picker, the shared tab component, and a small pure function that decides which tabs fit (with a unit test in `tests/`).
- `web/src/styles.css`: layout of the top line, the picker and its list, the arrow and its list.
- `web/src/i18n.tsx`: reuses `logoAlt` and `switchAgentTitle`; one new text for the arrow's hover title.
- The admin panel's own tab bar is not touched.
- No server, database or API change.
