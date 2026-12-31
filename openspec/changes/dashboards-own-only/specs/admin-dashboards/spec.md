## MODIFIED Requirements

### Requirement: The dashboards tab shows one card per dashboard
The admin panel SHALL have a tab named "dashboards". The tab SHALL show one card for every stored dashboard, whoever created it, the dashboard that was changed last first.

A card SHALL show:

- the name of the dashboard;
- its description, when it has one;
- the date it was created;
- the date it was last changed;
- the person who created it (the original creator), by the name the admin panel shows for a person, or by his email address when he has no name.

The creator of a dashboard SHALL stay on its card after a full admin replaces its file, and after the creator's account is removed.

When no dashboard is stored, the tab SHALL say so, and SHALL say that a dashboard is made with Claude Code.

A person SHALL see the tab only when he holds `screen.dashboards` or is a full admin.

#### Scenario: Three dashboards
- **WHEN** a person who holds `screen.dashboards` opens the tab and three dashboards are stored
- **THEN** he sees three cards, each with its name, its two dates and its creator, and the one changed last is first

#### Scenario: Dashboards of other people
- **WHEN** a person who holds `screen.dashboards` and created no dashboard opens the tab, and two other people created one dashboard each
- **THEN** he sees both cards and can open both dashboards

#### Scenario: A dashboard another person replaced
- **WHEN** person A created a dashboard and a full admin B replaced its file a week later
- **THEN** the card shows A as the creator, the day A created it as the creation date, and the day B replaced it as the date of the last change

#### Scenario: No dashboard yet
- **WHEN** a person opens the tab and no dashboard is stored
- **THEN** the tab shows no card and one line that says there is no dashboard yet and that one is made with Claude Code

#### Scenario: A person without the screen permission
- **WHEN** a limited admin who does not hold `screen.dashboards` opens the admin panel
- **THEN** the tab is not in his navigation, and the server refuses the list of the dashboards

### Requirement: A dashboard is pushed through a dedicated API with a short ticket
The platform SHALL have a dedicated API by which a program on the machine of an admin (Claude Code) pushes a dashboard file. The API SHALL be able to:

- store a file as a new dashboard, and return the id and the address of the new dashboard;
- replace the file of an existing dashboard;
- return the stored file of an existing dashboard, as it was pushed, so it can be changed and pushed again.

A request of this API SHALL carry a push ticket. A person SHALL get a push ticket from the server through his own sign-in in the browser. A push ticket:

- SHALL belong to the person who asked for it;
- SHALL stop working 10 minutes after it was given;
- SHALL open only the requests of this API, and no other request of the platform;
- SHALL be given only to a full admin or to a person who holds `dashboards.create`.

The platform SHALL NOT give a person a lasting key for this API.

The server SHALL decide every request of this API by what the owner of the ticket holds at the moment of the request:

- storing a new dashboard SHALL need `dashboards.create`;
- reading the stored file of a dashboard SHALL need `dashboards.create`, for every dashboard, whoever created it;
- replacing the file of a dashboard SHALL need `dashboards.create`, and the owner of the ticket SHALL be the person who created that dashboard;
- a full admin SHALL need none of these, and SHALL be able to replace the file of every dashboard.

A request to replace the file of a dashboard that another person created, or whose creator's account was removed, by a person who is not a full admin SHALL be refused with a code of its own, which says that only the creator of the dashboard and a full admin can change it. It SHALL change nothing.

A replace SHALL NOT change who the creator of a dashboard is, also when a full admin replaces the file.

A request with no ticket, with a ticket that is not valid or with a ticket that is too old SHALL be refused with a code that says the ticket is not valid, and SHALL change nothing.

#### Scenario: Pushing a new dashboard
- **WHEN** a person who holds `dashboards.create` gets a ticket and sends a valid file as a new dashboard
- **THEN** the dashboard is stored with him as its creator, the reply holds its id and its address, and its card is on the tab

#### Scenario: Replacing a dashboard
- **WHEN** a person who holds `dashboards.create` gets a ticket and sends a valid file for a dashboard he created
- **THEN** the screen of that dashboard shows the new file, the date of the last change is now, and the creator and the creation date are as before

