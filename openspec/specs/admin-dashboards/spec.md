# admin-dashboards Specification

## Purpose

Lets an admin put a view of his own in the admin panel without a change of the platform's code: a dashboard is one HTML file that he builds with Claude Code on his own machine and pushes to the platform. Defines the dashboards tab and its cards, the screen of one dashboard, what a dashboard file is, how it is shown isolated from the app, how it reads live numbers, how it asks its screen to open the conversation of a client, the push API and its ticket, the limits, the audit of every change, and the skill that teaches Claude Code to build and push a dashboard.

## Requirements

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

### Requirement: A press on a card opens the screen of the dashboard
A press on a card SHALL open a screen that shows the full dashboard. The screen SHALL show the name of the dashboard, its two dates and its creator above the dashboard, a control that goes back to the cards, and the dashboard itself in the full width of the screen.

The screen of a dashboard SHALL have its own address, which holds the id of the dashboard, so that a link opens the same dashboard for another person who holds `screen.dashboards`.

When the address names a dashboard that does not exist, the screen SHALL say that the dashboard was not found and SHALL offer the way back to the cards.

#### Scenario: Opening a dashboard
- **WHEN** a person presses the card of a dashboard
- **THEN** the screen of that dashboard opens, shows its name, dates and creator, and shows the page of the dashboard as its creator built it

#### Scenario: A shared link
- **WHEN** a person who holds `screen.dashboards` opens the address of a dashboard that another person sent him
- **THEN** the screen of that dashboard opens

#### Scenario: A deleted dashboard
- **WHEN** a person opens the address of a dashboard that was deleted
- **THEN** the screen says the dashboard was not found, and shows the way back to the cards

### Requirement: A dashboard is one HTML file stored as data
A dashboard SHALL be one HTML file. The platform SHALL store it as data and SHALL show it as it was pushed. A dashboard SHALL NOT be part of the code of the platform: adding, replacing or deleting one SHALL need no change of the code and no deploy.

The name of a dashboard SHALL be the text of the `<title>` of its file. The description of a dashboard SHALL be the content of the `<meta name="description">` of its file, and a dashboard without one SHALL have no description. So replacing the file SHALL also replace the name and the description.

The platform SHALL refuse a file:

- that has no `<title>`, or whose title is empty or longer than 120 characters;
- that is larger than 2 MB;
- that is not sent as HTML.

A refused file SHALL change nothing, and the reply SHALL say which rule refused it.

#### Scenario: The name comes from the file
- **WHEN** a file whose title is "Cost per accountant" is pushed as a new dashboard
- **THEN** a dashboard named "Cost per accountant" is on the tab

#### Scenario: A rename is a push
- **WHEN** the file of that dashboard is replaced by a file whose title is "Cost per accountant, December"
- **THEN** the card shows the new name, the same creator and the same creation date

#### Scenario: A file with no title
- **WHEN** a file with no `<title>` is pushed
- **THEN** the server refuses it with the code that says the title is missing, and no dashboard is stored or changed

#### Scenario: A file that is too large
- **WHEN** a file of 3 MB is pushed
- **THEN** the server refuses it with the code that says the file is too large, and no dashboard is stored or changed

### Requirement: A dashboard is shown isolated from the app
The page of a dashboard SHALL run its own scripts and styles, and SHALL be isolated from the app that shows it. The page of a dashboard:

- SHALL NOT be able to read or use the sign-in of the person who views it;
- SHALL NOT be able to send a request to the API of the platform in the name of the viewer; the one thing it can get of the platform is the rows of a data page for analysis, through the screen (see "A dashboard reads live numbers through its screen");
- SHALL NOT be able to load or send anything over the network: no script, style, picture, font or data from another address, and no request to any address;
- SHALL NOT be able to read or change the admin panel around it, to move the browser to another address, to open a window or to send a form.

The one thing a dashboard can make its screen do, besides reading the rows of a data page, is to open the conversation of a client in a new tab, after a press of the person (see "A dashboard asks its screen to open the conversation of a client"). The screen opens that tab; the page of the dashboard itself still opens nothing.

The stored page of a dashboard SHALL be shown only inside the screen of the dashboard. It SHALL NOT be served as a page of its own: when a person opens its address directly in the browser, the screen of the dashboard SHALL open instead.

So a dashboard SHALL show only what its own file holds (its scripts, its styles, its pictures and any number written in it) and the rows it gets through the screen.

#### Scenario: A dashboard with a chart
- **WHEN** a dashboard whose file holds a chart script and its numbers is opened
- **THEN** the chart is drawn

#### Scenario: A dashboard that calls the API
- **WHEN** a dashboard whose script requests the list of accountants from the API of the platform is opened by a full admin
- **THEN** the request is not sent, and the dashboard receives no list of accountants

#### Scenario: A dashboard that loads a script from another site
- **WHEN** a dashboard whose file names a script at another address is opened
- **THEN** the script is not loaded

