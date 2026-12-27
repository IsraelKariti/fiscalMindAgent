# admin-viewer-access Specification

## Purpose
Lets a person see everything a full admin sees, in the admin panel and in the workspace of every accountant, without being able to change anything, spend money or receive a credential. The same person can hold a normal accountant account of his own.

## Requirements

### Requirement: A read-only admin reads every admin screen
A person who holds the read-only admin permission SHALL be able to open the admin panel and every screen and tab of it that a full admin can open, and SHALL be served every request of the admin panel that only reads: lists, pages of one accountant, agent, client, call, step or session, searches, live updates, and downloads of files and evidence.

The server SHALL refuse every other request of the admin panel from a read-only admin: a request that adds, changes or deletes data, changes a setting, starts a job, sends or approves a message, buys or releases a phone number, or calls a paid service on request. The refusal SHALL be the same distinct, machine-recognizable "view only" response the app uses for staff viewers, and nothing SHALL change.

The two requests that start and stop a "view as" session are the only exception: a read-only admin SHALL be able to make them.

The rule SHALL apply to a request by what it does and not by a list of known requests: a request added to the admin panel later that is not a plain read SHALL be refused for a read-only admin without a further step.

#### Scenario: Reading the cost screen
- **WHEN** a read-only admin opens the cost screen of the admin panel
- **THEN** he sees the same numbers a full admin sees

#### Scenario: Reading one LLM call
- **WHEN** a read-only admin opens one LLM call
- **THEN** he sees its request, its answer, its model, its cost and its file, as a full admin does

#### Scenario: Changing a setting
- **WHEN** a read-only admin sends the request that changes the spend limit
- **THEN** the server refuses with the "view only" response and the limit is unchanged

#### Scenario: Running a paid rerun
- **WHEN** a read-only admin sends the request that runs a call again on another model
- **THEN** the server refuses with the "view only" response, no model is called and no run is saved

#### Scenario: A person with no admin permission
- **WHEN** a signed-in person who is neither a full admin nor a read-only admin sends any request of the admin panel
- **THEN** the server refuses it as "admin access required", as today

### Requirement: A read-only admin views any accountant's workspace and changes nothing
A read-only admin SHALL be able to start a "view as" session for any activated accountant, under the same rules as a full admin: not for himself and not for a full admin. While it is active he SHALL see what a full admin sees in that workspace: the agents, the client list with test clients and deleted clients, every client's conversation, steps, documents, files, answers and questions, the agent dashboard and the settings.

While a read-only admin views as an accountant, the server SHALL serve the requests of the workspace that only read, and SHALL refuse every other request with the "view only" response: adding, editing or deleting a client, pausing or resuming, sending a message now, retrying a send, redrafting, approving a draft, acting on a document row, changing a setting, a connection, the mailbox or the staff list, and making a test client. Unlike a staff viewer, a read-only admin SHALL NOT be able to take the conversation-flow actions.

The start, the stop and the idle end of his "view as" session SHALL be recorded in the audit trail as for a full admin, with him as the actor.

#### Scenario: Opening a client under "view as"
- **WHEN** a read-only admin views as an accountant and opens a client
- **THEN** he sees the conversation, the steps, the documents and the files of the client, and can open and download a file

#### Scenario: A test client and a deleted client
- **WHEN** a read-only admin views as an accountant who has a test client and a deleted client
- **THEN** both are in the client list, as for a full admin

#### Scenario: Pausing a client
- **WHEN** a read-only admin viewing as an accountant sends the request that pauses a client
- **THEN** the server refuses with the "view only" response and the client is not paused

#### Scenario: Sending a message now
- **WHEN** a read-only admin viewing as an accountant sends the request that sends the waiting message now
- **THEN** the server refuses with the "view only" response and no message is sent

#### Scenario: Viewing as a full admin
- **WHEN** a read-only admin tries to start a "view as" session for a full admin
- **THEN** the server refuses, as it does for a full admin