#### Scenario: Create only
- **WHEN** a person who holds `dashboards.create` sends a valid file, with a valid ticket, for a dashboard that another person created
- **THEN** the server refuses it with the code that says only the creator and a full admin can change the dashboard, and the dashboard is not changed

#### Scenario: A full admin replaces the dashboard of another person
- **WHEN** a full admin sends a valid file, with a valid ticket, for a dashboard that a limited admin created
- **THEN** the file is replaced, the limited admin is still the creator, and he can still replace and delete that dashboard

#### Scenario: A dashboard whose creator is gone
- **WHEN** the account of the creator of a dashboard was removed, and a person who holds `dashboards.create` sends a file for that dashboard
- **THEN** the server refuses it with the same code, and a full admin who sends the same file replaces it

#### Scenario: Fetching a dashboard to change it
- **WHEN** a person who holds `dashboards.create` requests, with a valid ticket, the stored file of a dashboard he created
- **THEN** the reply is the file exactly as it was pushed

#### Scenario: Fetching the dashboard of another person to copy it
- **WHEN** a person who holds `dashboards.create` requests, with a valid ticket, the stored file of a dashboard that another person created, and then sends that file as a new dashboard
- **THEN** he gets the file, a new dashboard is stored with him as its creator, and the dashboard of the other person is not changed

#### Scenario: A ticket that is too old
- **WHEN** a file is sent with a ticket that was given 11 minutes ago
- **THEN** the server refuses it with the code that says the ticket is not valid, and nothing is stored

#### Scenario: A permission taken away after the ticket was given
- **WHEN** a person gets a ticket, a full admin switches off his `dashboards.create`, and he then sends a file as a new dashboard with that ticket
- **THEN** the server refuses it with the response that says he has no permission, and nothing is stored

#### Scenario: The creator lost the permission
- **WHEN** a person created a dashboard, a full admin switched off his `dashboards.create`, and he then sends a file for that dashboard with a ticket he got before
- **THEN** the server refuses it with the response that says he has no permission, and the dashboard is not changed

#### Scenario: A ticket used elsewhere
- **WHEN** a request for the list of accountants carries a valid push ticket and no sign-in
- **THEN** the server refuses it as a request with no sign-in

#### Scenario: A person with no dashboard action
- **WHEN** a person who holds only `screen.dashboards` asks for a push ticket
- **THEN** the server refuses, and no ticket is returned

### Requirement: A dashboard is deleted from its screen
The screen of a dashboard SHALL show a delete control to the person who created the dashboard, when he holds `dashboards.create`, and to a full admin, and to nobody else. A press on it SHALL ask the person to confirm inside the app, with the name of the dashboard. After the person confirms, the dashboard SHALL be removed for everyone, and the cards SHALL be shown.

The server SHALL refuse a delete request of a person without `dashboards.create`. The server SHALL refuse a delete request of a person who holds `dashboards.create` for a dashboard that another person created, or whose creator's account was removed, with the code that says only the creator of the dashboard and a full admin can change it. A full admin SHALL be able to delete every dashboard.

#### Scenario: Deleting a dashboard
- **WHEN** a person who holds `dashboards.create` presses delete on a dashboard he created and confirms
- **THEN** the dashboard has no card, and its address says the dashboard was not found

#### Scenario: Cancelling
- **WHEN** the same person presses delete and then cancels
- **THEN** the dashboard is not changed

#### Scenario: The dashboard of another person
- **WHEN** a person who holds `dashboards.create` opens a dashboard that another person created
- **THEN** he sees the dashboard and no delete control, and a delete request he sends is refused with the code that says only the creator and a full admin can change the dashboard

#### Scenario: A full admin deletes the dashboard of another person
- **WHEN** a full admin presses delete on a dashboard that a limited admin created and confirms
- **THEN** the dashboard is removed

#### Scenario: A person who may only see
- **WHEN** a person who holds `screen.dashboards` and no `dashboards.create` opens a dashboard
- **THEN** he sees no delete control, and a delete request he sends is refused

