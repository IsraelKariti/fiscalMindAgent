## Purpose

Gives the admin one read-only screen per agent type that shows what the planner of that agent type sends to the model: the system instructions block by block, the input sections in order, the tools, the intake questions and the document types.

## ADDED Requirements

### Requirement: An agent type row opens the agent type screen
On the admin agents tab, each agent type row SHALL be clickable. A click SHALL open the screen of that agent type. The screen SHALL have its own address, `#/agents/<agentType>`, so a refresh, the browser's back button and a pasted link all land on the same screen. The screen SHALL show a way back to the agents tab, and the agents tab SHALL stay highlighted while the screen is open.

#### Scenario: Click on a row
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen of the declaration of capital agent type opens and the address is `#/agents/declaration_of_capital`

#### Scenario: Refresh on the screen
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant`
- **THEN** the screen of the annual report agent type opens again

#### Scenario: Back to the list
- **WHEN** the admin uses the back control of the screen
- **THEN** the agents tab with the list of agent types is shown

#### Scenario: Unknown agent type in the address
- **WHEN** the admin opens `#/agents/no_such_type`
- **THEN** the screen says the agent type does not exist and offers the way back to the agents tab

### Requirement: The screen shows the header of the agent type
The screen SHALL show the agent type's icon, name, description and its id as the code and the database write it (for example `declaration_of_capital`).

#### Scenario: Header
- **WHEN** the screen of the annual report agent type opens
- **THEN** it shows the annual report icon, name and description, and the id `annual_report_assistant`

### Requirement: The screen shows the system instructions as separate blocks
The screen SHALL show the planner's system instructions of the agent type as separate blocks, in the order the model receives them: the prompt template of the agent type, the scheduling contract, the input-safety rule, the `send_at` calendar. Each block SHALL have a title, a short note saying what the block is for and when its text changes, and its full text. Joined in order, the block texts SHALL equal the system instructions the planner sends for this agent type, except that a placeholder filled per client (`{{tax_year}}`) is shown as the placeholder and visibly marked. The calendar block SHALL show the calendar of the current day. The input-safety block SHALL name the platform sections of this agent type.

The template block is the main content of the screen: it SHALL be open when the screen loads. Every block SHALL have a copy control that copies its text.

#### Scenario: Declaration of capital
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** it shows four blocks in this order: template, scheduling contract, input-safety rule, calendar, and the template block is open with the full text of that agent type's template

#### Scenario: Annual report has its own template
- **WHEN** the screen of the annual report agent type opens
- **THEN** the template block shows the annual report template, not the declaration of capital template, and the input-safety block names the INTAKE QUESTIONS section

#### Scenario: Placeholder
- **WHEN** a template contains `{{tax_year}}`
- **THEN** the screen shows `{{tax_year}}` marked as a placeholder and does not show a year in its place

#### Scenario: Copy a block
- **WHEN** the admin uses the copy control of the scheduling contract block
- **THEN** the clipboard holds the text of that block only

### Requirement: The screen shows the input sections in order
The screen SHALL list the sections of the planner's input for the agent type, in the order the model receives them. Each section SHALL show its name exactly as it is written in the request (for example `REQUIRED DOCUMENTS`), what it holds, when it is present, and how often it changes: fixed, growing, stable, or changing on most runs. A section this agent type never sends SHALL NOT be listed. The list SHALL follow the planner: when the planner's section order changes, the screen SHALL show the new order with no separate edit of the screen.

#### Scenario: Order
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the list starts with SUBMITTED QUESTIONNAIRE and DOCUMENT TYPE REQUIREMENTS, ends with RUN CONTEXT and then MESSAGE THREAD - NEW MESSAGES, and COLLECTION DEADLINE is the last stable section

#### Scenario: Section of another agent type only
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** INTAKE QUESTIONS is not in the list

#### Scenario: Annual report sections
- **WHEN** the screen of the annual report agent type opens
- **THEN** INTAKE QUESTIONS is in the list and SUBMITTED QUESTIONNAIRE is not

#### Scenario: Section that is not always sent
- **WHEN** the admin reads the UNSENT DRAFTS section on the screen
- **THEN** its note says it is sent only when the agent has drafts that were not delivered

### Requirement: The screen shows the tools, the intake questions and the document types
The screen SHALL show the planner's tools of the agent type in the order the request carries them: each with its name, its description, its parameters, and a mark on the tools that end a run. The screen SHALL show the intake questions of the agent type with the text of each question and the document types its answer decides; for an agent type with no intake questions it SHALL say that intake comes from the questionnaire. The screen SHALL show the document types of the agent type's catalog with the key and name of each.

#### Scenario: Tools differ per agent type
- **WHEN** the screen of the annual report agent type opens
- **THEN** the tool list holds `record_answer` and does not hold `state_cost` or `state_vehicle`

#### Scenario: Ending tools
- **WHEN** the admin reads the tool list
- **THEN** `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined` and `wait` are marked as tools that end a run

#### Scenario: Agent type with no intake questions
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the intake part says the document list is settled from the questionnaire and lists no questions

### Requirement: The screen is read-only and admin-only
The screen SHALL NOT offer any control that changes the agent type, its prompt or its settings. The data of the screen SHALL be served to admins only. A request for an agent type the platform does not know SHALL be answered as not found.

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the data of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the data of the agent type `no_such_type`
- **THEN** the answer is "not found"