#### Scenario: A dashboard that moves itself to another site
- **WHEN** a dashboard whose script sets its own address to a page of another site is opened
- **THEN** the other page is not loaded, in the screen and in the browser

#### Scenario: A dashboard that opens a window by itself
- **WHEN** a dashboard whose script opens a window, or holds a link to another address that the person presses, is opened
- **THEN** no window and no tab opens

#### Scenario: The stored page opened directly
- **WHEN** a signed-in admin opens the address of the stored page of a dashboard in a browser tab of its own
- **THEN** the scripts of the dashboard do not run in that tab, and the screen of the dashboard opens

### Requirement: A dashboard reads live numbers through its screen
A dashboard SHALL be able to ask the screen that shows it for rows of a data page for analysis. The screen SHALL read the page from the server and SHALL hand the reply to the dashboard: the rows and the mark of the next part, as the data page returned them.

A dashboard SHALL be able to ask only for a data page of the list of data pages for analysis, by its name, with the filters that data page accepts (an accountant, an agent, a client, the dates, the number of rows, the mark of the next part). The screen SHALL give a dashboard no other data, and SHALL never send a request that changes something for a dashboard. The one other request the screen accepts from a dashboard is the request to open the conversation of a client (see "A dashboard asks its screen to open the conversation of a client"), which gives the dashboard no data; the screen SHALL refuse every request that is neither of the two.

The screen SHALL read with the permissions of the person who is looking at the dashboard, not of the person who created it. When that person may not read the data page, the dashboard SHALL get a refusal with the code that says he has no permission, for that request only; the other requests of the same dashboard SHALL still be answered. A full admin SHALL get every data page.

A refusal or a failure of the server SHALL reach the dashboard with its code: no permission, a wrong parameter, a request that ran too long, a data page that is not in the list, or a failure.

The screen SHALL answer only the dashboard it shows. A message from any other page or frame SHALL get no rows.

#### Scenario: A dashboard of the cost per day
- **WHEN** a person who holds `screen.dashboards` and `data.usage` opens a dashboard that asks for the `llm-calls` page of the last 30 days
- **THEN** the dashboard gets the rows of those calls and draws its chart from them

#### Scenario: A page with more rows than one reply
- **WHEN** the reply of a data page holds a mark of a next part, and the dashboard asks for the same page with that mark
- **THEN** the dashboard gets the rows that follow

#### Scenario: A viewer without the data permission
- **WHEN** a person who holds `screen.dashboards` and `data.usage`, and not `data.documents`, opens a dashboard that asks for the `llm-calls` page and for the `documents` page
- **THEN** the dashboard gets the rows of the calls, and for the documents it gets the refusal that says he has no permission

#### Scenario: The creator may read more than the viewer
- **WHEN** a full admin pushed a dashboard that asks for the `clients` page, and a person without `data.clients` opens it
- **THEN** that person gets no row of the `clients` page

#### Scenario: A request for something else
- **WHEN** a dashboard asks the screen for the list of accountants, or names an address in place of the name of a data page
- **THEN** the screen sends no request to the server, and the dashboard gets the refusal that says the data page is not in the list

#### Scenario: A dashboard that holds its own numbers
- **WHEN** a dashboard that asks the screen for nothing is opened
- **THEN** it is shown as its file is, and the screen sends no request for a data page

### Requirement: Live numbers are read when the dashboard is loaded, never periodically
The numbers of a dashboard SHALL be read from the server when the dashboard is opened, and again only when the dashboard is loaded again: the person opens it again or refreshes the page. The numbers SHALL NOT change while a dashboard stays open.

To keep this, within one opening of a dashboard the screen SHALL read each question (the same data page with the same filters and the same mark of the next part) from the server once. When the dashboard asks the same question again in the same opening, the screen SHALL give the first reply again and SHALL send no request to the server.

The screen SHALL read at most 200 replies from the server in one opening of a dashboard, one request at a time. A request past that limit SHALL get a refusal with the code that says the limit was reached.

The screen SHALL show, above a dashboard that read live numbers, the time at which the numbers were read.

#### Scenario: A dashboard with a timer
- **WHEN** a dashboard asks for the same data page with the same filters every minute, and stays open for an hour
- **THEN** the server gets that request once, and the dashboard gets the same rows every time

#### Scenario: A refresh
- **WHEN** a person refreshes the page of an open dashboard, and a new LLM call was made since he opened it
- **THEN** the dashboard reads the data page again and its numbers hold the new call

#### Scenario: Opening it again
- **WHEN** a person goes back to the cards and opens the same dashboard again
- **THEN** the dashboard reads its data pages again

#### Scenario: A dashboard that asks without end
- **WHEN** a dashboard asks for a different day of a data page in a loop
- **THEN** after 200 replies the screen sends no more requests to the server in this opening, and each later request gets the refusal that says the limit was reached

