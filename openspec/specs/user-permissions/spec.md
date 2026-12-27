# user-permissions Specification

## Purpose
Defines the kinds of access a person can hold on the platform and which of them go together, and gives a full admin one screen that shows the access of every person and lets him change it.

## Requirements

### Requirement: The kinds of access a person can hold
A person on the platform SHALL hold any of these kinds of access, and no other kind:

- Admin access, at one of three levels: none, read-only admin, full admin.
- An accountant account: activated or not activated.
- Staff of one accountant: the person's address is on that accountant's staff list.

These combinations SHALL be allowed: a read-only admin with an activated accountant account; an accountant account alone; an admin level alone; staff alone. These SHALL NOT be allowed, and a change that would create one SHALL be refused with a message naming the reason: a full admin with an activated accountant account; a staff member with any admin level above none; a staff member with an activated accountant account.

A person SHALL NOT be a read-only admin and a full admin at the same time: the level is one value.

#### Scenario: Read-only admin and accountant together
- **WHEN** a full admin gives the read-only admin level to an activated accountant
- **THEN** the change is accepted, and the person is both

#### Scenario: Full admin for an activated accountant
- **WHEN** a full admin gives the full admin level to an activated accountant
- **THEN** the change is refused with a message saying the accountant account must be deactivated first

#### Scenario: An accountant account for a full admin
- **WHEN** a full admin activates an accountant account for a person who is a full admin
- **THEN** the change is refused with a message saying a full admin cannot be an accountant

#### Scenario: Admin access for a staff member
- **WHEN** a full admin gives an admin level to a person whose address is on an accountant's staff list
- **THEN** the change is refused with a message saying the address is on a staff list

### Requirement: The permissions screen shows the access of every person
The admin panel SHALL have a screen named "הרשאות", in Hebrew and right to left, that shows one card per person, over the full width, and no table. The screen SHALL list every person the platform knows: every full admin, every read-only admin, every accountant whether activated or not, every staff member, and every person who was added and has not signed in yet. Staff addresses that have never signed in SHALL be listed too.

Each card SHALL show the person's name when known, the email address, whether the person has signed in yet, and one line per kind of access the person holds. Each line SHALL say in plain words what that access allows:

- full admin: sees and changes everything;
- read-only admin: sees everything, in the admin panel and in every accountant's workspace, and changes nothing;
- accountant: has a workspace of his own with its agents and clients, and the line names the agent types enabled for him;
- staff: views the workspace of the named accountant and may pause, resume and send.

A person with no access at all SHALL be shown with a line that says so.

The screen SHALL have a search box that matches the name and the email address, and a filter by kind of access. The card of an accountant SHALL link to that accountant's page, and the card of a staff member SHALL link to the page of his accountant.

A read-only admin SHALL be able to open the screen and SHALL see no control that changes anything on it.

#### Scenario: A person with two kinds of access
- **WHEN** a person is a read-only admin and an activated accountant with one agent type enabled
- **THEN** his card shows two lines: the read-only admin line, and the accountant line naming the agent type

#### Scenario: A staff member
- **WHEN** a person's address is on an accountant's staff list
- **THEN** his card shows the staff line with the name of the accountant, and no control changes it on this screen

#### Scenario: Filtering
- **WHEN** the admin chooses the filter "read-only admin"
- **THEN** only the cards of read-only admins are shown

#### Scenario: A read-only admin opens the screen
- **WHEN** a read-only admin opens the permissions screen
- **THEN** he sees every card and no control that changes a person's access

### Requirement: A full admin changes a person's access from the screen
On the card of a person, a full admin SHALL be able to set the admin level (none, read-only admin, full admin) and to activate or deactivate the accountant account. Activating from this screen SHALL do exactly what activating from the accountants screen does, and deactivating SHALL keep the person's data, as today. Which agent types an accountant has, and the staff list of an accountant, SHALL NOT be changed from this screen: the card links to the screen where they are changed.

A full admin SHALL be able to add a person by email address and choose his access. A person added this way who has not signed in yet SHALL get the chosen access at his first sign-in with that address.

A change SHALL take effect on the person's next request, without a new sign-in.

Every change that lowers a person's access, and every change that gives the full admin level, SHALL ask for a confirmation in a dialog of the app, not a browser popup, that names the person and the change.

Only a full admin SHALL be able to make these changes. The server SHALL refuse them from anyone else.

#### Scenario: Giving the read-only admin level
- **WHEN** a full admin sets the admin level of a person to read-only admin
- **THEN** on the person's next request he can open the admin panel in view-only mode

#### Scenario: Lowering a read-only admin to none
- **WHEN** a full admin sets the admin level of a read-only admin to none, and that person has the admin panel open
- **THEN** the person's next request of the admin panel is refused, and he keeps his accountant account when he has one

#### Scenario: Adding a person who never signed in
- **WHEN** a full admin adds an email address with the read-only admin level, and later that person signs in with Google for the first time
- **THEN** the person is a read-only admin from his first sign-in

#### Scenario: A read-only admin tries to change access
- **WHEN** a read-only admin sends the request that changes a person's admin level
- **THEN** the server refuses with the "view only" response and nothing changes

### Requirement: Changes that would lock the platform are refused
The server SHALL refuse, with a message naming the reason: a change by a full admin of his own admin level; a change that lowers the last full admin; and a change that creates a combination that is not allowed.

#### Scenario: Changing his own level
- **WHEN** a full admin tries to lower his own admin level
- **THEN** the change is refused with a message saying a person cannot change his own admin access

#### Scenario: The last full admin
- **WHEN** only one full admin exists and another request tries to lower him
- **THEN** the change is refused with a message saying he is the last full admin

### Requirement: Changes of access are audited and alerted
Every change of a person's admin level SHALL be recorded in the audit trail with the acting admin as the actor, the person as the target, and the level before and after. A change that gives or raises an admin level SHALL be recorded as critical and SHALL raise an alert to the full admins, as activating an accountant does today.

#### Scenario: A person becomes a read-only admin
- **WHEN** a full admin gives a person the read-only admin level
- **THEN** the audit trail holds a critical entry with the acting admin, the person, and the levels "none" and "read-only admin", and the full admins receive an alert

#### Scenario: A person is lowered
- **WHEN** a full admin lowers a read-only admin to none
- **THEN** the audit trail holds an entry with the levels before and after
