# agent-type-groups Specification

## Purpose

The groups of agent types: the work an agent does for an office, as the accountant names it. Defines which agent type belongs to which group, the one name an accountant sees for every type of a group, the flavour name that only an admin sees, and the rule that an accountant has at most one turned-on flavour of a group.

## Requirements

### Requirement: Every agent type belongs to one group
Every registered agent type SHALL belong to exactly one group. The group "capital declaration" SHALL hold `declaration_of_capital` and `capital_declaration_formless`. The group "annual report" SHALL hold `annual_report_assistant`. A type of a group that holds more than one type is a flavour of that group, and SHALL have a short Hebrew flavour name: "עם שאלון" for `declaration_of_capital` and "ללא שאלון" for `capital_declaration_formless`. A type that is alone in its group SHALL have no flavour name. The group of a type is fixed in code: no screen changes it, and a flavour is never a text a person types.

Each flavour SHALL stay a full agent type: its own id, instructions, tools, settings, templates and admin screens are not merged with those of another flavour.

#### Scenario: The two capital declaration types
- **WHEN** the groups are read
- **THEN** `declaration_of_capital` and `capital_declaration_formless` are in the same group, with the flavour names "עם שאלון" and "ללא שאלון"

#### Scenario: A type alone in its group
- **WHEN** the group of `annual_report_assistant` is read
- **THEN** it is the group "annual report", and the type has no flavour name

#### Scenario: A future flavour
- **WHEN** a new agent type is added to the group "capital declaration"
- **THEN** it has its own flavour name, and no name or screen of an accountant changes

### Requirement: The accountant sees the group, never the flavour
An agent that is turned on for an accountant for the first time SHALL get the Hebrew name of its group as its name: "הצהרת הון" for every flavour of the capital declaration group and "דוח שנתי" for the annual report. Every place where an accountant or a member of his staff sees an agent SHALL show that name: the home screen, the agent picker of the workspace and the emails the platform sends to the office. The description of an agent on the accountant's home screen SHALL be the description of its group, the same text for every flavour.

No screen, label, email or message an accountant or his staff see SHALL show a flavour name, the words "ללא שאלון" or "עם שאלון" as the name of an agent, or another text whose only purpose is to tell the flavours apart. A screen of a flavour MAY differ in what it offers (the formless flavour has no questionnaire tab); it SHALL NOT explain the difference.

#### Scenario: A new accountant with the formless flavour
- **WHEN** an admin turns on `capital_declaration_formless` for an accountant, and the accountant opens the platform
- **THEN** the home screen and the agent picker show the agent as "הצהרת הון", with the description of the capital declaration group, and nothing on the screen mentions a questionnaire

#### Scenario: Two accountants, two flavours
- **WHEN** one accountant has `declaration_of_capital` and another has `capital_declaration_formless`
- **THEN** both see an agent named "הצהרת הון" with the same description

#### Scenario: An email to the office
- **WHEN** the platform emails an accountant about a client of his formless agent
- **THEN** the email names the agent "הצהרת הון"

#### Scenario: Agents that carry the old default name
- **WHEN** the change is deployed and an agent of `capital_declaration_formless` still carries the name "הצהרת הון ללא שאלון"
- **THEN** its name becomes "הצהרת הון", and an agent whose name an admin set to another text keeps that text

### Requirement: The admin sees the flavour
Every admin screen that shows an agent type or an agent of an accountant SHALL show its group name together with its flavour name when the type has one, in the form "הצהרת הון · ללא שאלון". This SHALL hold for the list of accountants, the page of an accountant, the dialog that turns an agent on, the admin page of one agent, the list of agent types, the agent type screen, and the admin screens that list agent types for models, usage, numbers and permissions. A type with no flavour name SHALL be shown by its group name alone.

The list of accountants SHALL show, in the row of each accountant, every turned-on agent by its name with its flavour, so that an admin can tell what each accountant has without opening the accountant. The page of an accountant SHALL show the flavour of every agent of the accountant, also of an agent that is turned off.

The flavour name SHALL be shown only on admin screens. An admin who looks at the platform as an accountant ("view as") SHALL see what the accountant sees: the group name, with no flavour.

#### Scenario: The list of accountants
- **WHEN** an admin opens the list of accountants, and one accountant has the formless flavour turned on
- **THEN** the row of that accountant shows "הצהרת הון · ללא שאלון"

#### Scenario: The dialog that turns an agent on
- **WHEN** an admin opens the dialog for an accountant who has no agent
- **THEN** it offers "הצהרת הון · עם שאלון", "הצהרת הון · ללא שאלון" and "דוח שנתי"

#### Scenario: View as
- **WHEN** an admin enters the account of an accountant who has the formless flavour
- **THEN** the agent picker shows "הצהרת הון", as the accountant sees it

### Requirement: An accountant has at most one turned-on flavour of a group
An accountant SHALL have at most one turned-on agent of each group. A request to turn on an agent type for an accountant who has another type of the same group turned on SHALL be refused: nothing is created or changed, and the answer names the refusal and the type that is turned on. The dialog that turns an agent on SHALL NOT offer a type whose group already has a turned-on type for that accountant, and the admin page of a turned-off agent SHALL show why it cannot be turned on. Two requests that arrive at the same time SHALL NOT leave an accountant with two turned-on flavours of one group.

An accountant MAY have agents of different groups turned on at once. Turning a flavour off, and turning on again the same flavour that was off, SHALL work as before.

The rule SHALL apply from the deploy on and SHALL turn nothing off by itself: an accountant who has two flavours of a group turned on when the change is deployed keeps both until an admin turns one off, and the admin screens show both with their flavours.

#### Scenario: A second flavour is refused
- **WHEN** an admin asks to turn on `capital_declaration_formless` for an accountant whose `declaration_of_capital` agent is turned on
- **THEN** the request is refused with a message that names the flavour "עם שאלון" as turned on, and the accountant's agents are unchanged

#### Scenario: The dialog does not offer it
- **WHEN** an admin opens the dialog for an accountant whose `declaration_of_capital` agent is turned on
- **THEN** the dialog offers "דוח שנתי" and does not offer "הצהרת הון · ללא שאלון"

#### Scenario: Different groups together
- **WHEN** an accountant has `capital_declaration_formless` turned on and an admin turns on `annual_report_assistant`
- **THEN** both agents are turned on

#### Scenario: Two requests at once
- **WHEN** two admins turn on the two capital declaration flavours for one accountant at the same moment
- **THEN** one request succeeds and the other is refused

### Requirement: Switching the flavour of an accountant moves no client
Switching an accountant from one flavour of a group to another SHALL be two admin actions: turn the first off, then turn the second on. No client, document, message or setting SHALL move from one agent to the other. The clients of the agent that was turned off SHALL stay with it, as the clients of any agent that is turned off, and SHALL be with it again when it is turned on. The second flavour SHALL start as every newly turned-on agent: with its own settings and no clients.

When an admin turns on a flavour for an accountant who has a turned-off agent of the same group that holds clients, the dialog SHALL say how many clients stay with the other flavour and that they are not moved.

#### Scenario: Switch with existing clients
- **WHEN** an accountant has 12 clients in a `declaration_of_capital` agent, and an admin turns it off and turns on `capital_declaration_formless`
- **THEN** the formless agent has no clients, the 12 clients still belong to the turned-off agent, and the dialog told the admin that 12 clients stay with the flavour "עם שאלון"

#### Scenario: Switch back
- **WHEN** the admin later turns the formless agent off and turns `declaration_of_capital` on again
- **THEN** the accountant sees the 12 clients again, and the clients that were started in the formless agent stay with the formless agent
