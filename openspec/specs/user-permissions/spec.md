# user-permissions Specification

## Purpose
Defines the kinds of access a person can hold on the platform and which of them go together, and gives a full admin one screen that lists every person and a page per person where he changes that person's access.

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

- Admin access: none, limited admin, or full admin. A limited admin holds a set of the admin permissions, at least one. A full admin holds all of them.
- An accountant account: activated or not activated.
- Staff of one accountant: the person's address is on that accountant's staff list.

These combinations SHALL be allowed: a limited admin with an activated accountant account; an accountant account alone; admin access alone; staff alone. These SHALL NOT be allowed, and a change that would create one SHALL be refused with a message naming the reason: a full admin with an activated accountant account; a staff member with any admin permission; a staff member with an activated accountant account.

A person SHALL NOT be a limited admin and a full admin at the same time: making a person a full admin SHALL replace his set of permissions.

#### Scenario: Limited admin and accountant together
- **WHEN** a full admin gives admin permissions to an activated accountant
- **THEN** the change is accepted, and the person is both

#### Scenario: Full admin for an activated accountant
- **WHEN** a full admin makes an activated accountant a full admin
- **THEN** the change is refused with a message saying the accountant account must be deactivated first

#### Scenario: An accountant account for a full admin
- **WHEN** a full admin activates an accountant account for a person who is a full admin
- **THEN** the change is refused with a message saying a full admin cannot be an accountant

#### Scenario: Admin access for a staff member
- **WHEN** a full admin gives an admin permission to a person whose address is on an accountant's staff list
- **THEN** the change is refused with a message saying the address is on a staff list

### Requirement: The permissions screen lists every person and opens his page
The admin panel SHALL have a screen named "הרשאות", in Hebrew and right to left, that shows one card per person, over the full width, and no table. The screen SHALL list every person the platform knows: every full admin, every limited admin, every accountant whether activated or not, every staff member, and every person who was added and has not signed in yet. Staff addresses that have never signed in SHALL be listed too.

Each card SHALL show the person's name when known, the email address, whether the person has signed in yet, and one line per kind of access the person holds. Each line SHALL say in plain words what that access allows:

- full admin: sees and changes everything;
- limited admin: the line names the screens he sees, and says whether he may view as accountants and whether he may change anything;
- accountant: has a workspace of his own with its agents and clients, and the line names the agent types enabled for him;
- staff: views the workspace of the named accountant and may pause, resume and send.

A person with no access at all SHALL be shown with a line that says so.

The card of a person SHALL open the page of that person. A staff address that never signed in has no page: its card SHALL link to the page of its accountant only.

The screen SHALL have a search box that matches the name and the email address, and a filter by kind of access. The card of an accountant SHALL link to that accountant's page, and the card of a staff member SHALL link to the page of his accountant.

A person who holds the permission to see this screen and is not a full admin SHALL see every card and every person's page, and SHALL see no control that changes anything on them.

#### Scenario: A person with two kinds of access
- **WHEN** a person is a limited admin and an activated accountant with one agent type enabled
- **THEN** his card shows two lines: the limited admin line, and the accountant line naming the agent type

#### Scenario: A staff member
- **WHEN** a person's address is on an accountant's staff list
- **THEN** his card shows the staff line with the name of the accountant, and no control changes it on this screen

#### Scenario: Filtering
- **WHEN** the admin chooses the filter "limited admin"
- **THEN** only the cards of limited admins are shown

#### Scenario: Opening a person
- **WHEN** a full admin clicks the card of a person
- **THEN** the page of that person opens, at an address of its own that can be reloaded and shared

#### Scenario: A limited admin opens the screen
- **WHEN** a limited admin who holds the permission to see the permissions screen opens it and then opens a person's page
- **THEN** he sees every card, and on the page every row with its state, and no control that changes a person's access

