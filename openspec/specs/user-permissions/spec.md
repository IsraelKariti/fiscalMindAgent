# user-permissions Specification

## Purpose
Defines the kinds of access a person can hold on the platform and which of them go together, and gives a full admin one screen that lists the admins and a page per person where he makes the person an admin and changes that person's access.

## Requirements

### Requirement: Changes that would lock the platform are refused
The server SHALL refuse, with a message naming the reason: a change by a full admin of his own admin level; a change that lowers the last full admin; and a change that creates a combination that is not allowed.

#### Scenario: Changing his own level
- **WHEN** a full admin tries to lower his own admin level
- **THEN** the change is refused with a message saying a person cannot change his own admin access

#### Scenario: The last full admin
- **WHEN** only one full admin exists and another request tries to lower him
- **THEN** the change is refused with a message saying he is the last full admin

### Requirement: A person holds admin access, an accountant account or a staff place
A person on the platform SHALL hold any of these kinds of access, and no other kind:

- Admin access: none, limited admin, or full admin. A limited admin is a person who was made an admin and is not a full admin; he holds a set of the admin permissions, which can be empty. A full admin holds all of them.
- An accountant account: activated or not activated.
- Staff of one accountant: the person's address is on that accountant's staff list.

These combinations SHALL be allowed: a limited admin with an activated accountant account; an accountant account alone; admin access alone; staff alone. These SHALL NOT be allowed, and a change that would create one SHALL be refused with a message naming the reason: a full admin with an activated accountant account; a staff member with any admin access, also an admin with no permission; a staff member with an activated accountant account.

A person SHALL NOT be a limited admin and a full admin at the same time: making a person a full admin SHALL replace his set of permissions.

#### Scenario: Limited admin and accountant together
- **WHEN** a full admin makes an activated accountant an admin and gives him permissions
- **THEN** the change is accepted, and the person is both

#### Scenario: An admin with no permission
- **WHEN** a full admin makes a person an admin and switches no permission on
- **THEN** the person is a limited admin who holds no permission

#### Scenario: Full admin for an activated accountant
- **WHEN** a full admin makes an activated accountant a full admin
- **THEN** the change is refused with a message saying the accountant account must be deactivated first

#### Scenario: An accountant account for a full admin
- **WHEN** a full admin activates an accountant account for a person who is a full admin
- **THEN** the change is refused with a message saying a full admin cannot be an accountant

#### Scenario: Admin access for a staff member
- **WHEN** a full admin makes an admin of a person whose address is on an accountant's staff list
- **THEN** the change is refused with a message saying the address is on a staff list

#### Scenario: A staff place for an admin with no permission
- **WHEN** an accountant adds to his staff list the address of an admin who holds no permission
- **THEN** the change is refused with a message saying the address is an admin account

### Requirement: The permissions screen lists the admins and opens the page of a person
The admin panel SHALL have a screen named "הרשאות", in Hebrew and right to left, that shows one card per person, over the full width, and no table. The screen SHALL list every admin: every full admin and every limited admin, whether or not he holds a permission and whether or not he has signed in yet. The screen SHALL NOT list a person who is not an admin: an accountant, a staff member, or a person with no access.

Each card SHALL show the person's name when known, the email address, whether the person has signed in yet, and one line per kind of access the person holds. Each line SHALL say in plain words what that access allows:

- full admin: sees and changes everything;
- limited admin: the line names the screens he sees, and says whether he may view as accountants and whether he may change anything; for an admin with no permission the line says that he holds no permission yet;
- accountant, for an admin who also has an activated accountant account: has a workspace of his own with its agents and clients, and the line names the agent types enabled for him.

The card of a person SHALL open the page of that person. The page of a person who is not an admin SHALL open by its address too, with the "make admin" button only.

The screen SHALL have a search box that matches the name and the email address, and a filter by admin level: full admin or limited admin. The card of an admin who is an accountant SHALL link to that accountant's page.

A person who holds the permission to see this screen and is not a full admin SHALL see every card and every person's page, and SHALL see no control that changes anything on them.

#### Scenario: A person with two kinds of access
- **WHEN** a person is a limited admin and an activated accountant with one agent type enabled
- **THEN** his card shows two lines: the limited admin line, and the accountant line naming the agent type

