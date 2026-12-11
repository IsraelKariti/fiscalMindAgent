## ADDED Requirements

### Requirement: Input blocks with a static format are fixed texts with variables
The wording of the `CLIENT IDENTITY`, `INTAKE STATUS` and `COLLECTION DEADLINE` blocks SHALL each live in one file in the backend, with the ids `client_identity`, `intake_status` and `collection_deadline`, the same files for every agent type. Each file SHALL hold the lines of its block with one `{{name}}` variable for every value that changes. The code SHALL fill the variables at call time and SHALL NOT write the fixed wording of these blocks itself. The service SHALL refuse to start when one of the files is missing. An id SHALL NOT be the id of a section of the system instructions of any agent type.

The block the planner sends SHALL be the same as before this change, character for character, for the same client and clock: the same opening and closing lines of the block, the same lines between them, and the same values, cleaned the same way. A block that was not sent before (no deadline set; an agent type with no intake status) SHALL still not be sent. Each block SHALL stay in the same place of the input, and the cache marks SHALL stay where they are.

A value SHALL be written into the text as plain text. A `{{name}}` that appears inside a value (for example inside a client name) SHALL reach the model as written and SHALL NOT be filled.

On the prompt tab, each of these blocks SHALL show, in addition to what every input block shows, its text as the file writes it, with the variables highlighted and no value in their place, and a copy control that copies that text only. Each block SHALL have its own address, `#/agents/<agentType>/prompt/<id>`: opening it SHALL show the prompt tab with the block open, scrolled into view and marked for a short time. Each block SHALL show a copy-link control that copies this address.

The input blocks whose text is a list with a changing number of rows SHALL stay as they are: the code builds them, and the screen shows what each holds and when it is sent.

#### Scenario: CLIENT IDENTITY does not change
- **WHEN** the planner builds a request for a married client with a spouse on file, before and after this change
- **THEN** the CLIENT IDENTITY block is the same character for character

#### Scenario: No spouse on file
- **WHEN** the planner builds the block for a client with no spouse on file
- **THEN** the spouse line says `Spouse on file: none on file`, as before this change

#### Scenario: INTAKE STATUS does not change
- **WHEN** the planner builds a request for a client whose list is all settled, before and after this change
- **THEN** the INTAKE STATUS block is the same character for character

#### Scenario: Deadline not set
- **WHEN** the planner builds a request for a client with no deadline
- **THEN** no COLLECTION DEADLINE block is sent, as before this change

#### Scenario: Deadline passed
- **WHEN** the planner builds the block for a client whose deadline was three days ago
- **THEN** the line ends with `(3 day(s) OVERDUE)`, as before this change

#### Scenario: Variable text inside a client name
- **WHEN** the name of a client is `דנה {{marital_status}}`
- **THEN** the CLIENT IDENTITY block the model receives shows the name as `דנה {{marital_status}}`, and no marital status is written in its place

#### Scenario: Missing file
- **WHEN** the file of the INTAKE STATUS block does not exist
- **THEN** the service does not start

#### Scenario: Text on the prompt tab
- **WHEN** the admin opens the CLIENT IDENTITY block on the prompt tab
- **THEN** it shows the three lines of the block with `{{client_name}}` and the other variables highlighted, and no client name in their place

#### Scenario: Address of a block
- **WHEN** the admin opens `#/agents/declaration_of_capital/prompt/collection_deadline`
- **THEN** the prompt tab opens with the input part open and the COLLECTION DEADLINE block open and scrolled into view

#### Scenario: List blocks
- **WHEN** the admin opens the REQUIRED DOCUMENTS block
- **THEN** it shows what the block holds and when it is sent, and no text with variables

## MODIFIED Requirements

