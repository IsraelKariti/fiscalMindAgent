## MODIFIED Requirements

### Requirement: Admin access is a set of separate permissions
Admin access of a person who is not a full admin SHALL be a set of permissions. Each permission SHALL be granted or not granted on its own, so two people can hold different combinations. A person who is not a full admin and holds at least one permission is a limited admin. A full admin SHALL hold every permission, always.

Each permission SHALL have a fixed key, a Hebrew name and one Hebrew sentence that says what it allows. The keys SHALL NOT change once stored.

The permissions SHALL be exactly the rows of the six groups below: screens, "view as", what a person reads in a workspace under "view as", actions in a workspace under "view as", actions of the admin dashboard, and analysis data.

#### Scenario: Two people with different combinations
- **WHEN** person A holds "see the accountants screen", "view as an accountant", "see the client list" and "see the conversation", and person B holds those four and "pause and resume a conversation"
- **THEN** B can pause a conversation under "view as" and A cannot, and neither can do anything else that changes data

#### Scenario: A full admin
- **WHEN** a full admin opens any screen or does any action
- **THEN** it is allowed, with no row granted to him one by one

## ADDED Requirements

### Requirement: An analysis data permission opens one subject of data for analysis
Each subject of the data pages for analysis SHALL have one permission. A person who holds it SHALL be able to read the data pages of that subject, in bulk, with no personal data in them. A person who does not hold it SHALL be refused those data pages.

| Key | What the person reads |
| --- | --- |
| `data.usage` | A row for every call to a model: stage, model, tokens, cost and duration. Not the request and not the answer |
| `data.clients` | A row for every agent, every client and every message: state and dates. Not a name, a phone or the text of a message |
| `data.documents` | A row for every document, every document event and every file: type, state and dates. Not the name of a file or its content |
| `data.downloads` | A row for every download from an external website: the site, the result and the dates |

An analysis data permission SHALL need no other permission: it SHALL be granted on its own, without a screen permission, without "view as" and without a reading permission of a workspace. It SHALL NOT open any screen of the admin panel and SHALL NOT open any item that shows personal data.

A person who holds analysis data permissions and no screen permission SHALL see, when he opens the admin panel, the page that says he has no screen to open.

The person's page SHALL show the four rows in a group of their own, named for analysis data.

#### Scenario: Numbers without personal data
- **WHEN** a person holds `data.usage` and no other row
- **THEN** he can read the row of every LLM call, and the requests of the LLM calls screen, of an accountant's page and of "view as" are refused

#### Scenario: Switching a data row on
- **WHEN** a full admin switches on `data.documents` for a person who has no row
- **THEN** that row is saved, and no other row is switched on with it

#### Scenario: Only data rows, in the admin panel
- **WHEN** a person who holds `data.usage` and `data.downloads` and no screen row opens the admin panel
- **THEN** he sees the page that says he has no screen to open