#### Scenario: An accountant who is not an admin
- **WHEN** a person is an activated accountant and was never made an admin
- **THEN** the screen shows no card for him

#### Scenario: A staff member
- **WHEN** a person's address is on an accountant's staff list
- **THEN** the screen shows no card for him

#### Scenario: An admin with no permission
- **WHEN** a person was made an admin and holds no permission
- **THEN** the screen shows his card, with a line that says he holds no permission yet

#### Scenario: Filtering
- **WHEN** the admin chooses the filter "limited admin"
- **THEN** only the cards of limited admins are shown, with and without permissions

#### Scenario: Opening a person
- **WHEN** a full admin clicks the card of a person
- **THEN** the page of that person opens, at an address of its own that can be reloaded and shared

#### Scenario: A limited admin opens the screen
- **WHEN** a limited admin who holds the permission to see the permissions screen opens it and then opens a person's page
- **THEN** he sees every card, and on the page every row with its state, and no control that changes a person's access

### Requirement: A full admin changes a person's access on the person's page
Every person SHALL have a page of his own. The page SHALL show the person's name, email address and whether he signed in. For an admin the page SHALL also show three access level buttons and every admin permission; for a person who is not an admin it SHALL show neither (see "A person becomes an admin by an explicit step"). The page SHALL hold permissions only: it SHALL have no control that activates or deactivates an accountant account. Every permission SHALL be shown in exactly one of two forms. A permission that the sample of the app draws (capability `permission-sample-app`) SHALL be a place or a part of the sample: the sample shows the admin dashboard and the account of an accountant with fictional data, and the place or the part itself shows whether the person holds the permission and switches it. Every other permission SHALL be a row of the view "הרשאות בלי תמונה" of the sample card: the card SHALL have a button with that name next to its buttons of the admin dashboard and of the account of an accountant, a press on it SHALL show the rows in place of the sample, and a press on one of the other two SHALL show the sample again, where the admin left it. The three SHALL be drawn as tabs of one box, of which exactly one is open: the open tab SHALL be joined to the box that holds its view, and the other two SHALL look closed. The page SHALL open on the sample. Each row SHALL show the Hebrew name of the permission, one sentence that says what it allows, and a switch, and saving a switch SHALL NOT leave the rows. A permission the sample draws SHALL NOT be shown as a row as well.

A full admin SHALL be able to switch each permission of an admin on or off on its own, by the switch of the bar above the sample, for the place or the part the bar speaks of, or by its row. A press inside the sample SHALL only choose what the bar speaks of and SHALL NOT change a permission. Every change SHALL be saved at once, without a "save" control: the page SHALL have no save bar, and the sample or the switch SHALL show the new state as soon as the switch of the bar or the switch is pressed. When the server refuses a save, the page SHALL show a message that stays in view and SHALL show the stored access again.

The page of an admin SHALL have three access level buttons: "no permissions" (every row off; the person stays an admin), "sees everything, changes nothing" (every screen row, the "view as" row, every reading row and every analysis data row), and "full admin". Each button SHALL be an action that sets every row of the page at once: pressing one SHALL replace the whole set of permissions of the person. A button SHALL NOT be a state: no button SHALL be shown as pressed or chosen, whatever the person holds. A button that would change nothing, because the person already holds exactly that access, SHALL NOT be pressable. The "full admin" button SHALL NOT be pressable for a person with an activated accountant account, and the page SHALL say why. For a full admin every permission SHALL be shown as held, in the sample and in the box, and not changeable one by one, and the page SHALL say in words that the person is a full admin.

A person who held the whole "sees everything, changes nothing" set before the analysis data rows existed SHALL hold them too, so the "sees everything, changes nothing" button changes nothing for him.

On the same page a full admin SHALL be able to make an admin a full admin, with the "full admin" button, or take that away, with one of the other two buttons. An accountant account, the agent types an accountant has, and the staff list of an accountant SHALL NOT be changed from this page: an accountant account is activated and deactivated on the accountants screen.

A full admin SHALL be able to add an admin by email address and choose his starting access: no permissions yet (the choice the form starts with), every reading permission, or the full admin level. The form SHALL accept every address: an address the platform does not know, and the address of a person who already has an account, also an activated accountant. The person SHALL become an admin with the chosen access, and his page SHALL open. The form SHALL refuse, with a message naming the reason: an address that is on a staff list; a person who is already an admin; and the full admin level for a person with an activated accountant account. A person added this way who has not signed in yet SHALL get the chosen access at his first sign-in with that address. Adding an admin SHALL NOT create or change an accountant account: the form has no control for it, and the account is activated only by its own step on the accountants screen. A limited admin who has an activated accountant account SHALL use his own workspace in full, whatever permissions he holds.

