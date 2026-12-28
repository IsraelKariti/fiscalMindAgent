# accountant-staff-access Specification

## Purpose

Who an accountant may let into their workspace besides themselves: the list of employee email addresses the accountant keeps, how such an employee signs in, what a signed-in employee can see and download, what they can never change, and how removal from the list takes effect.

## Requirements

### Requirement: The accountant keeps a list of staff email addresses
An accountant SHALL be able to keep a list of email addresses of people who may view the accountant's workspace. Each entry SHALL hold one email address, compared case-insensitively. The list SHALL be managed from a "Staff" tab on the workspace Settings page, which SHALL show every entry with its email, the date it was added, and whether that person has signed in yet. The tab SHALL offer an add control and, per entry, a remove control behind an in-app confirmation styled by the app, never a browser popup. An admin viewing the workspace as the accountant SHALL be able to manage the list in the same way.

#### Scenario: Adding an employee
- **WHEN** an accountant enters a valid email address in the Staff tab and confirms
- **THEN** the address appears in the list, marked as not signed in yet, with today's date

#### Scenario: Admin viewing as the accountant
- **WHEN** an admin viewing the workspace as an accountant opens the Settings page
- **THEN** the Staff tab is shown and adding or removing an entry works as for the accountant

#### Scenario: Removing an employee
- **WHEN** the accountant chooses remove on an entry and confirms in the in-app dialog
- **THEN** the entry disappears from the list

#### Scenario: Cancelling the removal
- **WHEN** the accountant chooses remove on an entry and closes the dialog without confirming
- **THEN** the entry stays in the list and nothing changes

### Requirement: A listed employee signs in as a read-only viewer of the accountant's workspace
When a person reaches the workspace using an address on an accountant's staff list, on any sign-in surface (Google sign-in in the standalone app, or the FiscalMind custom object inside monday), the system SHALL open that accountant's workspace for them as a viewer: the same agents, client list, client conversations, documents tab and agent dashboard the accountant sees, with the test client and deleted clients excluded as they are for the accountant. The workspace SHALL state plainly that the viewer is looking at the named accountant's account, that they may start, pause and resume conversations, and that they cannot change anything else. The viewer's own session SHALL be used; no sharing of the accountant's login is needed. The surfaces SHALL agree: an address that is a viewer under Google sign-in is a viewer in the monday object, and one refused in the standalone app is refused in monday.

#### Scenario: First sign-in
- **WHEN** an employee whose address was added by the accountant signs in with Google for the first time
- **THEN** the accountant's workspace opens, lists the accountant's clients, and shows a notice naming the accountant and saying the viewer may start, pause and resume conversations but cannot change anything else

#### Scenario: Opening the monday object
- **WHEN** a monday user whose monday email is on an accountant's staff list opens the FiscalMind custom object
- **THEN** the accountant's workspace opens inside monday, lists the accountant's clients, and shows the same notice naming the accountant, instead of the "account not activated" screen

#### Scenario: First contact through monday
- **WHEN** a person whose address is on a staff list has never signed in anywhere and opens the FiscalMind custom object in monday first
- **THEN** the accountant's workspace opens for them as a viewer, and a later Google sign-in with the same address reaches the same viewer access

#### Scenario: Write from the monday object
- **WHEN** a request that would change data, other than a conversation-flow action, arrives from the monday object under a viewer's session
- **THEN** it is refused as read-only and nothing changes, exactly as under a Google session

#### Scenario: Reading a conversation
- **WHEN** a viewer opens a client
- **THEN** the full conversation is shown, including scheduled and sent messages, exactly as the accountant would see it

#### Scenario: Address not on any list
- **WHEN** a person signs in with an address that is on no staff list and is not an activated accountant or admin
- **THEN** they see the existing "account not activated" screen, as today, on both surfaces

### Requirement: A viewer can view and download documents
In a client's documents tab, a viewer SHALL be able to open a file in the viewer and download it, for every file the accountant could view or download.

#### Scenario: Download
- **WHEN** a viewer chooses download on a file in the documents tab
- **THEN** the file is downloaded as it would be for the accountant

#### Scenario: Inline view
- **WHEN** a viewer chooses view on a file
- **THEN** the file opens in the in-app viewer as it would for the accountant

### Requirement: A viewer cannot change anything
Apart from the conversation-flow actions (pause, resume, send now, retry send, retry or regenerate a draft), the server SHALL refuse every request from a viewer that would change data: adding, editing or deleting a client, changing a client's WhatsApp setting or due date, acting on a document row, approving a draft under admin review, changing settings or connections, and managing the staff list. The refusal SHALL be an "access is read-only" error that changes nothing. The workspace SHALL NOT show a viewer any of those controls; where the accountant sees such a control, the viewer sees nothing in its place.

#### Scenario: Delete request from a viewer
- **WHEN** a request to delete a client arrives under a viewer's session
- **THEN** the request is refused as read-only and the client is unchanged

