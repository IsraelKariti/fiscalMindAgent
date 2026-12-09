## MODIFIED Requirements

### Requirement: Numbers owned by another environment are not offered
When a number owned on Twilio is not assigned in this environment but its friendly name records an agent instance id that does not exist in this environment's database, the number SHALL be treated as in use by another environment: the pool picker and the admin Twilio tab SHALL report it with that flag, the pool picker SHALL show it greyed out with the note "in use in another environment" and without a choose button, the Twilio tab SHALL show it without a release button, and the platform SHALL refuse to assign it to an agent instance or to release it, returning a conflict error that says the number is in use in another environment. A number whose name records an instance id that exists in this environment, or whose name follows no ownership convention, SHALL be offered as free, as today.

#### Scenario: Production number seen from local development
- **WHEN** an admin in local development opens the pool and a number is named `fiscalmind <id> declaration_of_capital` (or in the earlier order with the id cut short) where `<id>` is not an agent instance in the local database
- **THEN** the number is listed greyed out with the note "in use in another environment" and cannot be chosen

#### Scenario: Manual assignment of a number owned elsewhere
- **WHEN** an admin types that number into the manual assignment form
- **THEN** the assignment is refused with a conflict error that names the cause, and the number's webhook and name are not changed

#### Scenario: Release of a number owned elsewhere
- **WHEN** a release request for that number reaches the platform (the Twilio tab shows no release button for it)
- **THEN** the release is refused with a conflict error and the number stays on the account

#### Scenario: Stale label from this environment
- **WHEN** an owned, unassigned number is named with an instance id that exists in this environment's database
- **THEN** the number is offered as free and may be chosen or released

#### Scenario: Number without an ownership label
- **WHEN** an owned, unassigned number's friendly name is its phone number or any text outside the `fiscalmind …` convention
- **THEN** the number is offered as free, as today
