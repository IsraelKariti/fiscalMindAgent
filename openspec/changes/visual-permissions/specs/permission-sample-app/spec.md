## Purpose

The sample of the app on the page of a person: a copy of the real admin dashboard and of an accountant's account, filled with fictional data, on which a full admin sees what each permission opens and gives or takes it by pressing the thing itself.

## ADDED Requirements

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
A place is a thing a person opens: a tab of the admin dashboard, the account of an accountant, a tab of a client, a tab of the account settings. A press on a place in the sample SHALL only open it.

Above the tab row the page SHALL show a bar for the place that is open. The bar SHALL show the Hebrew name of the permission of that place, whether the person holds it, and one button: "מתן גישה" when he does not hold it, "ביטול גישה" when he does. The bar SHALL NOT show the sentence of the permission: the line next to it shows it for the thing under the pointer. The bar and that line SHALL be one thin row, and the row SHALL stay at the top of the screen while the page scrolls down the sample. The bar SHALL never be between the tab row and the screen under it.

A place the person holds SHALL keep its real look and get a frame in the purple of the app. A place he does not hold SHALL be grey with a broken line. The open place SHALL get a green frame in place of it: a full line when the person holds it, a broken line when he does not. The screen of an open place the person does not hold SHALL be shown grey. The two marks SHALL differ by more than color.

#### Scenario: Opening a tab changes nothing
- **WHEN** a full admin presses a tab of the sample that the person does not hold
- **THEN** the tab opens and shows its screen in grey, the bar names the screen and says the person does not see it, and nothing is saved

#### Scenario: Giving a screen
- **WHEN** he presses "מתן גישה" in the bar
- **THEN** the permission of the open screen is saved for the person, the green frame of the open tab becomes a full line, the screen is no longer grey, and the button says "ביטול גישה"

#### Scenario: The bar is above the tab row
- **WHEN** the sample is open on any place
- **THEN** the bar is above the tab row, and nothing of the page is between the tab row and the screen

### Requirement: A control or a part of a screen that a permission decides is itself the control
Every button, link, list, chip, card or tab content that a permission shows or hides in the real app, and that the sample draws, SHALL be a control of that permission in the sample. A press on it SHALL switch the permission on or off and SHALL NOT run the action of the real control: no dialog opens, nothing is added, sent, bought or deleted.

A part the person holds SHALL keep its real look and get the purple frame; a part he does not hold SHALL be grey with a broken line. When one permission decides several parts, every one of them SHALL carry the mark and switch it.

The page SHALL show, in one line next to the bar, the Hebrew name and the sentence of the permission of the part under the pointer or under keyboard focus, and SHALL name the permissions that go on together with it. A line too long for its room SHALL be cut, with the whole text in its tooltip, and the names of the permissions that go on together SHALL come before the part that is cut. When the pointer and the keyboard focus are on no place and no part, the page SHALL name no permission there, also right after a press. Every control of the sample SHALL be reachable and pressable with the keyboard, and SHALL say its permission and its state to a screen reader.

#### Scenario: The add button
- **WHEN** a full admin presses the "+ הוספה" button of the accountants screen in the sample, for a person who holds that screen and not the permission to add an accountant
- **THEN** no add dialog opens, the permission to add an accountant is saved for the person, and the button shows its real look with the purple frame

#### Scenario: A part that is not held
- **WHEN** the sample shows the page of a fictional accountant for a person who does not hold the permission to delete an accountant account
- **THEN** the delete button is shown grey with a broken line, and the line of the page says what the permission allows when the pointer is on it

#### Scenario: One permission, several parts
- **WHEN** a permission decides a button on two pages of the sample and the full admin switches it on from one of them
- **THEN** both buttons carry the purple frame

### Requirement: The sample includes the account of an accountant
Above the sample the page SHALL have a switch between two places: the admin dashboard and the account of a fictional accountant. The account SHALL look like the workspace an admin sees under "view as": the agents, the client list, the page of a client with its tabs, the conversation, the documents, and the account settings, all with fictional data.

