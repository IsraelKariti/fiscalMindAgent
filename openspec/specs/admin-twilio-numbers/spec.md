# admin-twilio-numbers Specification

## Purpose

The admin Twilio tab: one place that lists every phone number the platform's Twilio account owns, states who uses each number, and lets the admin release a number nobody uses.

## Requirements

### Requirement: A dedicated Twilio tab lists the phone numbers
The admin dashboard SHALL have a top-level tab named "Twilio", reachable at `#/twilio`, visible to admins only. The tab SHALL list every phone number the Twilio account owns, and every number assigned to an agent instance in this environment even when the Twilio account does not own it. The settings tab SHALL no longer show a phone-numbers section.

#### Scenario: Open the tab
- **WHEN** an admin clicks the "Twilio" tab
- **THEN** the address becomes `#/twilio` and the page lists the account's phone numbers

#### Scenario: Deep link
- **WHEN** an admin opens `#/twilio` directly or refreshes the page there
- **THEN** the Twilio tab is shown and highlighted

#### Scenario: Settings tab
- **WHEN** an admin opens the settings tab
- **THEN** no list of phone numbers appears there

#### Scenario: Non-admin
- **WHEN** a signed-in user who is not an admin requests the number list
- **THEN** the request is refused

#### Scenario: Twilio is not configured
- **WHEN** an admin opens the tab in a deployment without Twilio credentials
- **THEN** the page shows an error that says Twilio is not configured, and no cards

#### Scenario: The account owns no numbers
- **WHEN** the Twilio account owns no number and no agent has a number
- **THEN** the page shows a short "no numbers" note instead of cards

### Requirement: Each number is one card, stacked vertically
Each number SHALL be shown as its own card. The cards SHALL be stacked vertically, one card per row at every screen width. A card SHALL show the phone number as its title and, as smaller inner data, the date the number was bought when Twilio reports it. Cards SHALL be ordered by usage state — in use in this environment first, then available, then in use in another environment — and by purchase date inside each state.

#### Scenario: Three numbers
- **WHEN** the account owns three numbers
- **THEN** the page shows three cards, one under the other, each with its phone number as the title

#### Scenario: Order
- **WHEN** the account owns one number of each usage state
- **THEN** the card in use here is first, the available card second, and the card in use in another environment third

### Requirement: Each card states the number's usage
Each card SHALL state exactly one usage state:

- **In use in this environment** — the number is assigned to an agent instance of this environment. The card SHALL name the accountant (Hebrew name, else account name, else email) and the agent (the agent type's display name), and SHALL link to that agent's admin page.
- **In use in another environment** — the number is not assigned here and its Twilio name records an agent instance id that does not exist in this environment's database.
- **Not in use, available** — every other owned number: named as pool, named with an agent instance of this environment that no longer holds it, or named outside the ownership convention.

A number assigned here that the Twilio account does not own SHALL be shown as in use in this environment with a note that it is not on the Twilio account.

#### Scenario: Number used by an agent here
- **WHEN** a number is assigned to the `declaration_of_capital` agent of the accountant "אריה רותם ושות'"
- **THEN** its card says it is in use in this environment, names "אריה רותם ושות'" and the agent's display name, and clicking it opens that agent's page

#### Scenario: Accountant without a Hebrew name
- **WHEN** the accountant has no Hebrew name and no account name
- **THEN** the card names the accountant by email

#### Scenario: Number used by another environment
- **WHEN** an owned number is not assigned here and is named `fiscalmind <id> declaration_of_capital` where `<id>` is not an agent instance in this database
- **THEN** its card says it is in use in another environment, and names no accountant

#### Scenario: Pool number
- **WHEN** an owned number is not assigned here and is named `fiscalmind pool`
- **THEN** its card says it is not in use and available

#### Scenario: Stale label from this environment
- **WHEN** an owned, unassigned number is named with an agent instance id that exists in this database
- **THEN** its card says it is not in use and available

#### Scenario: Hand-assigned external number
- **WHEN** an agent here has a number that the Twilio account does not own
- **THEN** the number has a card that says it is in use in this environment, names the accountant and agent, and notes that the number is not on the Twilio account

### Requirement: Only an available number can be released from the tab
A card in the available state SHALL carry a release button. Pressing it SHALL open an in-app confirmation; on confirm the number is released on Twilio and its card disappears. Cards in the two other states SHALL carry no release button. A failed release SHALL show an error on the page and keep the card.

#### Scenario: Release an available number
- **WHEN** an admin presses release on an available card and confirms
- **THEN** the number is released on Twilio and the card is removed from the list

#### Scenario: Cancel
- **WHEN** an admin presses release and closes the confirmation
- **THEN** nothing is released and the card stays

#### Scenario: Card in use
- **WHEN** a card says the number is in use, here or in another environment
- **THEN** the card has no release button

#### Scenario: Release fails
- **WHEN** Twilio rejects the release
- **THEN** the page shows an error and the card stays
