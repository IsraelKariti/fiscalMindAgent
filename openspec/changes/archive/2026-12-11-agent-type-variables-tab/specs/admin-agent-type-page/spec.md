## ADDED Requirements

### Requirement: The screen has a variables tab
The screen SHALL have a tab named "משתנים" that gives a high-level view of the variables of the agent type's prompt: every value a fixed text writes as `{{name}}` and the code fills in at call time. The tab SHALL show the variables in two groups, in this order: the variables of the system instructions, then the variables of the RUN CONTEXT block. Each group SHALL have a title and one card per variable. The cards SHALL NOT be numbered.

Each card SHALL show:
- the variable as the text writes it (for example `{{tax_year}}`), highlighted the same way as in the text on the prompt tab;
- its meaning in Hebrew;
- when its value changes, in Hebrew (for example per accountant's agent, per client, or on every run);
- where it is used.

For a variable of the system instructions, "where it is used" SHALL be the list of the sections of the system instructions that hold it, in the order of the instructions, each shown with its title as the prompt tab shows it ("פתיחה" for the opening of the template). For a variable of RUN CONTEXT it SHALL be the RUN CONTEXT block. Each place SHALL be a link. A click on it SHALL open the address of that place (`#/agents/<agentType>/prompt/<id>`), so the prompt tab opens with that place open and in view.

The tab SHALL list only `{{name}}` variables. It SHALL NOT list the content of the input blocks that the code builds without a fixed text (for example the document list and the messages) and SHALL NOT list the calendar block: the prompt tab describes those blocks. When a group holds no variable, the group SHALL say so and show no card.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a variable or its value.

#### Scenario: Two groups
- **WHEN** the admin opens the variables tab of the declaration of capital agent type
- **THEN** the tab shows the group of the system instructions first and the group of RUN CONTEXT second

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
- **WHEN** the admin reads the group of RUN CONTEXT
- **THEN** one card shows `{{client_name}}` with its meaning in Hebrew, a note that the value differs per client, and a link to the RUN CONTEXT block

#### Scenario: All values of RUN CONTEXT
- **WHEN** the admin reads the group of RUN CONTEXT
- **THEN** it holds one card for each of: the accountant name, the client name, the client's WhatsApp number, the start date, the current time in UTC, the accountant's timezone, the local time, and the time since the last message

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

The other input blocks SHALL stay as they are: the code builds them, and the screen shows what each holds and when it is sent.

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

## MODIFIED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show three tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים") and a "models" tab ("מודלים"). The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all three.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of an agent type opens
- **THEN** the tabs are "פרומפט", "משתנים" and "מודלים", in this order

#### Scenario: Open the variables tab
- **WHEN** the admin clicks the variables tab on the screen of the declaration of capital agent
- **THEN** the variable cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/variables`

#### Scenario: Refresh on the variables tab
- **WHEN** the admin refreshes the browser on `#/agents/declaration_of_capital/variables`
- **THEN** the screen of the declaration of capital agent opens again on the variables tab

#### Scenario: Prompt tab starts with the tools
- **WHEN** the admin opens the prompt tab of an agent type
- **THEN** no list of variables is shown on it, and the first group is the tools

#### Scenario: Open the models tab
- **WHEN** the admin clicks the models tab on the screen of the annual report agent
- **THEN** the model pickers of the annual report agent are shown, the prompt blocks are not, and the address is `#/agents/annual_report_assistant/models`

#### Scenario: Refresh on the models tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/models`
- **THEN** the screen of the annual report agent opens again on the models tab

#### Scenario: Header on both tabs
- **WHEN** the admin switches between the three tabs
- **THEN** the header of the agent type (name, id, description) stays in place

## REMOVED Requirements

### Requirement: The screen has a variables area
**Reason**: The variables list is not sent to the model, so it does not belong among the blocks of the prompt tab. It moves to its own tab.
**Migration**: The list is on the variables tab (`#/agents/<agentType>/variables`), see "The screen has a variables tab". The rule that a variable is shown highlighted in the text of the instructions, with no value in its place, stays in "The template block is shown as parts" (scenario "Variable inside a part").
