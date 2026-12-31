# permission-sample-app Specification

## Purpose

The sample of the app on the page of a person: a copy of the real admin dashboard and of an accountant's account, filled with fictional data, on which a full admin sees what each permission opens, chooses the thing by pressing it, and gives or takes its permission with the switch of the bar above the sample.

## Requirements

### Requirement: The person page shows a sample of the app with fictional data
The page of an admin SHALL show a sample of the app. The sample SHALL look like the real admin dashboard: the same tab row in the same order, in one row, and under it the screen of the open tab with the same layout, the same texts and the same controls as the real screen. A press on a row that opens a page in the real app (an accountant, an agent, a client) SHALL open the same page in the sample.

Every piece of data in the sample SHALL be fictional: names, email addresses, phone numbers, messages, files, costs and counts. The sample SHALL send no request to the server and SHALL show no data of the platform. The page SHALL say in words that the data of the sample is not real.

The sample SHALL show the app as an admin who is not a full admin sees it when he holds every permission: a control that only a full admin has is not part of the sample.

The sample SHALL take the height of its content: it SHALL have no scroll bar of its own, and its tab row SHALL not scroll sideways on a desktop screen.

#### Scenario: The accountants tab
- **WHEN** a full admin opens the page of an admin and opens the accountants tab of the sample
- **THEN** he sees the accountants screen as in the real app, with its title, its add button, its search box, its status filter and its table, and the table lists fictional accountants

#### Scenario: A row opens its page
- **WHEN** he presses the name of a fictional accountant in the sample
- **THEN** the page of that accountant opens in the sample, with the same cards and buttons as the real page

#### Scenario: Nothing real is shown
- **WHEN** the sample is open on any screen
- **THEN** no name, address, number, message or cost of a real accountant or client is shown, and the browser sent no request for data to the server on behalf of the sample

#### Scenario: The sample has no scroll bar of its own
- **WHEN** the sample shows a screen that is longer than the window
- **THEN** the page scrolls as a whole, and the sample shows no scroll bar inside it

### Requirement: A place of the sample is a permission that a bar above the sample gives and takes
A place is a thing a person opens: a tab of the admin dashboard, the account of an accountant, a tab of a client, a tab of the account settings. A press on a place in the sample SHALL only open it. No press inside the sample SHALL give or take a permission, on a place or on a part: the switch of the bar is the only control of the page that changes a permission the sample draws.

Above the tab row the page SHALL show one bar. The bar SHALL speak of the part that was pressed last on the open screen, and of the open place when no part was pressed since the place was opened. The bar SHALL show the Hebrew name of that permission, the names of the other permissions its switch would switch together with it, and one switch, of the same kind as the switches of the rows: on when the person holds the permission, off when he does not, and a press changes it. The bar SHALL NOT show a state label next to an action button ("has access" next to "cancel access"): the switch is both. The bar SHALL NOT show the sentence of the permission: the line next to it shows it for the thing under the pointer. The bar and that line SHALL be one thin row, and the row SHALL stay at the top of the screen while the page scrolls down the sample. The bar SHALL never be between the tab row and the screen under it.

A place the person holds SHALL keep its real look and get a frame in the purple of the app. A place he does not hold SHALL be grey with a broken line. The thing the bar speaks of (the open place, or the part that was pressed) SHALL get a green frame in place of it: a full line when the person holds it, a broken line when he does not. The screen of an open place the person does not hold SHALL be shown grey. The two marks SHALL differ by more than color.

#### Scenario: Opening a tab changes nothing
- **WHEN** a full admin presses a tab of the sample that the person does not hold
- **THEN** the tab opens and shows its screen in grey, the bar names the screen and says the person does not see it, and nothing is saved

#### Scenario: Giving a screen
- **WHEN** he presses the switch of the bar, which is off
- **THEN** the permission of the open screen is saved for the person, the green frame of the open tab becomes a full line, the screen is no longer grey, and the switch is on

#### Scenario: The bar is above the tab row
- **WHEN** the sample is open on any place
- **THEN** the bar is above the tab row, and nothing of the page is between the tab row and the screen

### Requirement: A control or a part of a screen that a permission decides is itself the control
Every button, link, list, chip, card or tab content that a permission shows or hides in the real app, and that the sample draws, SHALL be a part of that permission in the sample. A press on it SHALL choose it: the bar SHALL then speak of its permission, and the part SHALL get the green frame. The press SHALL NOT change any permission, of the part or of the place it is in, and SHALL NOT run the action of the real control: no dialog opens, nothing is added, sent, bought or deleted. A press on a place, or opening another screen, SHALL make the bar speak of the open place again.