### Requirement: A read-only admin never receives a credential
The server SHALL NOT return to a read-only admin, in the admin panel or while he views as an accountant, a value that lets its holder act: an API key or a part of one, a login token of an outside service, a link that connects an outside account to an accountant's workspace, or a link that starts a client's conversation.

A request whose only purpose is to hand out such a value SHALL be refused with the "view only" response. A request that returns such a value next to other data SHALL return the other data without the value. A read that makes the server renew and store a token of an outside service SHALL be refused.

#### Scenario: The hint of a dedicated key
- **WHEN** a read-only admin opens the dedicated keys card of an accountant, or an LLM call that used a dedicated key
- **THEN** he sees that a key exists and its state, and does not see the last characters of the key

#### Scenario: The Google file picker
- **WHEN** a read-only admin viewing as an accountant asks for the data that opens the Google file picker
- **THEN** the server refuses with the "view only" response and returns no Google token

#### Scenario: A connect link
- **WHEN** a read-only admin viewing as an accountant asks for the link that connects a monday or Google account
- **THEN** the server refuses with the "view only" response and returns no link

#### Scenario: The client sources settings
- **WHEN** a read-only admin viewing as an accountant opens the client sources settings
- **THEN** he sees the chosen board, the column mapping and the scan state, and does not receive the link that starts a client's conversation

### Requirement: A read-only admin can hold his own accountant account
A person who is a read-only admin SHALL be able to be an activated accountant at the same time. In his own workspace he SHALL be a normal accountant: he SHALL be able to do everything an accountant can do, and the "view only" rule SHALL NOT apply there, on any sign-in surface, including the FiscalMind object inside monday.

The app SHALL let such a person move between the admin panel and his own workspace with one control on each side, and a reload of the page SHALL keep the side he was on. A read-only admin who is not an activated accountant SHALL see the admin panel only.

As an accountant he SHALL appear in the admin accountants list, and a full admin or another read-only admin SHALL be able to view as him.

#### Scenario: Adding a client in his own workspace
- **WHEN** a person who is a read-only admin and an activated accountant adds a client in his own workspace
- **THEN** the client is added, as for any accountant

#### Scenario: Moving between the two sides
- **WHEN** the same person is in the admin panel and uses the control that opens his workspace
- **THEN** his own workspace opens, and a control there brings him back to the admin panel

#### Scenario: A read-only admin with no accountant account
- **WHEN** a read-only admin who is not an activated accountant signs in
- **THEN** he sees the admin panel and no control that opens a workspace of his own

#### Scenario: His own workspace inside monday
- **WHEN** the same person opens the FiscalMind object inside monday
- **THEN** he works in his own workspace as a normal accountant

### Requirement: The screens show a read-only admin that he is in view-only mode
For a read-only admin, the admin panel and a workspace he views as an accountant SHALL show a fixed, visible mark that says he is in view-only mode. Controls that change data SHALL be hidden or disabled for him.

When a request is refused with the "view only" response on any screen and for any kind of person, the app SHALL show a clear message that says the action is not allowed in view-only mode. It SHALL NOT show an empty message and SHALL NOT fail silently.

#### Scenario: The mark
- **WHEN** a read-only admin opens the admin panel
- **THEN** a mark that says "view only" is visible on every screen of it

#### Scenario: A control that was not hidden
- **WHEN** a read-only admin presses a control that changes data and that the screen did not hide
- **THEN** the server refuses, nothing changes, and the app shows the message that the action is not allowed in view-only mode

### Requirement: Alerts and admin-only duties stay with full admins
Alert emails for admins SHALL go to full admins only. A read-only admin SHALL NOT count as an admin for the rule that the last admin cannot be removed.

#### Scenario: An alert is raised
- **WHEN** the platform raises an alert for admins and there is one full admin and one read-only admin
- **THEN** only the full admin receives the email

#### Scenario: The last full admin
- **WHEN** there is one full admin and two read-only admins, and someone tries to lower the full admin
- **THEN** the change is refused because he is the last full admin
