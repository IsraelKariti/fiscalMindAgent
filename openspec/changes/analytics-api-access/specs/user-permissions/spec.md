## MODIFIED Requirements

### Requirement: A full admin changes a person's access on the person's page
Every person SHALL have a page of his own. The page SHALL show the person's name, email address and whether he signed in, one access level switch, and every admin permission as a row of its own. The page SHALL hold permissions only: it SHALL have no control that activates or deactivates an accountant account. The rows SHALL be in groups: the screens, "view as", what the person reads in a workspace under "view as", the actions in a workspace under "view as", the actions of the admin dashboard, grouped by the screen they are on, and the analysis data. Each row SHALL show the Hebrew name of the permission, one sentence that says what it allows, and a switch. Each group SHALL be a box that opens and closes: every box SHALL be closed when the page opens, its top line SHALL show the name of the group and say in words, without a number, whether all, some or none of its rows are on, and saving a switch SHALL NOT close its box.

A full admin SHALL be able to switch each row on or off on its own. Every change SHALL be saved at once, without a "save" control: the page SHALL have no save bar, and a switch SHALL show its new state as soon as it is pressed. When the server refuses a save, the page SHALL show a message that stays in view and SHALL show the stored access again.

The page SHALL have one access level switch with three choices: "no access" (every row off), "sees everything, changes nothing" (every screen row, the "view as" row, every reading row and every analysis data row), and "full admin". The switch SHALL show the choice that describes the person, and no choice when his rows were chosen one by one. Choosing one SHALL replace the whole access of the person. For a full admin the rows SHALL be shown as all on and not changeable one by one.

A person who held the whole "sees everything, changes nothing" set before the analysis data rows existed SHALL hold them too, so the switch still shows that choice for him.

On the same page a full admin SHALL be able to make the person a full admin or take that away, with the access level switch. An accountant account, the agent types an accountant has, and the staff list of an accountant SHALL NOT be changed from this page: an accountant account is activated and deactivated on the accountants screen, as before this change.

A full admin SHALL be able to add a person by email address and choose his access: no access yet (the choice the form starts with), every reading permission, or the full admin level. A person added this way who has not signed in yet SHALL get the chosen access at his first sign-in with that address. Adding a person SHALL NOT create an accountant account: the form has no control for it, and the account is activated only by its own step on the accountants screen. A limited admin who has an activated accountant account SHALL use his own workspace in full, whatever permissions he holds.

A change SHALL take effect on the person's next request, without a new sign-in.

Every choice of the access level switch SHALL ask first in a warning dialog of the app, not a browser popup, that names the person, says what he gets or loses, and lists the rows he loses when the choice is "sees everything, changes nothing". Switching off a row that other rows need SHALL ask first in the same kind of dialog, which lists every row that goes off. Switching one row on, and switching off a row that no other held row needs, SHALL be saved without a dialog.

Only a full admin SHALL be able to make these changes. The server SHALL refuse them from anyone else.

#### Scenario: The owner's example
- **WHEN** a full admin opens the page of a person and switches on "see the conversation"
- **THEN** "see the client list", "view as an accountant" and "see the accountants screen" are switched on with it, the four rows are saved at once with no further click, and on his next request the person sees the accountants list, can enter an accountant's workspace, reads the client list and the conversations there, sees no file and no document, and can change nothing

#### Scenario: One more row for one person
- **WHEN** a full admin later switches on "pause and resume a conversation" for the same person
- **THEN** that person can pause a conversation under "view as", and another person with the first rows only still cannot

#### Scenario: The access level "sees everything, changes nothing"
- **WHEN** a full admin chooses "sees everything, changes nothing" on the access level switch of a person who holds one action row, and confirms the dialog
- **THEN** the dialog named the person and the action row he loses, and the person holds every screen row, the "view as" row, every reading row and every analysis data row, and no row of an action

#### Scenario: A person who already sees everything
- **WHEN** a person held every screen row, the "view as" row and every reading row before the analysis data rows were added, and a full admin opens his page after they were added
- **THEN** the person holds the four analysis data rows, and the access level switch shows "sees everything, changes nothing"

#### Scenario: A choice of the access level is cancelled
- **WHEN** a full admin chooses "full admin" on the access level switch and closes the dialog without confirming
- **THEN** nothing is saved and the switch shows the choice it showed before

#### Scenario: The groups open and close
- **WHEN** a full admin opens the page of a person who holds one screen row
- **THEN** every group is closed, the top line of the screens group says some of its rows are on, and a click on it shows its rows with their switches

#### Scenario: Rows chosen one by one
- **WHEN** a person holds the four rows of the owner's example
- **THEN** no choice of the access level switch is pressed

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
- **THEN** the page shows the full admin switch and the permission rows, and no button that activates an accountant account

#### Scenario: An admin who later gets an accountant account
- **WHEN** a full admin adds the address of a limited admin who holds one permission only on the accountants screen
- **THEN** that person works in his own workspace in full: he adds clients, changes his settings and pauses his conversations, and his admin permissions limit only what he does in the admin panel and under "view as"

#### Scenario: A limited admin tries to change access
- **WHEN** a limited admin sends the request that changes a person's permissions
- **THEN** the server refuses and nothing changes
