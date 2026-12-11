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
- **THEN** the template block shows the annual report template, and the input-safety block names INTAKE QUESTIONS

#### Scenario: Input order
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the input starts with SUBMITTED QUESTIONNAIRE and DOCUMENT TYPE REQUIREMENTS, ends with RUN CONTEXT and then MESSAGE THREAD - NEW MESSAGES, and INTAKE QUESTIONS is not shown

#### Scenario: Annual report input blocks
- **WHEN** the screen of the annual report agent type opens
- **THEN** INTAKE QUESTIONS is shown and SUBMITTED QUESTIONNAIRE is not

#### Scenario: Closed input block
- **WHEN** the screen of an agent type opens
- **THEN** the REQUIRED DOCUMENTS card is closed and shows its name and what it holds

#### Scenario: Open input block
- **WHEN** the admin clicks the top of the REQUIRED DOCUMENTS card
- **THEN** the card also shows when the block is sent and how often it changes

#### Scenario: Block that is not always sent
- **WHEN** the admin opens the UNSENT DRAFTS block
- **THEN** it says the block is sent only when the agent has drafts that were not delivered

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

### Requirement: The screen shows the intake questions and the document types
The screen SHALL show the intake questions of the agent type with the text of each question, its key and the document types its answer decides. The screen SHALL show the document types of the agent type's catalog with the key and name of each.

Each list SHALL be shown inside the card of the input block that carries it in the request: the intake questions inside the `INTAKE QUESTIONS` block, the document types inside the `DOCUMENT TYPE REQUIREMENTS` block. The screen SHALL NOT show either list anywhere else on the prompt tab. When the planner moves one of these blocks, its list SHALL move with it, with no separate edit of the screen.

Each list SHALL be shown in the open body of its block, under a title that shows the number of its rows.

For an agent type with no intake questions the screen SHALL NOT show an intake questions list at all.

#### Scenario: Agent type with no intake questions
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** no intake questions list is shown anywhere on the prompt tab

#### Scenario: Agent type with intake questions
- **WHEN** the admin opens the INTAKE QUESTIONS block on the screen of the annual report agent type
- **THEN** its seventeen intake questions are listed under a title with the count 17, each with its text, its key and the document types it decides

#### Scenario: Document types sit in their block
- **WHEN** the admin opens the DOCUMENT TYPE REQUIREMENTS block on the screen of the annual report agent type
- **THEN** its twenty-six document types are listed under a title with the count 26, each with its name and its key

#### Scenario: Lists come before the new messages
- **WHEN** the screen of the annual report agent type opens
- **THEN** the DOCUMENT TYPE REQUIREMENTS block and the INTAKE QUESTIONS block, which hold the two lists, are both above the MESSAGE THREAD - NEW MESSAGES block

## ADDED Requirements

### Requirement: Nothing follows the last input block
On the prompt tab the last block of the input and its cache mark SHALL be the last things shown. No card, list or area SHALL follow them.

#### Scenario: End of the prompt tab
- **WHEN** the admin scrolls to the bottom of the prompt tab of any agent type
- **THEN** the last card is MESSAGE THREAD - NEW MESSAGES, followed only by its cache mark

### Requirement: The three levels of the request look different
The prompt tab SHALL show three levels, and each level SHALL look different from the other two.

A part of the request (the tools, the system instructions, the input) SHALL open with a header that shows its title, the number of its blocks and a note. Each of the three parts SHALL have its own color, different from the other two. The header of a part and the side line that runs beside its blocks SHALL carry that color.

A click anywhere on the header of a part SHALL close the part: its blocks and its cache marks are hidden and only the header stays. A second click SHALL open it again. The header SHALL show a sign that tells whether the part is open or closed. All three parts SHALL be closed when the screen loads, so the admin sees the three headers together; the one exception is a part that holds the section or the block the address names, which SHALL be open. A closed part SHALL open when the address names a section or a block inside it.

A block SHALL be a card of the one build that "The screen shows every block in the order it is sent" sets, the same in all three parts. Block cards SHALL be indented under the header of their part.

A section inside a block SHALL be a row inside the block's card: the parts of the template, the rows of the intake questions list and the rows of the document types list. A section row SHALL be indented inside its card, SHALL have a lighter frame than a block card and a smaller title than a block. All section rows on the tab SHALL use the same style.

#### Scenario: Parts have different colors
- **WHEN** the admin looks at the headers of the tools, the system instructions and the input
- **THEN** the three headers have three different colors, and the side line beside the blocks of each part has the color of its header

#### Scenario: Blocks look the same in every part
- **WHEN** the admin compares a closed tool card, a closed system block card and a closed input block card
- **THEN** the three have the same frame, the same arrow, and the name and the note in the same places

#### Scenario: Sections look the same in every block
- **WHEN** the admin opens the template block and the DOCUMENT TYPE REQUIREMENTS block
- **THEN** a part of the template and a row of the document types list have the same frame and indent, and both are visibly smaller and lighter than a block card

#### Scenario: Parts are closed at first
- **WHEN** the screen of an agent type opens at `#/agents/<agentType>`
- **THEN** the three headers are shown one under the other and no block card is shown

#### Scenario: Open a part
- **WHEN** the admin clicks the header of the tools part
- **THEN** the tool cards are shown, and the system instructions and the input stay closed

#### Scenario: Close a part again
- **WHEN** the admin clicks the header of an open part
- **THEN** its blocks are hidden and its header stays

#### Scenario: Address inside a closed part
- **WHEN** the input part is closed and the admin opens `#/agents/annual_report_assistant/prompt/run_context`
- **THEN** the input part opens and the RUN CONTEXT block is open and scrolled into view

### Requirement: The earlier messages are shown as one block per message
The request sends the earlier messages as several blocks, one block per message. The card of `MESSAGE THREAD - EARLIER MESSAGES` SHALL show a label on its top that says each message is its own block; the label SHALL be visible while the card is closed. The open card SHALL say in Hebrew that each message is sent as its own block, in the order of the messages, and that a longer conversation sends the same blocks again and adds new blocks at the end. The card SHALL NOT draw the messages as cards inside it: a card inside a block is a section. The screen SHALL take this from the planner: a block that the planner sends as one block SHALL NOT show the label.

#### Scenario: Closed card
- **WHEN** the screen of an agent type opens
- **THEN** the MESSAGE THREAD - EARLIER MESSAGES card shows the label that each message is its own block

#### Scenario: Open card
- **WHEN** the admin opens the MESSAGE THREAD - EARLIER MESSAGES card
- **THEN** it says each message is sent as its own block, and no card is drawn inside it

#### Scenario: Other blocks
- **WHEN** the admin looks at the MESSAGE THREAD - NEW MESSAGES card
- **THEN** it has no such label
