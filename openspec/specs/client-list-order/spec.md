# client-list-order Specification

## Purpose
Defines the order of the clients in the workspace sidebar list: by the last message of each conversation, newest first, and when that order is refreshed on screen.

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