In the account the bar SHALL carry the "view as" permission while no narrower place is open, and the permission of the open client tab or settings tab when one is open. The reading permissions and the workspace actions SHALL be controls by the same rules as in the admin dashboard. The "enter the account" button on the page of a fictional accountant SHALL be the control of the "view as" permission and SHALL NOT move the sample to the account: only the switch above the sample does.

#### Scenario: Seeing what "view as" opens
- **WHEN** a full admin moves the switch to the account of an accountant, for a person who holds the "view as" permission and the client list
- **THEN** he sees the workspace of a fictional accountant with a list of fictional clients in the purple frame, and the test clients, the deleted clients and the agent dashboard grey with a broken line

#### Scenario: A tab of a client
- **WHEN** he opens a fictional client and presses its documents tab
- **THEN** the tab opens with a fictional document list, the bar names the permission to see the document list, and its button gives or takes that permission

#### Scenario: A workspace action
- **WHEN** he presses the pause button of a fictional conversation
- **THEN** no conversation is paused, and the permission to pause and resume a conversation is switched for the person

### Requirement: The sample follows the rules of the person page
A press in the sample SHALL follow every rule of the person page (capability `user-permissions`): a permission switches on the permissions it needs and switches off the permissions that need it; every change is saved at once with no "save" control; switching off a permission that other held permissions need asks first in the warning dialog of the app, which lists them; a refused save shows a message that stays in view, and the sample shows the stored access again.

For a full admin the sample SHALL show every place and part with the frame of a held permission, and no press SHALL change anything. For a viewer who may not change access (an admin who only holds the permissions screen, the person looking at his own page, a staff address) the sample SHALL show the marks, places SHALL still open, and no press SHALL change anything. After an access level button is pressed and confirmed, the sample SHALL show the new set.

#### Scenario: A part that needs other permissions
- **WHEN** a full admin presses the conversation tab of a fictional client and gives it, for a person with no permission
- **THEN** the conversation, the client list, the "view as" permission and the accountants screen are saved at once, and all four carry the frame of a held permission where the sample draws them

#### Scenario: Taking a screen that other permissions need
- **WHEN** he presses "ביטול גישה" on the accountants screen for a person who also holds the "view as" permission and the client list
- **THEN** the warning dialog names the person and the three permissions, nothing changes until he confirms, and after it the three are grey with a broken line

#### Scenario: A viewer who may not change access
- **WHEN** an admin who only holds the permissions screen opens the page of another admin
- **THEN** the sample shows what that admin holds, its tabs open, and no press on a part and no button of the bar changes anything

#### Scenario: The sample of a full admin
- **WHEN** a full admin opens the page of another full admin
- **THEN** every tab and every part of the sample carries the frame of a held permission, and no press changes anything

### Requirement: Every permission is a part of the sample or a row of the permissions with no picture
Every permission of the list SHALL be reachable on the person page in exactly one of two forms: as a place or a part of the sample, or as a row of the view "הרשאות בלי תמונה" (the permissions the sample does not draw), which the third button of the sample card shows in place of the sample. The four analysis data permissions SHALL always be rows of that view, because they open no screen. A permission that is added to the list later and has no part in the sample SHALL appear as a row of that view without further work.

For a permission that is a part of the sample, the fictional data SHALL be such that the part is shown: the full admin can reach it by opening places of the sample. The checks of the project SHALL fail when a permission is recorded as drawn and the sample does not show its part.

#### Scenario: A permission the sample does not draw
- **WHEN** a full admin presses the button of the permissions with no picture
- **THEN** it holds the four analysis data permissions and every other permission the sample does not draw, each with its name, its sentence and a switch, and none of them is a part of the sample

#### Scenario: A new permission
- **WHEN** a permission is added to the list and no screen of the sample draws it
- **THEN** it is a row of the permissions with no picture on the person page, and a full admin can switch it

#### Scenario: A drawn permission that the sample lost
- **WHEN** a permission is recorded as drawn and a change of a screen or of the fictional data makes its part no longer shown anywhere in the sample
- **THEN** a check of the project fails and names the permission