### Requirement: The screens copy the request for Claude Code
The dashboards tab SHALL show, to a person who holds `dashboards.create` or is a full admin, a control that copies a request line for Claude Code that asks to make a new dashboard on this site. The screen of a dashboard SHALL show, to the person who created the dashboard, when he holds `dashboards.create`, and to a full admin, a control that copies a request line that asks to change this dashboard and holds its address.

A person who may not do the action SHALL NOT see its control. The copied line SHALL hold no ticket and no other credential.

#### Scenario: Copying the request for a change
- **WHEN** a person who holds `dashboards.create` presses the control on the screen of a dashboard he created
- **THEN** his clipboard holds one line that names the skill, the action and the address of that dashboard, and no credential

#### Scenario: The dashboard of another person
- **WHEN** a person who holds `dashboards.create` opens a dashboard that another person created
- **THEN** he does not see the control that copies the change request, and on the tab he still sees the control for a new dashboard

#### Scenario: A person who may only see
- **WHEN** a person who holds `screen.dashboards` and no `dashboards.create` opens the tab and a dashboard
- **THEN** he sees neither control

### Requirement: Every change of a dashboard is audited
Storing a new dashboard, replacing the file of a dashboard and deleting a dashboard SHALL each be written to the audit trail with the person who did it, the dashboard, its name and the size of the file. The audit trail SHALL NOT hold the file itself.

A push or a replace that the server refuses for a person with a valid ticket SHALL also be written, with its refusal. A replace or a delete that the server refuses because the person did not create the dashboard SHALL be written, with its refusal and the dashboard. A delete that is refused for a missing permission is refused as every other admin action is.

#### Scenario: A replace in the audit trail
- **WHEN** a person replaces the file of a dashboard
- **THEN** the audit trail shows one event for it with his name, the id and the name of the dashboard and the size of the new file, and without the HTML

#### Scenario: A refused change of the dashboard of another person
- **WHEN** a person who holds `dashboards.create` sends a file for a dashboard that another person created
- **THEN** the audit trail shows one event for it with his name, the id of the dashboard and the refusal, and without the HTML

### Requirement: A skill teaches Claude Code to build and push a dashboard
The repository SHALL hold a skill for an AI assistant with a shell and a browser (Claude Code) that tells it:

- that a dashboard is one HTML file that holds its own scripts and styles, with a `<title>` and an optional description, and that it cannot reach the network when it is shown;
- how a dashboard asks its screen for the rows of a data page for analysis, with a short piece of script to put in the file, and that the names of the data pages and of their columns come from the list of the data pages, never from a guess;
- to read the numbers once, when the dashboard is loaded, and to set no timer that reads them again;
- to show, in the part of a dashboard whose data page was refused, a line that says the viewer has no permission for these numbers, and to keep the other parts working;
- to put no personal data in a dashboard: no name, phone number, email address, ID number, message text or file name of a client;
- how to get a push ticket through the person's signed-in browser, and how to send, replace and fetch a file with it;
- that a person replaces only a dashboard he created, and that for the dashboard of another person it offers to push a copy as a new dashboard of the person, and sends the copy only after he agrees;
- what each refusal code means and what to do next;
- to tell the person the address of the dashboard after a push.

The skill SHALL hold no key, no ticket and no password. The skill SHALL give no access by itself: a person with the skill and without a permission is refused.

The addresses and the refusal codes the skill names SHALL be the ones the server uses, and the piece of script of the skill SHALL work with the screen as it is.

#### Scenario: A person with the skill and the permission
- **WHEN** a person who holds `dashboards.create` asks Claude Code, with the skill installed and Chrome signed in to the site, to make a dashboard of the cost per day
- **THEN** Claude Code builds one HTML file that reads the `llm-calls` page through its screen when it is loaded, pushes it, and tells him the address of the new dashboard

#### Scenario: A person with the skill and no permission
- **WHEN** a person who holds no dashboard action asks the same
- **THEN** the server refuses the ticket, and Claude Code tells him that the owner of the platform can give him the permission

#### Scenario: A change of the dashboard of another person
- **WHEN** a person who holds `dashboards.create` asks Claude Code to change a dashboard that another person created
- **THEN** the server refuses the replace, and Claude Code tells him that only the creator and the owner of the platform can change it, offers to push the changed file as a new dashboard of his own, and sends no other request for that dashboard