#### Scenario: The time of the numbers
- **WHEN** a person opens a dashboard that reads a data page at 10:00 and looks at it at 12:00 without a refresh
- **THEN** the screen shows that the numbers were read at 10:00

### Requirement: A dashboard asks its screen to open the conversation of a client
A dashboard SHALL be able to ask the screen that shows it to open the conversation of one client. The request SHALL carry the id of the client and nothing else: a dashboard SHALL NOT be able to name an address, a screen or any other target.

For such a request the screen SHALL open, in a new browser tab, the client link of that client (see the capability `client-links`). The screen SHALL build the address itself, from the id alone.

The screen SHALL open a tab only right after a press of the person inside the dashboard. A request that arrives with no such press (when the dashboard is loaded, from a timer, in a loop) SHALL open nothing. One press SHALL open at most one tab.

The screen SHALL give the dashboard no data for this request. The reply SHALL say only that the tab was asked for, or why the request was refused: the id is not a valid client id, or there was no press. The reply SHALL NOT say whether the client exists, and SHALL hold no address, name or email address.

The new tab SHALL give the dashboard no way to reach it: the dashboard SHALL NOT be able to read the new tab or to change its address.

The screen SHALL answer this request only for the dashboard it shows, as for the live numbers.

What the person sees in the new tab SHALL be decided there, by his own permissions (see `client-links`). A person who may enter accounts SHALL see the conversation of the client in the new tab with no further press: the client link enters the account of the accountant by itself.

#### Scenario: A press on a client row
- **WHEN** a full admin presses, inside a dashboard, a row that asks to open the client with a valid id
- **THEN** a new browser tab opens on the client link of that client and shows the conversation of the client with no second press, and the tab of the dashboard stays open

#### Scenario: A dashboard that asks with no press
- **WHEN** a dashboard asks the screen to open a client when it is loaded, before the person pressed anything
- **THEN** no tab opens, and the dashboard gets the refusal that says there was no press

#### Scenario: A dashboard that asks in a loop after one press
- **WHEN** a person presses once inside a dashboard, and the dashboard then asks the screen to open ten clients
- **THEN** at most one tab opens

#### Scenario: A request that names an address
- **WHEN** a dashboard asks the screen to open the address of another site, or a text that is not a client id
- **THEN** no tab opens, and the dashboard gets the refusal that says the id is not valid

#### Scenario: A client id that does not exist
- **WHEN** a person presses a row whose client id matches no client
- **THEN** the reply to the dashboard is the same as for an existing client, and the new tab says the client was not found

#### Scenario: A viewer without the view-as permission
- **WHEN** a limited admin who holds `screen.dashboards` and not `view_as.start` presses a client row in a dashboard
- **THEN** the new tab says he has no permission to open the conversation, no view-as session starts, and the dashboard learns nothing about the client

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
- how a dashboard asks its screen to open the conversation of a client, with a short piece of script to put in the file; that a list of clients in a dashboard names each client by its id; that the request works only from a press of the person; and that a plain link in a dashboard opens nothing;
- how to get a push ticket through the person's signed-in browser, and how to send, replace and fetch a file with it;
- that a person replaces only a dashboard he created, and that for the dashboard of another person it offers to push a copy as a new dashboard of the person, and sends the copy only after he agrees;
- what each refusal code means and what to do next;
- to tell the person the address of the dashboard after a push.

The skill SHALL hold no key, no ticket and no password. The skill SHALL give no access by itself: a person with the skill and without a permission is refused.

The addresses and the refusal codes the skill names SHALL be the ones the server uses, and the pieces of script of the skill SHALL work with the screen as it is.

#### Scenario: A person with the skill and the permission
- **WHEN** a person who holds `dashboards.create` asks Claude Code, with the skill installed and Chrome signed in to the site, to make a dashboard of the cost per day
- **THEN** Claude Code builds one HTML file that reads the `llm-calls` page through its screen when it is loaded, pushes it, and tells him the address of the new dashboard

#### Scenario: A person with the skill and no permission
- **WHEN** a person who holds no dashboard action asks the same
- **THEN** the server refuses the ticket, and Claude Code tells him that the owner of the platform can give him the permission

#### Scenario: A change of the dashboard of another person
- **WHEN** a person who holds `dashboards.create` asks Claude Code to change a dashboard that another person created
- **THEN** the server refuses the replace, and Claude Code tells him that only the creator and the owner of the platform can change it, offers to push the changed file as a new dashboard of his own, and sends no other request for that dashboard

#### Scenario: A dashboard with a list of clients
- **WHEN** a person asks Claude Code for a dashboard where a press on a group lists its clients with a way to open each conversation
- **THEN** Claude Code builds a list that names each client by its id, with a control per row that asks the screen to open that client, and with no name and no address of a conversation in the file
