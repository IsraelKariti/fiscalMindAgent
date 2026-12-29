## MODIFIED Requirements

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