A part the person holds SHALL keep its real look and get the purple frame; a part he does not hold SHALL be grey with a broken line. When one permission decides several parts, every one of them SHALL carry the mark and switch it.

The page SHALL show, in one line next to the bar, the Hebrew name and the sentence of the permission of the part under the pointer or under keyboard focus, and SHALL name the permissions that go on together with it. A line too long for its room SHALL be cut, with the whole text in its tooltip, and the names of the permissions that go on together SHALL come before the part that is cut. When the pointer and the keyboard focus are on no place and no part, the page SHALL name no permission there, also right after a press. Every control of the sample SHALL be reachable and pressable with the keyboard, and SHALL say its permission and its state to a screen reader.

#### Scenario: The add button
- **WHEN** a full admin presses the "+ הוספה" button of the accountants screen in the sample, for a person who holds that screen and not the permission to add an accountant
- **THEN** no add dialog opens, nothing is saved, the bar names the permission to add an accountant with its switch off, and the add button gets the green broken frame
- **WHEN** he then presses the switch of the bar
- **THEN** the permission to add an accountant is saved for the person, and the button shows its real look with a full frame

#### Scenario: A press on a part of a tab that is not held
- **WHEN** a full admin opens the site access tab for a person who does not hold it and presses the route switch of a site
- **THEN** nothing is saved, the tab is still grey with a broken line, and the bar names the route permission and says that the site access screen goes on together with it

#### Scenario: A part that is not held
- **WHEN** the sample shows the page of a fictional accountant for a person who does not hold the permission to delete an accountant account
- **THEN** the delete button is shown grey with a broken line, and the line of the page says what the permission allows when the pointer is on it

#### Scenario: One permission, several parts
- **WHEN** a permission decides a button on two pages of the sample and the full admin chooses it on one of them and gives it with the bar
- **THEN** both buttons carry the purple frame

### Requirement: The sample includes the account of an accountant
Above the sample the page SHALL have a switch between two places: the admin dashboard and the account of a fictional accountant. The account SHALL look like the workspace an admin sees under "view as": the agents, the client list, the page of a client with its tabs, the conversation, the documents, and the account settings, all with fictional data.

In the account the bar SHALL carry the "view as" permission while no narrower place is open, and the permission of the open client tab or settings tab when one is open. The reading permissions and the workspace actions SHALL be parts by the same rules as in the admin dashboard. The "enter the account" button on the page of a fictional accountant SHALL be the part of the "view as" permission and SHALL NOT move the sample to the account: only the switch above the sample does.

#### Scenario: Seeing what "view as" opens
- **WHEN** a full admin moves the switch to the account of an accountant, for a person who holds the "view as" permission and the client list
- **THEN** he sees the workspace of a fictional accountant with a list of fictional clients in the purple frame, and the test clients, the deleted clients and the agent dashboard grey with a broken line

#### Scenario: A tab of a client
- **WHEN** he opens a fictional client and presses its documents tab
- **THEN** the tab opens with a fictional document list, the bar names the permission to see the document list, and its button gives or takes that permission

#### Scenario: A workspace action
- **WHEN** he presses the pause button of a fictional conversation
- **THEN** no conversation is paused, nothing is saved, and the bar names the permission to pause and resume a conversation, which its button gives

### Requirement: The sample follows the rules of the person page
The switch of the bar SHALL follow every rule of the person page (capability `user-permissions`): a permission switches on the permissions it needs and switches off the permissions that need it; every change is saved at once with no "save" control; switching off a permission that other held permissions need asks first in the warning dialog of the app, which lists them; a refused save shows a message that stays in view, and the sample shows the stored access again.

For a full admin the sample SHALL show every place and part with the frame of a held permission, and no press SHALL change anything. For a viewer who may not change access (an admin who only holds the permissions screen, the person looking at his own page, a staff address) the sample SHALL show the marks, places SHALL still open, and no press SHALL change anything. After an access level button is pressed and confirmed, the sample SHALL show the new set.

#### Scenario: A part that needs other permissions
- **WHEN** a full admin presses the conversation tab of a fictional client and gives it, for a person with no permission
- **THEN** the conversation, the client list, the "view as" permission and the accountants screen are saved at once, and all four carry the frame of a held permission where the sample draws them

#### Scenario: Taking a screen that other permissions need
- **WHEN** he switches off the bar on the accountants screen for a person who also holds the "view as" permission and the client list
- **THEN** the warning dialog names the person and the three permissions, nothing changes until he confirms, and after it the three are grey with a broken line