#### Scenario: Document action from a viewer
- **WHEN** a request to approve, remove or mark a document row arrives under a viewer's session
- **THEN** the request is refused as read-only and the row is unchanged

#### Scenario: Edit request from a viewer
- **WHEN** a request to edit a client's details, WhatsApp setting or due date arrives under a viewer's session
- **THEN** the request is refused as read-only and the client is unchanged

#### Scenario: Client screen for a viewer
- **WHEN** a viewer opens a client
- **THEN** there is no edit or delete control, no WhatsApp toggle, no due-date edit, no approve-draft control, and the document rows show no actions menu, while the pause, resume, send now, retry and regenerate controls appear where the accountant would see them

#### Scenario: Sidebar for a viewer
- **WHEN** a viewer looks at the client list
- **THEN** there is no add-client control

### Requirement: A viewer may drive a client's conversation
A signed-in staff viewer SHALL be able to take the conversation-flow actions on any client of the accountant's workspace that the accountant could take, on every sign-in surface: pause the agent's outreach, resume it (including the resume that releases the held first message and so starts the conversation), send the waiting message now, retry a failed send, retry or regenerate a draft, and close a question the agent asked the team, by an answer or as answered directly (openspec `team-questions`). Each such request under a viewer's session SHALL be handled exactly as under the accountant's session, with the same confirmations, warnings and results. The workspace SHALL show the viewer those controls wherever the accountant sees them.

#### Scenario: Starting a conversation
- **WHEN** a viewer opens a client whose first message is held and chooses resume
- **THEN** the same confirmation the accountant would see appears, and on confirming, the held first message is released as it would be for the accountant

#### Scenario: Pausing
- **WHEN** a viewer chooses pause on a client with a scheduled message
- **THEN** the client is paused and the scheduled message is held, exactly as for the accountant

#### Scenario: Resuming
- **WHEN** a viewer chooses resume on a paused client
- **THEN** the client resumes exactly as for the accountant, including the late-send warning when the planned time has passed

#### Scenario: Send now
- **WHEN** a viewer chooses send now on a scheduled message and confirms
- **THEN** the message is sent as it would be for the accountant

#### Scenario: Retry after a failure
- **WHEN** a viewer chooses retry send on a failed send, or retry draft on a failed or stalled draft
- **THEN** the retry runs as it would for the accountant

#### Scenario: Regenerating a draft
- **WHEN** a viewer chooses regenerate on a scheduled draft
- **THEN** the draft is regenerated as it would be for the accountant

#### Scenario: Answering the agent's question
- **WHEN** a viewer types an answer on the client's questions tab and sends it
- **THEN** the answer is stored with the viewer as the answerer and the agent is woken, exactly as for the accountant

#### Scenario: From the monday object
- **WHEN** any of the above requests arrives from the monday custom object under a viewer's session
- **THEN** it is handled exactly as under a Google session

#### Scenario: Deleted client
- **WHEN** a viewer looks at a deleted client
- **THEN** no conversation-flow control is shown, as none is for the accountant

### Requirement: A viewer sees only the dashboard in Settings
For a viewer, the Settings page SHALL show only the agent dashboard tab. The general tab (connections and mailbox), the agent settings tab, the admin test tab and the Staff tab SHALL NOT be shown, and their data SHALL NOT be served to a viewer.

#### Scenario: Settings for a viewer
- **WHEN** a viewer opens Settings
- **THEN** the dashboard is shown and no other tab exists

#### Scenario: Staff list request from a viewer
- **WHEN** a request to read or change the staff list arrives under a viewer's session
- **THEN** it is refused as read-only and the list is neither shown nor changed

### Requirement: Removal takes effect on the next request
After the accountant removes an address from the list, every later request under that person's session, from the standalone app or from the monday object, SHALL be refused as not activated, and the surface SHALL show the "account not activated" screen on its next load, as it does for an unactivated accountant. Data already loaded in an open tab is not recalled.

#### Scenario: Removed while signed in
- **WHEN** a viewer has the workspace open, the accountant removes their address, and the viewer then opens another client
- **THEN** the request is refused, and reloading the page shows the "account not activated" screen

#### Scenario: Removed while open in monday
- **WHEN** a viewer has the custom object open in monday, the accountant removes their address, and the viewer then opens another client
- **THEN** the request is refused, and reloading the object shows the "account not activated" screen

#### Scenario: Added again
- **WHEN** a removed address is added to the list again and the person signs in
- **THEN** the accountant's workspace opens for them as a viewer

### Requirement: Staff changes are audited
Adding an address to the staff list and removing one SHALL each be recorded in the audit trail with the acting user (the admin when viewing as the accountant) as the actor, the accountant as the target, and the address in the detail.

#### Scenario: Add is audited
- **WHEN** an accountant adds an address
- **THEN** the audit trail holds an entry naming the accountant as actor and target and the address added

