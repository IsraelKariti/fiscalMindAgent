## MODIFIED Requirements

### Requirement: A screen permission opens one admin screen
Each admin screen SHALL have one permission. A person who holds it SHALL see the screen in the navigation and SHALL be able to read everything on it. A person who does not hold it SHALL NOT see it in the navigation, and the server SHALL refuse the data of that screen.

| Key | The screen |
| --- | --- |
| `screen.overview` | Dashboard (platform numbers) |
| `screen.dashboards` | Dashboards: the cards of the dashboards the admins pushed, and the screen of each one |
| `screen.accountants` | Accountants: the list, one accountant's page, one agent's page |
| `screen.agent_types` | Agent types: prompt, variables, tools, documents, stages, code checks, judge, functions, models, forms |
| `screen.usage` | Costs and usage |
| `screen.site_access` | Access to the external sites, and the step evidence of a download |
| `screen.twilio` | Twilio phone numbers |
| `screen.versions` | Cost per version |
| `screen.fallbacks` | Calls handed to the backup model |
| `screen.audit` | Audit trail and alerts |
| `screen.review` | Message review queue |
| `screen.llm_calls` | LLM calls: every request and answer, with the files |
| `screen.model_testing` | Model testing: saved reruns, grades and checks |
| `screen.llm_stages` | LLM stages |
| `screen.permissions` | Permissions: every person and his rows, read only |
| `screen.settings` | Platform settings, read only |

A person who opens the address of a screen he has no permission for SHALL get the first screen he does have, and a person with no screen permission at all SHALL see a page that says he has no screen to open.

#### Scenario: One screen only
- **WHEN** a person holds only `screen.accountants`
- **THEN** his navigation shows the accountants screen only, and a request for the data of the costs screen is refused

#### Scenario: A link to a screen he does not have
- **WHEN** the same person opens the address of the settings screen
- **THEN** the accountants screen opens

#### Scenario: The dashboards screen only
- **WHEN** a person holds only `screen.dashboards`
- **THEN** his navigation shows the dashboards tab only, he can open every dashboard, and a request for the data of any other screen is refused

## ADDED Requirements

### Requirement: A dashboard permission allows one action on the dashboards
Each action that changes the stored dashboards SHALL have one permission.

| Key | The action | Screen it needs |
| --- | --- | --- |
| `dashboards.create` | Push a new dashboard | dashboards |
| `dashboards.edit` | Replace the file of any dashboard, whoever created it, and read its stored file | dashboards |
| `dashboards.delete` | Delete any dashboard, whoever created it | dashboards |

Each of the three SHALL be granted only together with `screen.dashboards`, by the same rule as every action permission of the admin dashboard: switching one on SHALL switch on `screen.dashboards`, and switching `screen.dashboards` off SHALL switch off the three.

A person who holds one of them SHALL NOT be able to do the action of another: creating SHALL NOT allow replacing, and replacing SHALL NOT allow deleting.

A push ticket of the dashboards API SHALL be given only to a person who holds `dashboards.create` or `dashboards.edit`, or to a full admin.

The person's page SHALL show the three rows in a group of their own, named for the dashboards, and the sample of the app SHALL show the place of each of the four dashboard permissions, so a full admin gives each one by a press on its place.

#### Scenario: Switching an action on
- **WHEN** a full admin switches on `dashboards.create` for a person who has no row
- **THEN** `screen.dashboards` is switched on with it, and `dashboards.edit` and `dashboards.delete` stay off

#### Scenario: Switching the screen off
- **WHEN** a full admin switches off `screen.dashboards` for a person who holds `dashboards.edit` and `dashboards.delete`
- **THEN** those two rows are switched off with it

#### Scenario: A person who may only create
- **WHEN** a person who holds `screen.dashboards` and `dashboards.create` sends a delete request for a dashboard he created himself
- **THEN** the server refuses it, and the dashboard stays

#### Scenario: The place of a permission in the sample
- **WHEN** a full admin opens the page of a person and presses the delete control of the fictional dashboard in the sample of the app
- **THEN** the bar above the sample names `dashboards.delete`, and its switch gives or takes that permission
