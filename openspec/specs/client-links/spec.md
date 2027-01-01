# client-links Specification

## Purpose

Gives every client an address that holds only its id, so that a place that knows a client by id alone (a dashboard, a data page for analysis, a log line) can take an admin straight to the conversation of that client. Defines the address and how it enters the account of the accountant and opens the conversation.

## Requirements

### Requirement: Every client has an address that holds only its id
Every client SHALL have an address of the form `<site>/#/clients/<clientId>`: the client link. The address SHALL hold the id of the client and nothing else: no email address, no name and no id of an accountant or of an agent.

The client link SHALL work for an admin only: a full admin, or a limited admin who holds `view_as.start`. For every other signed-in person the address SHALL behave as an address the app does not know, and SHALL show nothing about the client.

The server SHALL answer what the client link needs (the accountant and the agent of the client) only to a full admin or to a person who holds `view_as.start`.

#### Scenario: An admin opens a client link
- **WHEN** a full admin opens `<site>/#/clients/<id>` of an existing client
- **THEN** the conversation of that client is shown

#### Scenario: An accountant opens a client link
- **WHEN** an accountant who is not an admin opens the client link of one of his own clients
- **THEN** his workspace opens as it does for an unknown address, and no request for the client link is answered

#### Scenario: A limited admin without the view-as permission
- **WHEN** a limited admin who does not hold `view_as.start` opens a client link
- **THEN** he sees a line that says he has no permission to open the conversation, sees no name of an accountant or of an agent, and no view-as session starts

#### Scenario: A client id that does not exist
- **WHEN** an admin opens a client link whose id matches no client, or is not a valid id
- **THEN** the page says the client was not found and offers the way back to the app, and no view-as session starts

### Requirement: The client link goes straight to the conversation
When an admin who may enter accounts opens the client link of an existing client, the app SHALL enter the account of the accountant of that client by itself and SHALL show the conversation of the client. The person SHALL NOT have to press anything after he opened the link.

Entering SHALL start a view-as session exactly as the control of the accountant's page does: with the same permission (`view_as.start`), the same rules of the session and the same audit.

When the person already views as the accountant of the client, no session SHALL start, and the conversation SHALL be shown.

When the person views as another accountant, his session SHALL move to the accountant of the client, and the conversation SHALL be shown.

The client link SHALL do nothing else: it SHALL change no data of the client, of the accountant or of the agent, and SHALL send nothing.

What the person then sees of the client SHALL follow his permissions in the account, as for every other way into it.

For a client that was deleted from the list, the page SHALL say that the client was deleted, and no view-as session SHALL start.

When the session cannot be started, the page SHALL say that the account could not be entered and SHALL offer the way back to the app.

#### Scenario: Straight to the conversation
- **WHEN** a full admin who is not viewing as an accountant opens a client link
- **THEN** a view-as session of the accountant of the client starts with no press, the audit trail records it, and the conversation of the client is shown

#### Scenario: Already in the right account
- **WHEN** an admin who views as the accountant of the client opens the client link
- **THEN** the conversation of the client is shown, and no new session starts

#### Scenario: In the account of another accountant
- **WHEN** an admin who views as accountant A opens the client link of a client of accountant B
- **THEN** he now views as B and sees the conversation of the client, with no press

#### Scenario: A limited admin who may not read conversations
- **WHEN** a limited admin who holds `view_as.start` and not `see.clients` opens a client link
- **THEN** he enters the account of the accountant and sees there only what his permissions open, and no conversation

#### Scenario: A deleted client
- **WHEN** an admin opens the client link of a client that was deleted from the list
- **THEN** the page says the client was deleted, and no view-as session starts

#### Scenario: The session cannot be started
- **WHEN** an admin opens a client link and the server refuses or fails to start the view-as session
- **THEN** the page says the account could not be entered and offers the way back to the app, and the person stays in the session he had