### Requirement: A full admin changes a person's access on the person's page
Every person SHALL have a page of his own. The page SHALL show the person's name, email address and whether he signed in, three access level buttons, and every admin permission as a row of its own. The page SHALL hold permissions only: it SHALL have no control that activates or deactivates an accountant account. The rows SHALL be in groups: the screens, "view as", what the person reads in a workspace under "view as", the actions in a workspace under "view as", the actions of the admin dashboard, grouped by the screen they are on, and the analysis data. Each row SHALL show the Hebrew name of the permission, one sentence that says what it allows, and a switch. Each group SHALL be a box that opens and closes: every box SHALL be closed when the page opens, its top line SHALL show the name of the group and say in words, without a number, whether all, some or none of its rows are on, and saving a switch SHALL NOT close its box.

A full admin SHALL be able to switch each row on or off on its own. Every change SHALL be saved at once, without a "save" control: the page SHALL have no save bar, and a switch SHALL show its new state as soon as it is pressed. When the server refuses a save, the page SHALL show a message that stays in view and SHALL show the stored access again.

The page SHALL have three access level buttons: "no access" (every row off), "sees everything, changes nothing" (every screen row, the "view as" row, every reading row and every analysis data row), and "full admin". Each button SHALL be an action that sets every row of the page at once: pressing one SHALL replace the whole access of the person. A button SHALL NOT be a state: no button SHALL be shown as pressed or chosen, whatever the person holds. A button that would change nothing, because the person already holds exactly that access, SHALL NOT be pressable. The "full admin" button SHALL NOT be pressable for a person with an activated accountant account, and the page SHALL say why. For a full admin the rows SHALL be shown as all on and not changeable one by one, and the page SHALL say in words that the person is a full admin.

A person who held the whole "sees everything, changes nothing" set before the analysis data rows existed SHALL hold them too, so the "sees everything, changes nothing" button changes nothing for him.

On the same page a full admin SHALL be able to make the person a full admin, with the "full admin" button, or take that away, with one of the other two buttons. An accountant account, the agent types an accountant has, and the staff list of an accountant SHALL NOT be changed from this page: an accountant account is activated and deactivated on the accountants screen, as before this change.

A full admin SHALL be able to add a person by email address and choose his access: no access yet (the choice the form starts with), every reading permission, or the full admin level. A person added this way who has not signed in yet SHALL get the chosen access at his first sign-in with that address. Adding a person SHALL NOT create an accountant account: the form has no control for it, and the account is activated only by its own step on the accountants screen. A limited admin who has an activated accountant account SHALL use his own workspace in full, whatever permissions he holds.

A change SHALL take effect on the person's next request, without a new sign-in.

Every press of an access level button SHALL ask first in a warning dialog of the app, not a browser popup, that names the person, says what he gets or loses, and lists the rows he loses when the button is "sees everything, changes nothing". Switching off a row that other rows need SHALL ask first in the same kind of dialog, which lists every row that goes off. Switching one row on, and switching off a row that no other held row needs, SHALL be saved without a dialog.

Only a full admin SHALL be able to make these changes. The server SHALL refuse them from anyone else.

#### Scenario: The owner's example
- **WHEN** a full admin opens the page of a person and switches on "see the conversation"
- **THEN** "see the client list", "view as an accountant" and "see the accountants screen" are switched on with it, the four rows are saved at once with no further click, and on his next request the person sees the accountants list, can enter an accountant's workspace, reads the client list and the conversations there, sees no file and no document, and can change nothing

#### Scenario: One more row for one person
- **WHEN** a full admin later switches on "pause and resume a conversation" for the same person
- **THEN** that person can pause a conversation under "view as", and another person with the first rows only still cannot

#### Scenario: The access level "sees everything, changes nothing"
- **WHEN** a full admin presses "sees everything, changes nothing" on the page of a person who holds one action row, and confirms the dialog
- **THEN** the dialog named the person and the action row he loses, the person holds every screen row, the "view as" row, every reading row and every analysis data row, and no row of an action, and the rows of the page show that set

#### Scenario: A person who already sees everything
- **WHEN** a person held every screen row, the "view as" row and every reading row before the analysis data rows were added, and a full admin opens his page after they were added
- **THEN** the person holds the four analysis data rows, and the "sees everything, changes nothing" button is not pressable