#### Scenario: A viewer who may not change access
- **WHEN** an admin who only holds the permissions screen opens the page of another admin
- **THEN** the sample shows what that admin holds, its tabs open, and no press on a part and no switch of the bar changes anything

#### Scenario: The sample of a full admin
- **WHEN** a full admin opens the page of another full admin
- **THEN** every tab and every part of the sample carries the frame of a held permission, and no press changes anything

### Requirement: Every permission is a part of the sample or a row of the permissions with no picture
Every permission of the list SHALL be reachable on the person page in exactly one of two forms: as a place or a part of the sample, or as a card of one of two tabs of cards, which come after the two tabs of the sample in the sample card and are shown in place of the sample: "הרשאות ניתוח" (the analysis data permissions, whose every address is a data page under `/api/admin/analysis-data/`) and "הרשאות אחרות" (every other permission the sample does not draw). The four analysis data permissions SHALL always be cards of the first tab, because they open no screen. A permission that is added to the list later and has no part in the sample SHALL appear as a card of the second tab without further work. A tab with no card SHALL NOT be shown.

Above its cards the tab "הרשאות ניתוח" SHALL say in plain Hebrew that these permissions open no screen, that a person, or an AI assistant in his browser, reads tables of data from the server with them, that the tables hold ids, states, dates and numbers and never a name, a phone, an email address, the text of a message or a file name, that they are read-only, and that the data is not anonymous for a person who also holds a permission that shows names. Every card of the two tabs SHALL say in plain Hebrew what the permission reveals or allows; a data row SHALL also say what it does not reveal, and a card of the tab "הרשאות אחרות" SHALL also say why the sample has no button for it. A row with no such text (a permission added later) SHALL show the sentence of the list. Every permission of the two tabs SHALL be a card of its own, with a frame and a gap to the next card, and SHALL name the server addresses its permission opens, each as the method and the path of the route. The checks of the project SHALL fail when the addresses of a card are not the routes the server guards with that permission.

For a permission that is a part of the sample, the fictional data SHALL be such that the part is shown: the full admin can reach it by opening places of the sample. The checks of the project SHALL fail when a permission is recorded as drawn and the sample does not show its part.

#### Scenario: A permission the sample does not draw
- **WHEN** a full admin opens the tabs "הרשאות ניתוח" and "הרשאות אחרות"
- **THEN** the first holds the four analysis data permissions and the second every other permission the sample does not draw, each with its name, its text and a switch, and none of them is a part of the sample

#### Scenario: The owner reads what a data permission reveals
- **WHEN** a full admin opens the tab "הרשאות ניתוח"
- **THEN** it holds only the analysis data permissions, with a short text on what such a permission is, and each of them is a card that says what it reveals, what it does not reveal, and the server addresses it opens

#### Scenario: A new permission
- **WHEN** a permission is added to the list and no screen of the sample draws it
- **THEN** it is a card of the tab "הרשאות אחרות" on the person page, and a full admin can switch it

#### Scenario: A drawn permission that the sample lost
- **WHEN** a permission is recorded as drawn and a change of a screen or of the fictional data makes its part no longer shown anywhere in the sample
- **THEN** a check of the project fails and names the permission

### Requirement: The options of the trace view picker are the parts of the two trace permissions
In the sample of the app, the conversation tab of a client SHALL draw the view picker of the trace with its options shown side by side, not as a closed dropdown. The options "קריאות מתכנן" and "כל קריאות ה-LLM" SHALL be parts of the permission `see.llm_calls`, and the option "שלבי קוד" SHALL be a part of the permission `see.code_steps`. The option "ללא" and the costs checkbox SHALL be drawn as they are and SHALL be no control of a permission.

A press on an option in the sample SHALL choose its permission for the bar above the sample and SHALL NOT change which rows the conversation of the sample shows. The conversation of the sample SHALL show every LLM call row and every code step row of its fictional client, in their blocks, whatever the person of the page holds.

#### Scenario: The person holds the LLM calls and not the code steps
- **WHEN** a full admin opens the conversation of the fictional client in the sample, for a person who holds `see.llm_calls` and not `see.code_steps`
- **THEN** the options "קריאות מתכנן" and "כל קריאות ה-LLM" carry the purple frame, and the option "שלבי קוד" is grey with a broken line

#### Scenario: A press on an option
- **WHEN** the full admin presses the option "שלבי קוד"
- **THEN** the bar names the permission to see the code steps with its switch, the option gets the green frame, and the rows of the conversation do not change

#### Scenario: One permission, two options
- **WHEN** the full admin presses "קריאות מתכנן" and gives the permission with the switch of the bar
- **THEN** both "קריאות מתכנן" and "כל קריאות ה-LLM" carry the purple frame
