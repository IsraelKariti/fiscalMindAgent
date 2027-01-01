## ADDED Requirements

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

## MODIFIED Requirements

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