A change SHALL take effect on the person's next request, without a new sign-in.

Every press of an access level button SHALL ask first in a warning dialog of the app, not a browser popup, that names the person, says what he gets or loses, and lists the rows he loses when the button is "sees everything, changes nothing". Switching off a row that other rows need SHALL ask first in the same kind of dialog, which lists every row that goes off. Switching one row on, and switching off a row that no other held row needs, SHALL be saved without a dialog.

Only a full admin SHALL be able to make these changes. The server SHALL refuse them from anyone else.

#### Scenario: The owner's example
- **WHEN** a full admin opens the page of an admin and switches on "see the conversation"
- **THEN** "see the client list", "view as an accountant" and "see the accountants screen" are switched on with it, the four rows are saved at once with no further click, and on his next request the person sees the accountants list, can enter an accountant's workspace, reads the client list and the conversations there, sees no file and no document, and can change nothing

#### Scenario: One more row for one person
- **WHEN** a full admin later switches on "pause and resume a conversation" for the same person
- **THEN** that person can pause a conversation under "view as", and another person with the first rows only still cannot

#### Scenario: The access level "sees everything, changes nothing"
- **WHEN** a full admin presses "sees everything, changes nothing" on the page of an admin who holds one action row, and confirms the dialog
- **THEN** the dialog named the person and the action row he loses, the person holds every screen row, the "view as" row, every reading row and every analysis data row, and no row of an action, and the sample and the box show that set

#### Scenario: A person who already sees everything
- **WHEN** a person held every screen row, the "view as" row and every reading row before the analysis data rows were added, and a full admin opens his page after they were added
- **THEN** the person holds the four analysis data rows, and the "sees everything, changes nothing" button is not pressable

#### Scenario: The button "no access"
- **WHEN** a full admin presses "no permissions", the button that was named "no access", on the page of an admin who holds several rows, and confirms the dialog
- **THEN** every row of the page is off, the person holds no admin permission, he is still an admin, and the page still shows the sample and the button of the permissions with no picture

#### Scenario: A choice of the access level is cancelled
- **WHEN** a full admin presses "full admin" and closes the dialog without confirming
- **THEN** nothing is saved and every permission shows the state it showed before

#### Scenario: No button is shown as chosen
- **WHEN** a full admin opens the page of a person who holds exactly the rows of "sees everything, changes nothing"
- **THEN** none of the three buttons is drawn as pressed or chosen, and the "sees everything, changes nothing" button is not pressable

#### Scenario: The page shows the sample and one box
- **WHEN** a full admin opens the page of an admin who holds one screen row and nothing else
- **THEN** the page shows the sample of the app with the tab of that screen marked as held and every other tab marked as not held, no group box of rows, and the button "הרשאות בלי תמונה" next to the two buttons of the sample

#### Scenario: The groups open and close
- **WHEN** he presses the tab "הרשאות ניתוח" or the tab "הרשאות אחרות"
- **THEN** the cards of that tab with their switches take the place of the sample, the four analysis data permissions in the first tab and the other permissions with no picture in the second, a switch he presses is saved without leaving the tab, and a press on "לוח הניהול" shows the sample again

#### Scenario: Rows chosen one by one
- **WHEN** a person holds the four rows of the owner's example
- **THEN** the three buttons look the same as for any other admin, and each of them is pressable

#### Scenario: The page of a full admin
- **WHEN** a full admin opens the page of another full admin
- **THEN** every permission is shown as held, in the sample and in the rows of the permissions with no picture, and cannot be switched, the page says in words that the person is a full admin, the "full admin" button is not pressable, and the other two buttons are

#### Scenario: The full admin button for an activated accountant
- **WHEN** a full admin opens the page of an admin who has an activated accountant account
- **THEN** the "full admin" button is not pressable, the page says that the accountant account must be deactivated first, and the other two buttons, the sample and the rows work as for any other admin

