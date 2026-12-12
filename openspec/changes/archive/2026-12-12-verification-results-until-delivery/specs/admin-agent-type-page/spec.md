## MODIFIED Requirements

### Requirement: The screen shows every block in the order it is sent
The screen SHALL show the parts of the planner's request in the order the model receives them: the tools first, then the system instructions, then the input. Every tool, every block of the system instructions and every block of the input SHALL be its own card, visually separate from the next one. The blocks SHALL NOT be numbered.

Every block card, in all three parts, SHALL have the same build: a top that shows the name of the block and a one-line note, and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it.

The system instructions SHALL be four blocks in this order: the prompt template of the agent type, the scheduling contract, the input-safety rule, the `send_at` calendar. Each SHALL have a title, a note saying what it is for and when its text changes, its full text, and a copy control that copies its text only. The template block SHALL show its full text as parts that open and close (see "The template block is shown as parts"); the other three blocks SHALL show their text as one text. Joined in order, the block texts SHALL equal the system instructions the planner sends for this agent type, except that a value filled per client is shown as its variable. The template block SHALL be open when its part is opened. The calendar block SHALL show the calendar of the current day. The input-safety block SHALL name the platform blocks of this agent type.

Each input block SHALL show on its top its name exactly as the request writes it (for example `REQUIRED DOCUMENTS`) and, as its note, what it holds. Its open body SHALL show when it is sent and how often it changes. Every input block SHALL be closed when its part is opened, except a block the address names. A block this agent type never sends SHALL NOT be shown. The list SHALL follow the planner: when the planner's order changes, the screen SHALL show the new order with no separate edit of the screen.

The tools SHALL be shown in the order the request carries them, one card per tool. The top of a tool card SHALL show its name and a mark on a tool that ends a run. Its open body SHALL show its description as the model receives it and its parameters. Every tool card SHALL be closed when its part is opened.

#### Scenario: Order of the parts
- **WHEN** the screen of an agent type opens
- **THEN** the tools come before the system instructions, and the system instructions come before the input

#### Scenario: System blocks are separate cards
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the template, the scheduling contract, the input-safety rule and the calendar are four separate cards in this order, with no numbers, and the template card is open and shows the list of its parts

#### Scenario: Open a block
- **WHEN** the admin clicks the title or the note of the calendar card
- **THEN** the card shows its full text, and no show/hide button exists on the card

#### Scenario: Annual report has its own template
- **WHEN** the screen of the annual report agent type opens
- **THEN** the template block shows the annual report template, and the input-safety block names INTAKE QUESTIONS AND ANSWERS

#### Scenario: Input order
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the input starts with SUBMITTED QUESTIONNAIRE and DOCUMENT TYPE REQUIREMENTS, ends with RUN CONTEXT and then MESSAGE THREAD - NEW MESSAGES, and INTAKE QUESTIONS AND ANSWERS is not shown

#### Scenario: Annual report input blocks
- **WHEN** the screen of the annual report agent type opens
- **THEN** INTAKE QUESTIONS AND ANSWERS is shown and SUBMITTED QUESTIONNAIRE is not

#### Scenario: Closed input block
- **WHEN** the screen of an agent type opens
- **THEN** the REQUIRED DOCUMENTS card is closed and shows its name and what it holds

#### Scenario: Open input block
- **WHEN** the admin clicks the top of the REQUIRED DOCUMENTS card
- **THEN** the card also shows when the block is sent and how often it changes

#### Scenario: Block that is not always sent
- **WHEN** the admin opens the FILE CONTENT VERIFICATION RESULTS block
- **THEN** it says the block is sent only when a file was checked after the agent's last delivered message, and the screen lists no UNSENT DRAFTS block

#### Scenario: Tools differ per agent type
- **WHEN** the screen of the annual report agent type opens
- **THEN** the tool list holds `record_answer` and does not hold `state_cost` or `state_vehicle`

#### Scenario: One card per tool
- **WHEN** the admin clicks the top of the `set_required` card
- **THEN** that card shows the description and the parameters of `set_required`, and the other tool cards stay closed

#### Scenario: Ending tools
- **WHEN** the admin reads the tool cards without opening them
- **THEN** `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined` and `wait` are marked as tools that end a run

#### Scenario: Copy a block
- **WHEN** the admin uses the copy control of the scheduling contract block
- **THEN** the clipboard holds the text of that block only

#### Scenario: Copy the whole template
- **WHEN** the admin uses the copy control of the template card
- **THEN** the clipboard holds the full template text, all parts together

