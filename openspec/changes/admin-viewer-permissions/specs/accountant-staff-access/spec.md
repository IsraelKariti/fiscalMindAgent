## MODIFIED Requirements

### Requirement: Addresses that cannot be staff
The system SHALL refuse to add an address that is already in use in a way that conflicts with the staff role, with a message naming the reason: the accountant's own address; an address already on another accountant's staff list; an address that is an activated accountant; an address that is a full admin or a read-only admin. An address already on this accountant's list SHALL be refused as a duplicate. A malformed address SHALL be refused.

#### Scenario: Own address
- **WHEN** an accountant tries to add their own sign-in email
- **THEN** the add is refused with a message saying this is the account's own address

#### Scenario: Staff of another accountant
- **WHEN** accountant B tries to add an address that is already on accountant A's staff list
- **THEN** the add is refused with a message saying the address already belongs to another account's staff, and accountant A's list is unchanged

#### Scenario: Activated accountant
- **WHEN** an accountant tries to add the sign-in email of another activated accountant
- **THEN** the add is refused with a message saying that address is an accountant account

#### Scenario: Read-only admin
- **WHEN** an accountant tries to add the sign-in email of a person who is a read-only admin
- **THEN** the add is refused with the same message as for the address of a full admin

#### Scenario: Duplicate
- **WHEN** an accountant adds an address that is already on their own list, in different letter case
- **THEN** the add is refused as a duplicate and the list keeps one entry
