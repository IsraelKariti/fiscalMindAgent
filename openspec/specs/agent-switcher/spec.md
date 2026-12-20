# agent-switcher Specification

## Purpose
The top line of the workspace: the FiscalMind logo, the agent picker and the screen's tabs. It is the one place where a person sees which agent is open and switches to another agent of the same accountant, and it keeps every tab reachable when the line is too narrow for all of them.

## Requirements

### Requirement: The workspace top line shows the logo and the open agent next to the tabs
Every workspace screen (a client's screen, the settings page, and the workspace with no client open) SHALL have one top line at the top of the main area. At the left end of the line, the end far from the sidebar, the line SHALL show the FiscalMind logo with the name "FiscalMind", and next to it the agent picker with the open agent's icon and name. The screen's tabs SHALL sit on the same line, at the same height as the logo and the picker, starting at the end near the sidebar. The workspace SHALL NOT add a separate row above the tabs for the logo and the picker. The logo and the picker SHALL keep the same place on every workspace screen, also while a screen is loading and on a screen that has no tabs. The line SHALL stay in place while the main area scrolls. The sidebar SHALL keep its full height next to the line. The line SHALL NOT appear on screens outside the workspace (the login screen, the agents home page, the admin panel).

#### Scenario: Client screen
- **WHEN** an accountant has the client screen of the "דוח שנתי" agent open
- **THEN** the tabs "שיחה", "דשבורד", "מסמכים" and the others start next to the sidebar, and on the same line the top left of the screen shows the FiscalMind logo and, next to it, the "דוח שנתי" icon and name

#### Scenario: Settings page
- **WHEN** the accountant opens the settings page
- **THEN** the settings tabs sit on the top line, the logo and the agent picker stay at the same place as on the client screen, and the title "הגדרות" heads the page content under the line

#### Scenario: Agent with no clients
- **WHEN** the accountant opens an agent that has no clients
- **THEN** the top line shows no tabs, and the logo and that agent's icon and name stay at the top left

#### Scenario: Moving between clients
- **WHEN** the accountant clicks another client in the sidebar and that client's screen is still loading
- **THEN** the logo and the agent picker stay in place and do not flicker

#### Scenario: Notices stay under the line
- **WHEN** a staff viewer, who sees the read-only notice, opens a client screen
- **THEN** the top line with the tabs, the picker and the logo comes first and the notice sits under it

#### Scenario: Scrolling the main area
- **WHEN** the accountant scrolls a long settings page down
- **THEN** the top line stays visible at the top

### Requirement: The agent picker lists the agents and switches between them
On an account with more than one enabled agent, the agent picker SHALL be a button with a small arrow. A click on it SHALL open a list directly below it with every enabled agent of the account, each with its icon and name, and with a check mark on the open agent only. Choosing another agent SHALL close the list and switch the workspace to that agent, on the screen that agent last showed, as agent switching works today. Choosing the open agent SHALL close the list and change nothing. A second click on the button, a click outside the list and the Escape key SHALL each close the list. The button SHALL be visibly highlighted while the mouse pointer is over it and while the list is open, and SHALL show a pointer cursor.

#### Scenario: Opening the list
- **WHEN** an accountant with the agents "הצהרת הון" and "דוח שנתי" has "דוח שנתי" open and clicks the agent picker
- **THEN** a list opens below the picker with "הצהרת הון" and "דוח שנתי", and only "דוח שנתי" carries a check mark

#### Scenario: Switching agent
- **WHEN** the accountant chooses "הצהרת הון" in the list
- **THEN** the list closes, the workspace shows the "הצהרת הון" agent with its own clients, and the picker shows "הצהרת הון"

#### Scenario: Choosing the open agent
- **WHEN** the accountant chooses the agent that carries the check mark
- **THEN** the list closes and the screen does not change

#### Scenario: Closing with a click outside
- **WHEN** the list is open and the accountant clicks a client in the sidebar
- **THEN** the list closes

#### Scenario: Closing with Escape
- **WHEN** the list is open and the accountant presses Escape
- **THEN** the list closes

#### Scenario: Admin viewing as an accountant
- **WHEN** an admin views the workspace as an accountant who has two enabled agents and opens the agent picker
- **THEN** the list shows that accountant's two agents

#### Scenario: Staff viewer
- **WHEN** a staff viewer of an office with two enabled agents opens the agent picker
- **THEN** the list shows the office's two agents and choosing one switches to it

### Requirement: The agent picker is a plain label when there is nothing to switch to
On an account with one enabled agent, and on a surface locked to one agent type (the monday embed), the agent picker SHALL show the agent's icon and name as a plain label: no arrow, no pointer cursor, and a click on it SHALL do nothing.

#### Scenario: Single-agent account
- **WHEN** an accountant with one enabled agent, "הצהרת הון", looks at the top line
- **THEN** the line shows the logo and the "הצהרת הון" icon and name, with no arrow, and a click on the name opens nothing

#### Scenario: monday embed
- **WHEN** the workspace is shown inside monday for an office with two enabled agents
- **THEN** the top line shows the embed's own agent as a plain label and offers no other agent

### Requirement: Tabs that do not fit on the top line move into a list behind an arrow
The tabs SHALL use the space of the top line that the logo and the agent picker leave free, and SHALL never be drawn under the logo or the picker and never wrap to a second line. While every tab fits, the line SHALL show all tabs and no arrow. When the tabs do not all fit, the line SHALL show, in their usual order, as many tabs as fit, and after the last visible tab a button with a downward arrow. A click on the arrow SHALL open a list directly below it with every tab that is not visible, in their usual order, each with the same name, the same "admin" mark and the same number badge it has on the line. Choosing a tab in the list SHALL close the list and open that tab. A second click on the arrow, a click outside the list and the Escape key SHALL each close the list. The split between visible and hidden tabs SHALL follow the width of the window as it changes. This rule SHALL apply to the client screen's tabs and to the settings page's tabs.

#### Scenario: All tabs fit
- **WHEN** the window is wide enough for every tab of the client screen next to the agent picker
- **THEN** the line shows every tab and no arrow

#### Scenario: Not enough space
- **WHEN** an admin viewing as an accountant narrows the window until the tabs "עלות" and "גרף עלות" no longer fit
- **THEN** those two tabs leave the line, a downward arrow appears after the last visible tab, and no tab is drawn under the agent picker

#### Scenario: Opening a hidden tab
- **WHEN** the admin clicks the arrow and chooses "עלות" in the list
- **THEN** the list closes and the "עלות" tab opens

#### Scenario: Widening the window again
- **WHEN** the window becomes wide enough for every tab again
- **THEN** every tab is back on the line and the arrow is gone

#### Scenario: Closing the list
- **WHEN** the list of hidden tabs is open and the person presses Escape or clicks outside it
- **THEN** the list closes and the open tab does not change

### Requirement: The open tab and waiting badges stay visible when tabs are hidden
The open tab SHALL always be visible on the top line. When the open tab is one of the tabs that do not fit, it SHALL take the last visible place on the line, and the tab that was there SHALL move into the list. When a hidden tab carries a number badge, the arrow button SHALL carry a badge mark too, so the person sees that a hidden tab needs attention.

#### Scenario: Open tab would be hidden
- **WHEN** the tabs "עלות" and "גרף עלות" do not fit and the person opens "גרף עלות" from the list
- **THEN** "גרף עלות" shows on the line as the open tab, in the last visible place, and the tab it replaced is in the list

#### Scenario: Hidden tab with a badge
- **WHEN** the "שאלות" tab carries the badge "1" and does not fit on the line
- **THEN** the arrow button carries a badge mark, and the list shows "שאלות" with its "1" badge
