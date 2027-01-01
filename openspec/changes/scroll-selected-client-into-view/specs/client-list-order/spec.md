## ADDED Requirements

### Requirement: The row of the open client is shown when the client is opened
When a client is opened, the workspace sidebar client list SHALL show the row of that client without a scroll by the person. This SHALL hold for every way a client is opened: a client link, a pasted address of a client, a refresh of the page, the browser's back and forward buttons, and a press on a row of the list. It SHALL hold also when the list is loaded after the address was read.

A row that is not visible, or only partly visible, SHALL be brought to the middle of the visible part of the list, or as near to the middle as the ends of the list allow. When the row is already fully visible, the list SHALL NOT move.

The list SHALL move by itself only when a client is opened. When the order of the list changes, when a row of the list changes, or when the person scrolls the list, the list SHALL stay where it is, also when the row of the open client leaves the visible part.

For a way of opening other than a client link, the filters SHALL stay as they are. When the row of the open client is then not in the shown list (the search box, a color button, the tax advisor picker or the questions button removed it), the list SHALL NOT move. When that row enters the shown list for the first time since the client was opened, it SHALL be shown by the same rule.

The rule SHALL be the same for every viewer of the list and for the deleted-clients list.

#### Scenario: A client link from a dashboard
- **WHEN** an admin presses "open the conversation" of a client in a dashboard, and the row of that client is far below the visible part of the list
- **THEN** the workspace opens on the conversation of that client, and the row of that client is visible and marked in the list, with no scroll by the admin

#### Scenario: A refresh on a client low in the list
- **WHEN** the accountant has the last client of a long list open and refreshes the page
- **THEN** after the list loads, the row of that client is visible and marked

#### Scenario: A press on a visible row does not move the list
- **WHEN** the accountant presses a row that is fully visible
- **THEN** that client opens and the list stays exactly where it was

#### Scenario: A press on a partly hidden row
- **WHEN** the accountant presses a row that is cut by the lower edge of the list
- **THEN** that client opens and the whole row becomes visible

#### Scenario: A new order does not move the list
- **WHEN** client A is open, the accountant scrolled the list down to read other rows, and client B sends a message so the order changes
- **THEN** the list stays where the accountant left it

#### Scenario: The row is removed by a filter
- **WHEN** a staff viewer whose picker opens on "אני" opens a pasted workspace address of a client of another tax advisor
- **THEN** the conversation opens, the picker stays on "אני" and the list does not move

#### Scenario: The row returns after a filter is cleared
- **WHEN** that staff viewer then picks "הכל"
- **THEN** the row of the open client is visible and marked, with no scroll by the person

### Requirement: A client link opens the list with no filter
When a client link opens the conversation of a client, the workspace sidebar client list SHALL be shown with no filter: the search box empty, the color button "all" pressed, the tax advisor picker on "הכל", the questions button not pressed, and the deleted-clients switch off. This SHALL hold also when the person set a filter in the same tab before he opened the link. So the row of the client SHALL always be in the shown list, and it SHALL be shown by the rule of the requirement above.

#### Scenario: A client link from a dashboard
- **WHEN** an admin presses "open the conversation" of a client in a dashboard
- **THEN** the new tab shows the conversation, the list has no filter, and the row of the client is visible and marked

#### Scenario: Filters were set in the same tab
- **WHEN** an admin who views as an accountant typed a text in the search box and pressed the red color button, and then opens in the same tab the client link of a client of that accountant that the search does not match
- **THEN** the conversation opens, the search box is empty, the color button "all" is pressed, and the row of the client is visible and marked

#### Scenario: The deleted-clients list was open
- **WHEN** an admin who views as an accountant turned on "deleted clients", and then opens in the same tab the client link of a live client of that accountant
- **THEN** the conversation opens, the live list is shown, and the row of the client is visible and marked
