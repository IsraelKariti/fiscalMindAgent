## RENAMED Requirements

- FROM: `### Requirement: A dashboard permission allows one action on the dashboards`
- TO: `### Requirement: The dashboard permission lets a person create dashboards and change his own`

## MODIFIED Requirements

### Requirement: The dashboard permission lets a person create dashboards and change his own
The actions that change the stored dashboards SHALL have one permission.

| Key | What the person does | Screen it needs |
| --- | --- | --- |
| `dashboards.create` | Pushes a new dashboard. Replaces the file of a dashboard he created, and deletes a dashboard he created. Reads the stored file of every dashboard | dashboards |

`dashboards.create` SHALL be granted only together with `screen.dashboards`, by the same rule as every action permission of the admin dashboard: switching it on SHALL switch on `screen.dashboards`, and switching `screen.dashboards` off SHALL switch it off.

No permission SHALL let a limited admin replace or delete a dashboard that another person created. Only a full admin SHALL be able to do that. The permission list SHALL hold no `dashboards.edit` and no `dashboards.delete`; a row of one of them that was stored before SHALL give its person nothing.

A push ticket of the dashboards API SHALL be given only to a person who holds `dashboards.create`, or to a full admin.

The person's page SHALL show the row in a group of its own, named for the dashboards. The sample of the app SHALL show the place of each of the two dashboard permissions, `screen.dashboards` and `dashboards.create`, so a full admin gives each one by a press on its place. In the sample, the control that copies the request for a new dashboard, and the change control and the delete control of a fictional dashboard, SHALL each name `dashboards.create`.

#### Scenario: Switching an action on
- **WHEN** a full admin switches on `dashboards.create` for a person who has no row
- **THEN** `screen.dashboards` is switched on with it, and no other row is switched on

#### Scenario: Switching the screen off
- **WHEN** a full admin switches off `screen.dashboards` for a person who holds `dashboards.create`
- **THEN** `dashboards.create` is switched off with it

#### Scenario: A person who may only create
- **WHEN** a person who holds `screen.dashboards` and `dashboards.create` sends a delete request for a dashboard he created himself
- **THEN** the dashboard is removed

#### Scenario: A person and the dashboard of another person
- **WHEN** the same person sends a delete request, or a new file, for a dashboard that another person created
- **THEN** the server refuses it, and the dashboard stays as it was

#### Scenario: A row that was stored before
- **WHEN** a person held `dashboards.edit` and `dashboards.delete` before this change, and holds no `dashboards.create`
- **THEN** his page shows no such row, he is given no push ticket, and a delete request he sends is refused

#### Scenario: The place of a permission in the sample
- **WHEN** a full admin opens the page of a person and presses the delete control of the fictional dashboard in the sample of the app
- **THEN** the bar above the sample names `dashboards.create`, and its switch gives or takes that permission
