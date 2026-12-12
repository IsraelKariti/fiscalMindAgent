## MODIFIED Requirements

### Requirement: Input blocks with a static format are fixed texts with variables
The wording of the `CLIENT IDENTITY`, `INTAKE STATUS` and `COLLECTION DEADLINE` blocks SHALL each live in one file in the backend, with the ids `client_identity`, `intake_status` and `collection_deadline`, the same files for every agent type. Each file SHALL hold the lines of its block with one `{{name}}` variable for every value that changes. The code SHALL fill the variables at call time and SHALL NOT write the fixed wording of these blocks itself. The service SHALL refuse to start when one of the files is missing. An id SHALL NOT be the id of a section of the system instructions of any agent type.

The block the planner sends SHALL be the same as before this change, character for character, for the same client and clock: the same opening and closing lines of the block, the same lines between them, and the same values, cleaned the same way. A block that was not sent before (no deadline set; an agent type with no intake status) SHALL still not be sent. The place of each block in the input SHALL be the planner's order (see "The planner's input is ordered by how often each part changes" in `planner-prompt-caching`); a text file SHALL NOT set it. The prompt tab SHALL show each block at that place.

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

#### Scenario: INTAKE STATUS stands after the document list
- **WHEN** the admin opens the prompt tab of an agent type
- **THEN** the INTAKE STATUS card stands directly below the REQUIRED DOCUMENTS card and above the WEBSITE DOWNLOADS card, and it still shows its text file with the variables highlighted

### Requirement: The screen marks where the cache marks sit
The screen SHALL show, with an icon and one line of text, each place where an Anthropic request carries a cache mark: after the last block of the system instructions, after the earlier messages, after the last stable input block, and after the new messages. The text of a mark SHALL say only that the content is saved to the cache and for how long: 5 minutes or one hour. The mark after the new messages is always 5 minutes; the other marks show the lifetime currently set for this agent type on its models tab. Each mark SHALL show its number among the marks of the request, counted in the order the request is sent, starting at 1.

#### Scenario: Lifetime of one hour
- **WHEN** the cache lifetime of this agent type is one hour
- **THEN** the marks after the calendar, the earlier messages and QUESTIONS TO THE TEAM say one hour, and the mark after the new messages says 5 minutes

#### Scenario: Lifetime differs per agent type
- **WHEN** the cache lifetime is one hour for the capital declaration agent and 5 minutes for the annual report agent
- **THEN** the marks on the annual report screen all say 5 minutes

#### Scenario: Four marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** a cache mark is shown after the calendar, after MESSAGE THREAD - EARLIER MESSAGES, after QUESTIONS TO THE TEAM and after MESSAGE THREAD - NEW MESSAGES, and after no other block

#### Scenario: Numbered marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** the mark after the calendar shows 1, the mark after MESSAGE THREAD - EARLIER MESSAGES shows 2, the mark after QUESTIONS TO THE TEAM shows 3 and the mark after MESSAGE THREAD - NEW MESSAGES shows 4

#### Scenario: The deadline block is before the earlier messages
- **WHEN** the prompt tab of an agent type opens
- **THEN** the WHATSAPP TEMPLATES block is shown directly after DOCUMENT TYPE REQUIREMENTS, the COLLECTION DEADLINE block is shown directly after it and directly before MESSAGE THREAD - EARLIER MESSAGES, its "how often it changes" line says that it changes once a day, and no cache mark follows it