#### Scenario: Taking a row away
- **WHEN** a full admin switches off a row an admin holds, which no other row of his needs
- **THEN** it is saved at once with no dialog, and the person's next request of that action is refused

#### Scenario: Taking away a row that other rows need
- **WHEN** a full admin switches off "see the accountants screen" for an admin who also holds "view as an accountant" and "see the client list"
- **THEN** a dialog names the person and the three rows, nothing changes until the confirmation, and after it the three rows are off

#### Scenario: A save is refused
- **WHEN** the server refuses the save of a change
- **THEN** the page shows a message that stays in view, and the page shows the stored state again

#### Scenario: Adding a person who never signed in
- **WHEN** a full admin adds an email address with two permissions, and later that person signs in with Google for the first time
- **THEN** the person is an admin who holds those two permissions from his first sign-in

#### Scenario: Adding a person with no access yet
- **WHEN** a full admin adds an email address with the starting point "no permissions yet", which was named "no access yet" and is the one the form starts with
- **THEN** the person is listed as an admin with no permission and no accountant account, and his page opens with every permission shown as not held

#### Scenario: Adding the address of an activated accountant
- **WHEN** a full admin adds the email address of an activated accountant who is not an admin, with the starting point "no permissions yet"
- **THEN** the accountant is an admin with no permission, his accountant account, his agents and his clients are as they were, and his page opens

#### Scenario: Adding a person who is already an admin
- **WHEN** a full admin adds the email address of a person who is already an admin
- **THEN** the form refuses with a message saying the person is already an admin, and his access is as it was

#### Scenario: Adding an activated accountant as a full admin
- **WHEN** a full admin adds the email address of an activated accountant with the starting point "full admin"
- **THEN** the form refuses with a message saying the accountant account must be deactivated first, and the accountant is not an admin

#### Scenario: Adding never creates an accountant account
- **WHEN** a full admin adds a person with any starting point
- **THEN** no accountant account is created for that address

#### Scenario: The page of a person has no accountant account control
- **WHEN** a full admin opens the page of an admin who has no accountant account
- **THEN** the page shows the three access level buttons, the sample with its two tabs of the permissions with no picture, and no button that activates an accountant account

#### Scenario: An admin who later gets an accountant account
- **WHEN** a full admin adds the address of a limited admin who holds one permission only on the accountants screen
- **THEN** that person works in his own workspace in full: he adds clients, changes his settings and pauses his conversations, and his admin permissions limit only what he does in the admin panel and under "view as"

#### Scenario: A limited admin tries to change access
- **WHEN** a limited admin sends the request that changes a person's permissions
- **THEN** the server refuses and nothing changes

### Requirement: Every save of a person's access is audited and alerted
Every change of a person's admin access SHALL be recorded in the audit trail with the acting admin as the actor, the person as the target, whether the person was made an admin or stopped being one, the permissions added, the permissions taken away, and whether the full admin level was given or taken. One save SHALL be one entry; as every change of the page is saved at once, each switch, each choice of the access level, each "make admin" and each "remove admin" is one entry. A change that gives the full admin level, and a change after which the person holds every row of "sees everything, changes nothing" and did not before, SHALL be recorded as critical and SHALL raise one alert to the full admins, as activating an accountant does today. Any other change, also one that gives a row, makes a person an admin with no permission, or removes a limited admin, SHALL be recorded and SHALL raise no alert: each switch is saved on its own, and the owner chose not to get an alert per switch.

#### Scenario: A person gets two permissions
- **WHEN** a full admin switches on a row that brings one more row with it
- **THEN** the audit trail holds one entry with the acting admin, the person and the two rows as added, and no alert is raised

#### Scenario: A person gets "sees everything"
- **WHEN** a full admin chooses "sees everything, changes nothing" for a person and confirms
- **THEN** the audit trail holds one critical entry with the rows added, and the full admins receive one alert

#### Scenario: A person becomes a full admin
- **WHEN** a full admin chooses "full admin" for a person and confirms
- **THEN** the audit trail holds one critical entry, and the full admins receive one alert

#### Scenario: A row is taken away
- **WHEN** a full admin takes one row away from a person
- **THEN** the audit trail holds one entry that names the row as taken away, and no alert is raised

#### Scenario: A person is made an admin
- **WHEN** a full admin presses "make admin" for a person and confirms
- **THEN** the audit trail holds one entry that says the person was made an admin, with no row added, and no alert is raised

