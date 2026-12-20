## RENAMED Requirements

- FROM: `### Requirement: The account menu holds the brand, the agent, settings and logout`
- TO: `### Requirement: The account menu holds settings and logout`

## MODIFIED Requirements

### Requirement: The account menu holds settings and logout
The account menu SHALL show, from top to bottom: the settings item and the logout item. The menu SHALL NOT show the "FiscalMind" brand box, an agent label or a list of agents; the logo and the agent live in the workspace top bar. Choosing the settings item SHALL open the agent's settings page and close the menu, and the settings item SHALL be marked as selected while the settings page is open. Choosing the logout item SHALL close the menu and start the same logout flow as before. The logout item SHALL NOT appear where the sidebar has no logout today (the monday embed).

#### Scenario: Menu content for an accountant
- **WHEN** an accountant with one enabled agent opens the account menu
- **THEN** the menu shows "הגדרות" and "התנתקות", in that order, and nothing else

#### Scenario: Menu content with two agents
- **WHEN** an accountant with two enabled agents opens the account menu
- **THEN** the menu shows "הגדרות" and "התנתקות" and lists no agent

#### Scenario: Opening settings from the menu
- **WHEN** the person chooses "הגדרות" in the account menu
- **THEN** the settings page opens and the menu closes

#### Scenario: Settings marked while open
- **WHEN** the settings page is open and the person opens the account menu
- **THEN** the "הגדרות" item is marked as selected

#### Scenario: Logging out from the menu
- **WHEN** the person chooses "התנתקות" in the account menu
- **THEN** the menu closes and the logout confirmation appears, as it did from the old sidebar link

#### Scenario: monday embed
- **WHEN** the sidebar is shown inside monday and the person opens the account menu
- **THEN** the menu shows "הגדרות" and no logout item

### Requirement: The viewing-as box sits in the account menu
While an admin views the workspace as an accountant, the account menu SHALL show the "viewing as" box with the accountant's email and the exit button, at the top of the menu, above the settings item. The exit button SHALL end the view-as session as before. The box SHALL NOT appear in the menu outside a view-as session.

#### Scenario: Admin viewing as an accountant
- **WHEN** an admin viewing the workspace as an accountant opens the account menu
- **THEN** the menu shows "צפייה בתור" with the accountant's email and an exit button, then "הגדרות" and "התנתקות"

#### Scenario: Exiting view-as from the menu
- **WHEN** the admin clicks the exit button in the menu
- **THEN** the view-as session ends and the admin panel opens, as it did from the old sidebar box

#### Scenario: Accountant's own session
- **WHEN** an accountant in their own session opens the account menu
- **THEN** the menu shows no "viewing as" box

### Requirement: The sidebar shows only the client list and the email row
The workspace sidebar SHALL NOT show the brand box, the agent label, the settings link, the logout link or the "viewing as" box outside the account menu. The sidebar SHALL show the client list area (add-client control, deleted-clients toggle, tax advisor picker, questions toggle, search box, status filter and client rows, each under its own existing rules) and, pinned at the bottom, the email row.

#### Scenario: Sidebar with the menu closed
- **WHEN** an admin viewing as an accountant looks at the sidebar with the account menu closed
- **THEN** the sidebar starts with the client list controls at the top and ends with the email row, with no brand box, agent label, settings link, logout link or "viewing as" box in between

## REMOVED Requirements

### Requirement: Agent switching lives in the account menu
**Reason**: Agent switching moves to the agent picker in the workspace top bar (capability `agent-switcher`), where the open agent is always visible. The "all agents" item named by this requirement was never shown on the screen.
**Migration**: Switch agents from the agent picker at the top left of the screen. Nothing to migrate in data.
