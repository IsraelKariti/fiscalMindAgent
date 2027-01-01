# client-list-order Specification

## Purpose
Defines the order of the clients in the workspace sidebar list: by the last message of each conversation, newest first, and when that order is refreshed on screen. It also defines which row the list shows when a client is opened, and the state of the filters after a client link.

## Requirements

### Requirement: The client list is ordered by the last message, newest first
The workspace sidebar client list SHALL be ordered by the time of the last message in each client's conversation, newest first. A message SHALL count only when it was sent to the client or received from the client; a draft, a message waiting for approval, a scheduled message not yet sent and a discarded message SHALL NOT count. The time of a sent message SHALL be the time it was sent; the time of a received message SHALL be the time it was received. A client with no counted message SHALL be placed by the time the client was added, used in place of a last-message time. Two clients with the same time SHALL be ordered by the time they were added, newest first. The rule SHALL be the same for every viewer of the list: the accountant, a staff member, the monday embed and an admin viewing as the accountant (test clients included).

#### Scenario: The client who wrote last is first
- **WHEN** client A's last message is from 10:00 today and client B's last message is from 09:00 today, and B was added after A
- **THEN** A is listed above B

#### Scenario: A sent message counts like a received one
- **WHEN** the agent sent a message to client A at 11:00 and client B last wrote at 10:30
- **THEN** A is listed above B

#### Scenario: A draft does not move a client
- **WHEN** client A's last sent or received message is from yesterday, a new draft for A was written today and is not sent, and client B's last message is from this morning
- **THEN** B is listed above A

#### Scenario: A client with no messages
- **WHEN** client C was added today at 12:00 and has no sent or received message, client A's last message is from today 13:00 and client B's last message is from yesterday
- **THEN** the order is A, C, B

#### Scenario: Same order for an admin viewing as the accountant
- **WHEN** an admin views the workspace as the accountant and a test client has the newest message
- **THEN** the test client is listed first

### Requirement: Narrowing the list keeps the order
The search box, the color buttons, the tax advisor picker and the questions button SHALL only remove clients from the shown list. The clients that remain SHALL keep the last-message order.

#### Scenario: Search result keeps the order
- **WHEN** the accountant types text that matches clients A and B, and B has the newer last message
- **THEN** B is listed above A

### Requirement: The list reorders when a message is sent or received
When a message is sent to a client or received from a client of the agent whose list is open, the list SHALL take the new order without a page reload. The client that is open SHALL stay open and stay marked in the list at its new position.

#### Scenario: A client writes while the list is open
- **WHEN** the list is open, client B is third in the list and B sends a WhatsApp message
- **THEN** B moves to the top of the list without a reload

#### Scenario: The open client keeps its place on screen
- **WHEN** the accountant has client A open and client B sends a message
- **THEN** B moves to the top, and A's conversation stays open with A still marked in the list

### Requirement: The deleted-clients list keeps its own order
The deleted-clients list that an admin sees under view-as SHALL stay ordered by deletion time, newest first.

#### Scenario: Deleted list
- **WHEN** an admin turns on "deleted clients" and client A was deleted after client B
- **THEN** A is listed above B, whatever their last messages are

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
