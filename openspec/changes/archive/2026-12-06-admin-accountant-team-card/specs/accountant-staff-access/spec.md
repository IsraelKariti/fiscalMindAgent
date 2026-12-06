## REMOVED Requirements

### Requirement: The admin panel tells a staff member apart from a waiting user

**Reason**: Staff members no longer appear as rows in the admin accountants list, so there is no row to label. They are shown inside their accountant's page instead.

**Migration**: Covered by the added requirements below ("The admin accountants list holds accountants only", "The accountant page shows the accountant's team", "The accountants list search finds staff members"). No data changes.

## ADDED Requirements

### Requirement: The admin accountants list holds accountants only
The admin panel's accountants list SHALL NOT show a row for a person whose address is on an accountant's staff list and who is not an activated accountant, whether or not that person has signed in. The count shown at the top of the list SHALL count the listed accountants only. The list SHALL show, per accountant, the number of addresses on that accountant's staff list, counting addresses that have not signed in yet, and SHALL show a dash when the staff list is empty.

#### Scenario: Staff member who signed in
- **WHEN** an employee on accountant A's staff list has signed in once and an admin opens the accountants list
- **THEN** the list has no row for the employee, and accountant A's row is present

#### Scenario: Count badge
- **WHEN** the system holds 4 accountants and 10 signed-in staff members of one of them
- **THEN** the count at the top of the accountants list says 4 accounts

#### Scenario: Team column
- **WHEN** accountant A's staff list holds 3 addresses, one of which has never signed in
- **THEN** accountant A's row shows 3 in the team column

#### Scenario: No staff
- **WHEN** an accountant's staff list is empty
- **THEN** that accountant's row shows a dash in the team column

#### Scenario: Waiting user is still listed
- **WHEN** a person who is on no staff list and is not activated has signed in
- **THEN** the list shows that person's row with the waiting-for-activation badge, as before

### Requirement: The accountant page shows the accountant's team
The admin panel's accountant page SHALL show a team card listing every address on that accountant's staff list, oldest first. Each entry SHALL show the email address, the person's name when they have signed in, the date the address was added, and whether the person has signed in yet. An address that has never signed in SHALL be listed with its email only and marked as not signed in yet. When the staff list is empty the card SHALL say so. The card SHALL be read-only: it SHALL offer no add or remove control.

#### Scenario: Team with a signed-in member
- **WHEN** an admin opens the page of an accountant whose staff list holds an employee who has signed in
- **THEN** the team card shows that employee's name, email, date added, and a signed-in mark

#### Scenario: Member who never signed in
- **WHEN** the staff list holds an address that has never signed in
- **THEN** the team card shows that email with the date added and a not-signed-in-yet mark, and no name

#### Scenario: Empty team
- **WHEN** an admin opens the page of an accountant with no staff
- **THEN** the team card says there are no team members

#### Scenario: No management from the admin page
- **WHEN** an admin looks at the team card
- **THEN** there is no control to add or remove a team member

#### Scenario: Old link to a staff member
- **WHEN** an admin opens an admin link that addresses a staff member's own email
- **THEN** the page of that staff member's accountant opens

### Requirement: The accountants list search finds staff members
The search box of the admin accountants list SHALL also match the email address of every address on an accountant's staff list and the name of every staff member who has signed in. When the search text matches a staff member and not the accountant's own name or email, the list SHALL show the accountant's row with a note naming the matched staff member, and opening that row SHALL open the accountant's page.

#### Scenario: Search by a staff member's email
- **WHEN** an admin types part of the email of an employee on accountant A's staff list
- **THEN** accountant A's row is shown with a note naming that employee, and no row for the employee is shown

#### Scenario: Search by a staff member's name
- **WHEN** an admin types part of the name of a signed-in employee of accountant A
- **THEN** accountant A's row is shown with a note naming that employee

#### Scenario: Opening the match
- **WHEN** the admin opens the row found through a staff member
- **THEN** accountant A's page opens, with the employee in its team card

#### Scenario: Search matching the accountant directly
- **WHEN** the search text matches accountant A's own name or email
- **THEN** accountant A's row is shown without a staff note
