# manual-conversation-status Specification

## Purpose
Lets a full admin correct the status of one client by hand, with no side effect: the dot changes color and the agent stops for that client, and nothing is sent to the client, to the accountant or to the monday board.

## Requirements

### Requirement: A full admin sets the status of one client by hand
A full admin SHALL be able to set the status of one client to one of three states: complete, window ended, or refused. After the change the client's dot SHALL show the color of that state in the sidebar list and in the overview list, by the rule of `client-status-indicator`: green for complete, orange for window ended, red for refused. The change SHALL work for both agent types and for a test client. The request SHALL name the client and the wanted state, and nothing else.

#### Scenario: Old client set to window ended
- **WHEN** a full admin sets a client that was contacted months ago, has no due date and has open rows, to window ended
- **THEN** the client's dot is orange in both lists

#### Scenario: Client with a settled list set to complete
- **WHEN** a full admin sets a client whose every row is approved or not required, and whose goal is still pending, to complete
- **THEN** the client's goal is complete and the dot is green in both lists

#### Scenario: Client set to refused
- **WHEN** a full admin sets a pending client to refused
- **THEN** the client's dot is red in both lists

#### Scenario: From one stopped state to another
- **WHEN** a full admin sets a client that was set to refused by mistake to window ended
- **THEN** the dot is orange, and the client is no longer marked as refused

### Requirement: The change by hand is silent
The change SHALL send nothing and SHALL tell no one. It SHALL NOT send a WhatsApp message or a WhatsApp template to the client, including the closing message, the acknowledgement of a refusal and the handoff notice. It SHALL NOT send an email to the accountant or to a member of the staff. It SHALL NOT write the monday board. It SHALL NOT start a planner run and SHALL NOT call a model. This SHALL hold at the moment of the change and for every later scheduled job that acts on the state the change wrote.

#### Scenario: Complete inside the 24h window
- **WHEN** a full admin sets a client to complete and the client wrote on WhatsApp one hour ago
- **THEN** the goal is complete, no closing message is sent, and the accountant receives no "all documents received" email

#### Scenario: Window ended, the next morning
- **WHEN** a full admin sets a client to window ended on Sunday afternoon and the 09:00 job runs on Monday
- **THEN** the client receives no handoff notice, on Monday or on any later day

#### Scenario: Refused
- **WHEN** a full admin sets a client to refused
- **THEN** the client receives no acknowledgement, and the accountant receives no email about a refusal

#### Scenario: Board row
- **WHEN** a full admin sets a client whose board maps a documents status column to complete
- **THEN** the board row keeps the label it had before the change

#### Scenario: No model call
- **WHEN** a full admin sets the status of a client by hand
- **THEN** no planner run starts and no model is called for that client because of the change

### Requirement: The change by hand stops the agent for the client
After the change the agent SHALL NOT write to the client on its own. A message that waits to be sent, and a draft that waits for a review, SHALL be removed so that it is never sent. A future reminder of the client SHALL be removed. A client set to window ended or to refused SHALL be paused, as a client the agent stopped itself.

#### Scenario: A message was scheduled
- **WHEN** a client has a follow-up message scheduled for tomorrow and a full admin sets the client to window ended today
- **THEN** the message is not sent tomorrow, and nothing else is scheduled for the client

#### Scenario: A weekly reminder was due
- **WHEN** an annual report client has a weekly reminder set for next week and a full admin sets the client to refused
- **THEN** no reminder is sent next week

#### Scenario: Paused after the change
- **WHEN** a full admin sets an unpaused client to window ended
- **THEN** the client is paused, and the workspace shows it as handed to the accountant

### Requirement: Complete is accepted only for a settled list
The change to complete SHALL be accepted only when every row of the client's list is settled (approved, stated, not required or retired) and the list has at least one row. For any other client the request SHALL be refused with a code that says the list is not settled, and the answer SHALL give the number of rows that are not settled. A refused request SHALL change nothing.

#### Scenario: Two rows still open
- **WHEN** a full admin asks to set a client with two pending rows to complete
- **THEN** the request is refused, the answer says two rows are not settled, and the client's state is unchanged

#### Scenario: Client with no rows
- **WHEN** a full admin asks to set a client that has no rows to complete
- **THEN** the request is refused and nothing changes

### Requirement: Requests that are refused
The change SHALL be refused, with a code of its own for each reason and with no change of any data, when: the person is not a full admin; the client does not exist; the client is deleted; the client's goal is already complete; the wanted state is not one of the three. A request for the state the client already has SHALL succeed, SHALL change nothing and SHALL say so in the answer.

#### Scenario: A limited admin
- **WHEN** a limited admin who holds every permission of the list sends the request
- **THEN** the request is refused and the client is unchanged

#### Scenario: An accountant
- **WHEN** an accountant who is not an admin sends the request for his own client
- **THEN** the request is refused and the client is unchanged

#### Scenario: Complete client
- **WHEN** a full admin asks to set a client whose goal is complete to window ended
- **THEN** the request is refused with the code for a complete client, and the dot stays green

#### Scenario: Deleted client
- **WHEN** a full admin sends the request for a deleted client
- **THEN** the request is refused and the client is unchanged

#### Scenario: Same state twice
- **WHEN** a full admin sets a client to window ended, and then sends the same request again
- **THEN** the second answer says nothing changed, and no second audit row is written

### Requirement: Every change by hand is audited
Each accepted change SHALL write one row to the audit trail. The row SHALL name the admin who made the change, the client, the state before the change and the state after it. A refused request and a request that changed nothing SHALL write no such row.

#### Scenario: Audit row
- **WHEN** a full admin sets a client from in progress to window ended
- **THEN** the audit trail holds one row with that admin, that client, the old state "in progress" and the new state "window ended"

### Requirement: The client returns to the agent as today
A client set by hand to window ended or to refused SHALL return to the agent by the same two actions as a client the agent stopped itself: a resume from the workspace, or a new due date. From that moment the client SHALL behave as any resumed client: the dot is blue, the documents status column of the board is written, and later stops send what they send today. A client set by hand to complete SHALL reopen as any complete client does, when a document of the list is opened again.

#### Scenario: Resume after a change by hand
- **WHEN** the accountant resumes a client that an admin set to window ended by hand
- **THEN** the dot turns blue, the board's documents status column receives the in-progress label, and the agent drafts the next message

#### Scenario: New due date, then the window ends again
- **WHEN** the accountant gives a new due date to a client that was set to window ended by hand, and that date passes
- **THEN** the overdue scan stops the client as today, and the client receives the handoff notice on the next business morning

#### Scenario: Document reopened after complete by hand
- **WHEN** the accountant returns an approved row to pending on a client that an admin set to complete by hand
- **THEN** the goal reopens as it does for any complete client