#### Scenario: Remove by an admin is audited
- **WHEN** an admin viewing as the accountant removes an address
- **THEN** the audit trail holds an entry with the admin as the actor, the accountant as the target and the address removed

### Requirement: The admin accountants list holds accountants only
The admin panel's accountants list SHALL NOT show a row for a person whose address is on an accountant's staff list and who is not an activated accountant, whether or not that person has signed in. The count shown at the top of the list SHALL count the listed accountants only. The list SHALL show, per accountant, the number of addresses on that accountant's staff list, counting addresses that have not signed in yet, and SHALL show a dash when the staff list is empty.

#### Scenario: Staff member who signed in
- **WHEN** an employee on accountant A's staff list has signed in once and an admin opens the accountants list
- **THEN** the list has no row for the employee, and accountant A's row is present

#### Scenario: Count badge
- **WHEN** the system holds 4 accountants and 10 signed-in staff members of one of them
- **THEN** the count at the top of the accountants list says 4 accounts

#### Scenario: Team column
- **WHEN** accountant A's staff list holds 3 addresses, one of which has never signed in
- **THEN** accountant A's row shows 3 in the team column

#### Scenario: No staff
- **WHEN** an accountant's staff list is empty
- **THEN** that accountant's row shows a dash in the team column

#### Scenario: Waiting user is still listed
- **WHEN** a person who is on no staff list and is not activated has signed in
- **THEN** the list shows that person's row with the waiting-for-activation badge, as before

### Requirement: The accountant page shows the accountant's team
The admin panel's accountant page SHALL show a team card listing every address on that accountant's staff list, oldest first. Each entry SHALL show the email address, the person's name when they have signed in, the date the address was added, and whether the person has signed in yet. An address that has never signed in SHALL be listed with its email only and marked as not signed in yet. When the staff list is empty the card SHALL say so. The card SHALL be read-only: it SHALL offer no add or remove control.

#### Scenario: Team with a signed-in member
- **WHEN** an admin opens the page of an accountant whose staff list holds an employee who has signed in
- **THEN** the team card shows that employee's name, email, date added, and a signed-in mark

#### Scenario: Member who never signed in
- **WHEN** the staff list holds an address that has never signed in
- **THEN** the team card shows that email with the date added and a not-signed-in-yet mark, and no name

#### Scenario: Empty team
- **WHEN** an admin opens the page of an accountant with no staff
- **THEN** the team card says there are no team members

#### Scenario: No management from the admin page
- **WHEN** an admin looks at the team card
- **THEN** there is no control to add or remove a team member

#### Scenario: Old link to a staff member
- **WHEN** an admin opens an admin link that addresses a staff member's own email
- **THEN** the page of that staff member's accountant opens

### Requirement: The accountants list search finds staff members
The search box of the admin accountants list SHALL also match the email address of every address on an accountant's staff list and the name of every staff member who has signed in. When the search text matches a staff member and not the accountant's own name or email, the list SHALL show the accountant's row with a note naming the matched staff member, and opening that row SHALL open the accountant's page.

#### Scenario: Search by a staff member's email
- **WHEN** an admin types part of the email of an employee on accountant A's staff list
- **THEN** accountant A's row is shown with a note naming that employee, and no row for the employee is shown

#### Scenario: Search by a staff member's name
- **WHEN** an admin types part of the name of a signed-in employee of accountant A
- **THEN** accountant A's row is shown with a note naming that employee

#### Scenario: Opening the match
- **WHEN** the admin opens the row found through a staff member
- **THEN** accountant A's page opens, with the employee in its team card

#### Scenario: Search matching the accountant directly
- **WHEN** the search text matches accountant A's own name or email
- **THEN** accountant A's row is shown without a staff note

### Requirement: Addresses that cannot be on a staff list
The system SHALL refuse to add an address that is already in use in a way that conflicts with the staff role, with a message naming the reason: the accountant's own address; an address already on another accountant's staff list; an address that is an activated accountant; an address that is a full admin or a limited admin (a person who holds any admin permission). An address already on this accountant's list SHALL be refused as a duplicate. A malformed address SHALL be refused.

#### Scenario: Own address
- **WHEN** an accountant tries to add their own sign-in email
- **THEN** the add is refused with a message saying this is the account's own address

#### Scenario: Staff of another accountant
- **WHEN** accountant B tries to add an address that is already on accountant A's staff list
- **THEN** the add is refused with a message saying the address already belongs to another account's staff, and accountant A's list is unchanged

#### Scenario: Activated accountant
- **WHEN** an accountant tries to add the sign-in email of another activated accountant
- **THEN** the add is refused with a message saying that address is an accountant account

#### Scenario: Limited admin
- **WHEN** an accountant tries to add the sign-in email of a person who holds one admin permission
- **THEN** the add is refused with the same message as for the address of a full admin

#### Scenario: Duplicate
- **WHEN** an accountant adds an address that is already on their own list, in different letter case
- **THEN** the add is refused as a duplicate and the list keeps one entry