#### Scenario: The button "no access"
- **WHEN** a full admin presses "no access" on the page of a person who holds several rows, and confirms the dialog
- **THEN** every row of the page is off and the person holds no admin permission

#### Scenario: A choice of the access level is cancelled
- **WHEN** a full admin presses "full admin" and closes the dialog without confirming
- **THEN** nothing is saved and every row shows the state it showed before

#### Scenario: No button is shown as chosen
- **WHEN** a full admin opens the page of a person who holds exactly the rows of "sees everything, changes nothing"
- **THEN** none of the three buttons is drawn as pressed or chosen, and the "sees everything, changes nothing" button is not pressable

#### Scenario: The groups open and close
- **WHEN** a full admin opens the page of a person who holds one screen row
- **THEN** every group is closed, the top line of the screens group says some of its rows are on, and a click on it shows its rows with their switches

#### Scenario: Rows chosen one by one
- **WHEN** a person holds the four rows of the owner's example
- **THEN** the three buttons look the same as for any other person, and each of them is pressable

#### Scenario: The page of a full admin
- **WHEN** a full admin opens the page of another full admin
- **THEN** every row is shown as on and cannot be switched, the page says in words that the person is a full admin, the "full admin" button is not pressable, and the other two buttons are

#### Scenario: The full admin button for an activated accountant
- **WHEN** a full admin opens the page of a person who has an activated accountant account
- **THEN** the "full admin" button is not pressable, the page says that the accountant account must be deactivated first, and the other two buttons and the rows work as for any other person

#### Scenario: Taking a row away
- **WHEN** a full admin switches off a row a person holds, which no other row of his needs
- **THEN** it is saved at once with no dialog, and the person's next request of that action is refused

#### Scenario: Taking away a row that other rows need
- **WHEN** a full admin switches off "see the accountants screen" for a person who also holds "view as an accountant" and "see the client list"
- **THEN** a dialog names the person and the three rows, nothing changes until the confirmation, and after it the three rows are off

#### Scenario: A save is refused
- **WHEN** the server refuses the save of a switch
- **THEN** the page shows a message that stays in view, and the switch shows the stored state again

#### Scenario: Adding a person who never signed in
- **WHEN** a full admin adds an email address with two permissions, and later that person signs in with Google for the first time
- **THEN** the person holds those two permissions from his first sign-in

#### Scenario: Adding a person with no access yet
- **WHEN** a full admin adds an email address with the starting point "no access yet", which is the one the form starts with
- **THEN** the person is listed with no permission and no accountant account, and his page opens with every row switched off

#### Scenario: Adding never creates an accountant account
- **WHEN** a full admin adds a person with any starting point
- **THEN** no accountant account is created for that address

#### Scenario: The page of a person has no accountant account control
- **WHEN** a full admin opens the page of a person who has no accountant account
- **THEN** the page shows the three access level buttons and the permission rows, and no button that activates an accountant account

#### Scenario: An admin who later gets an accountant account
- **WHEN** a full admin adds the address of a limited admin who holds one permission only on the accountants screen
- **THEN** that person works in his own workspace in full: he adds clients, changes his settings and pauses his conversations, and his admin permissions limit only what he does in the admin panel and under "view as"

#### Scenario: A limited admin tries to change access
- **WHEN** a limited admin sends the request that changes a person's permissions
- **THEN** the server refuses and nothing changes

### Requirement: Every save of a person's access is audited and alerted
Every change of a person's admin access SHALL be recorded in the audit trail with the acting admin as the actor, the person as the target, the permissions added, the permissions taken away, and whether the full admin level was given or taken. One save SHALL be one entry; as every change of the page is saved at once, each switch and each choice of the access level is one entry. A change that gives the full admin level, and a change after which the person holds every row of "sees everything, changes nothing" and did not before, SHALL be recorded as critical and SHALL raise one alert to the full admins, as activating an accountant does today. Any other change, also one that gives a row, SHALL be recorded and SHALL raise no alert: each switch is saved on its own, and the owner chose not to get an alert per switch.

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
