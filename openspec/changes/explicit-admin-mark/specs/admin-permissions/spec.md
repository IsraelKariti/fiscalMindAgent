## MODIFIED Requirements

### Requirement: Admin access is a set of separate permissions
Admin access of a person who is not a full admin SHALL be a set of permissions. Each permission SHALL be granted or not granted on its own, so two people can hold different combinations. A person who was made an admin and is not a full admin is a limited admin, whether he holds permissions or none. A person who was not made an admin SHALL hold no permission. A full admin SHALL hold every permission, always.

A limited admin who holds no permission SHALL be able to open the admin panel and nothing in it: no screen, no "view as", and no action.

Each permission SHALL have a fixed key, a Hebrew name and one Hebrew sentence that says what it allows. The keys SHALL NOT change once stored.

The permissions SHALL be exactly the rows of the six groups below: screens, "view as", what a person reads in a workspace under "view as", actions in a workspace under "view as", actions of the admin dashboard, and analysis data.

#### Scenario: Two people with different combinations
- **WHEN** person A holds "see the accountants screen", "view as an accountant", "see the client list" and "see the conversation", and person B holds those four and "pause and resume a conversation"
- **THEN** B can pause a conversation under "view as" and A cannot, and neither can do anything else that changes data

#### Scenario: A full admin
- **WHEN** a full admin opens any screen or does any action
- **THEN** it is allowed, with no row granted to him one by one

#### Scenario: An admin with no permission
- **WHEN** a person who was made an admin and holds no permission asks for the data of any admin screen, or tries to view as an accountant
- **THEN** the server refuses the request, and the admin panel shows him the page that says he has no screen to open