#### Scenario: An admin is removed
- **WHEN** a full admin presses "remove admin" for a limited admin who holds two rows and confirms
- **THEN** the audit trail holds one entry that says the person stopped being an admin and names the two rows as taken away, and no alert is raised

### Requirement: A person becomes an admin by an explicit step
A person SHALL be an admin only when a full admin made him one. Being an admin SHALL be kept on its own, apart from the permissions: switching a permission on or off SHALL NOT make a person an admin and SHALL NOT end it. A person SHALL be made an admin in two places only: the "make admin" button on the page of the person, and the add form of the permissions screen.

The page of a person who is not an admin SHALL say in words that he is not an admin and SHALL show one button, "make admin". It SHALL show no access level button and no permission row. Pressing the button SHALL ask first in a warning dialog of the app, not a browser popup, that names the person and says that he will land on the admin panel when he signs in and will see nothing there until permissions are switched on for him. After the confirmation the person SHALL be an admin with no permission, and the page SHALL show the three access level buttons and every permission row, all off. The button SHALL NOT be pressable for a person whose address is on a staff list, and the page SHALL say why.

An admin with no permission SHALL get the admin panel when he signs in, with the page that says he has no screen to open, and the server SHALL refuse every admin request of his that needs a permission.

The page of an admin SHALL have a "remove admin" button. Pressing it SHALL ask first in the same kind of dialog, which names the person and lists the permissions he loses. After the confirmation the person SHALL NOT be an admin, SHALL hold no permission, and the page SHALL show the "make admin" button only. For a full admin the button SHALL take the full admin level away too, and the rules on the last full admin and on a person's own access SHALL apply. Making a person an admin and removing it SHALL NOT change his accountant account.

A permission SHALL be held only by an admin: the server SHALL refuse a save that gives a permission to a person who is not an admin. Only a full admin SHALL be able to make a person an admin or remove it, and the server SHALL refuse these changes from anyone else. A change SHALL take effect on the person's next request, without a new sign-in.

Every person who held at least one permission before this requirement existed SHALL be an admin with the same permissions after it. A person who held none SHALL NOT be an admin.

#### Scenario: Making an accountant an admin
- **WHEN** a full admin opens the page of an activated accountant who is not an admin
- **THEN** the page says he is not an admin and shows the "make admin" button, and no access level button and no permission row

#### Scenario: The confirmation
- **WHEN** the full admin presses "make admin" and confirms the dialog
- **THEN** the person is an admin with no permission, the page shows the three access level buttons and every permission row switched off, and his accountant account is as it was

#### Scenario: The dialog is closed
- **WHEN** the full admin presses "make admin" and closes the dialog without confirming
- **THEN** nothing is saved and the page still shows the "make admin" button only

#### Scenario: An admin with no permission signs in
- **WHEN** a person who is an admin with no permission signs in
- **THEN** the admin panel opens with the page that says he has no screen to open, and no screen is in his navigation

#### Scenario: Permissions are added one by one
- **WHEN** a full admin then switches on "see the accountants screen" on the page of that person
- **THEN** on his next request the person sees the accountants screen only

#### Scenario: The last permission is switched off
- **WHEN** a full admin switches off the only permission an admin holds
- **THEN** the person is still an admin, with no permission, and his page still shows the permission rows

#### Scenario: Removing an admin
- **WHEN** a full admin presses "remove admin" on the page of an admin who holds three permissions, and confirms the dialog
- **THEN** the dialog named the person and the three permissions, the person is not an admin and holds no permission, and on his next request the admin panel is refused to him

#### Scenario: A staff address
- **WHEN** a full admin opens the page of a person whose address is on an accountant's staff list
- **THEN** the "make admin" button is not pressable, and the page says that the address is on a staff list

#### Scenario: A permission for a person who is not an admin
- **WHEN** a request gives a permission to a person who is not an admin
- **THEN** the server refuses and nothing changes

#### Scenario: A person who held permissions before
- **WHEN** a person held two permissions before this requirement existed
- **THEN** he is an admin with the same two permissions, and his page shows the permission rows

#### Scenario: An accountant who held no permission before
- **WHEN** an activated accountant held no permission before this requirement existed
- **THEN** he is not an admin, he gets his workspace when he signs in, and his page shows the "make admin" button only