### Requirement: The screen has a variables tab
The screen SHALL have a tab named "משתנים" that gives a high-level view of the variables of the agent type's prompt: every value a fixed text writes as `{{name}}` and the code fills in at call time. The tab SHALL show the variables in two groups, in this order: the variables of the system instructions, then the variables of the input blocks. Each group SHALL have a title and one card per variable. The cards SHALL NOT be numbered.

The group of the input blocks SHALL hold the variables of every input block of this agent type whose wording is a text file (RUN CONTEXT, CLIENT IDENTITY, INTAKE STATUS, COLLECTION DEADLINE), in the order of the blocks in the request and, inside a block, in the order its text writes them. A variable that two blocks hold SHALL have one card. A block this agent type never sends SHALL add no variable.

Each card SHALL show:
- the variable as the text writes it (for example `{{tax_year}}`), highlighted the same way as in the text on the prompt tab;
- its meaning in Hebrew;
- when its value changes, in Hebrew (for example per accountant's agent, per client, or on every run);
- where it is used;
- when the value is always one of a few fixed texts, those texts as the model receives them.

For a variable of the system instructions, "where it is used" SHALL be the list of the sections of the system instructions that hold it, in the order of the instructions, each shown with its title as the prompt tab shows it ("פתיחה" for the opening of the template). For a variable of the input blocks it SHALL be the list of the input blocks that hold it, each shown with its name as the request writes it. Each place SHALL be a link. A click on it SHALL open the address of that place (`#/agents/<agentType>/prompt/<id>`), so the prompt tab opens with that place open and in view.

The tab SHALL list only `{{name}}` variables. It SHALL NOT list the content of the input blocks that the code builds without a fixed text (for example the document list and the messages) and SHALL NOT list the calendar block: the prompt tab describes those blocks. When a group holds no variable, the group SHALL say so and show no card.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a variable or its value.

#### Scenario: Two groups
- **WHEN** the admin opens the variables tab of the declaration of capital agent type
- **THEN** the tab shows the group of the system instructions first and the group of the input blocks second

#### Scenario: Tax year card
- **WHEN** the admin reads the group of the system instructions of the declaration of capital agent type
- **THEN** one card shows `{{tax_year}}` highlighted, with its meaning in Hebrew and a note that the value is set per accountant's agent

#### Scenario: Sections that use a variable
- **WHEN** the admin reads the `{{tax_year}}` card of the declaration of capital agent type
- **THEN** the card lists the parts of the template whose text holds `{{tax_year}}`, including "מטרה", in the order of the template, and lists no other part

#### Scenario: Other agent type
- **WHEN** the admin opens the variables tab of the annual report agent type
- **THEN** the `{{tax_year}}` card lists the parts of the annual report template that hold `{{tax_year}}`, including "פתיחה"

#### Scenario: Client name card
- **WHEN** the admin reads the group of the input blocks
- **THEN** one card shows `{{client_name}}` with its meaning in Hebrew, a note that the value differs per client, and links to the CLIENT IDENTITY block and the RUN CONTEXT block

#### Scenario: All values of RUN CONTEXT
- **WHEN** the admin reads the group of the input blocks
- **THEN** it holds one card for each of: the accountant name, the client name, the client's WhatsApp number, the start date, the current time in UTC, the accountant's timezone, the local time, and the time since the last message

#### Scenario: Values of the other blocks
- **WHEN** the admin reads the group of the input blocks of the declaration of capital agent type
- **THEN** it also holds a card for each of: whether the client's id is on file, the marital status, the spouse on file, the number of open clarification questions, the state of the list, the deadline date and the distance to the deadline

#### Scenario: Variable with fixed texts
- **WHEN** the admin reads the card of the state of the list
- **THEN** the card shows the sentences the value can be, as the model receives them

#### Scenario: Link to a section
- **WHEN** the admin clicks "מטרה" on the `{{tax_year}}` card of the declaration of capital agent type
- **THEN** the address is `#/agents/declaration_of_capital/prompt/goal` and the prompt tab shows the part "מטרה" open and in view

#### Scenario: Link to RUN CONTEXT
- **WHEN** the admin clicks the RUN CONTEXT link on the `{{client_name}}` card of the declaration of capital agent type
- **THEN** the address is `#/agents/declaration_of_capital/prompt/run_context` and the prompt tab shows the RUN CONTEXT block open and in view

#### Scenario: Lists are not variables
- **WHEN** the admin opens the variables tab of an agent type
- **THEN** no card is shown for the document list, the messages or the calendar

#### Scenario: Group with no variables
- **WHEN** the system instructions of an agent type hold no `{{name}}` variable
- **THEN** the group of the system instructions says the instructions of this agent have no variables and shows no card

### Requirement: The RUN CONTEXT block is a fixed text with variables
The wording of the RUN CONTEXT block SHALL live in one file in the backend, with the id `run_context`, the same file for every agent type. The file SHALL hold the lines of the block with one `{{name}}` variable for every value that changes: the accountant name, the client name, the client's WhatsApp number, the start date, the current time in UTC, the accountant's timezone, the local time at the accountant, and the time since the last message. The code SHALL fill the variables at call time and SHALL NOT write the wording of the block itself. The service SHALL refuse to start when the file is missing.

The block the planner sends SHALL be the same as before this change, character for character, for the same client, accountant, messages and clock: the same opening and closing lines of the block, the same lines between them in the same order, and the same values, cleaned the same way. The block SHALL stay in the same place of the input, and the cache marks SHALL stay where they are.

A value SHALL be written into the text as plain text. A `{{name}}` that appears inside a value (for example inside a client name) SHALL reach the model as written and SHALL NOT be filled.

On the prompt tab, the RUN CONTEXT block SHALL show, in addition to what every input block shows, its text as the file writes it, with the variables highlighted and no value in their place, and a copy control that copies that text only. The block SHALL have its own address, `#/agents/<agentType>/prompt/run_context`: opening it SHALL show the prompt tab with the RUN CONTEXT block open, scrolled into view and marked for a short time, the same way as for a section of the system instructions. The block SHALL show a copy-link control that copies this address.

The input blocks that have no text file SHALL stay as they are: the code builds them, and the screen shows what each holds and when it is sent (see "Input blocks with a static format are fixed texts with variables" for the blocks that have one).

#### Scenario: The request does not change
- **WHEN** the planner builds a request after this change for the same client, accountant, messages and clock as before it
- **THEN** the RUN CONTEXT block is the same character for character, in the same place of the input, and the cache marks are the same

#### Scenario: One file
- **WHEN** a developer looks for the wording of the RUN CONTEXT block
- **THEN** it is the content of one file, not strings inside the code

#### Scenario: Missing file
- **WHEN** the file of the RUN CONTEXT block does not exist
- **THEN** the service does not start

#### Scenario: Variable text inside a client name
- **WHEN** the name of a client is `דנה {{now_utc}}`
- **THEN** the block the model receives shows the name as `דנה {{now_utc}}`, and no time is written in its place

#### Scenario: No message sent yet
- **WHEN** the planner builds the block for a client that has no sent message
- **THEN** the line of the time since the last message says `N/A (no messages sent yet)`, as before this change

#### Scenario: Text on the prompt tab
- **WHEN** the admin opens the RUN CONTEXT block on the prompt tab
- **THEN** it shows the lines of the block with `{{client_name}}` and the other variables highlighted, and no client name, phone number or time in their place

#### Scenario: Address of the block
- **WHEN** the admin opens `#/agents/annual_report_assistant/prompt/run_context`
- **THEN** the prompt tab of the annual report agent opens with the RUN CONTEXT block open and scrolled into view

#### Scenario: Other input blocks
- **WHEN** the admin reads the REQUIRED DOCUMENTS block on the prompt tab
- **THEN** it shows what the block holds and when it is sent, as before this change, and no text with variables
