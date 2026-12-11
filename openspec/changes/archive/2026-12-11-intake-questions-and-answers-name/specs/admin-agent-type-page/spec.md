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

### Requirement: The template block is shown as parts
The template card SHALL show the template of the agent type as a list of parts, in the order of the template text. Each part SHALL be the content of one section file of the agent type (see "Every section of the system instructions is its own file"). The first part, which has no title, SHALL be shown with the Hebrew title "פתיחה". The screen SHALL call them "parts" ("חלקים"), not "blocks" and not "sections". The parts SHALL NOT be numbered.

Each part SHALL be one row that shows the title of the part: the bold title that opens the first line of its file, without the bold marks and without a closing colon. A click anywhere on the row's top SHALL open and close the text of the part; a click inside the open text SHALL NOT close it. All parts SHALL be closed when the screen loads, except a part the address names (see "Every section has its own address"). An open part SHALL show its text exactly as its file writes it, title line included, with the variables highlighted. Joined in order with one blank line between two parts, the texts of the parts SHALL equal the full template text, with nothing else added, dropped or reordered.

The template card SHALL have one control that opens all parts. When all parts are open, the same control SHALL close all parts. Each part SHALL have a copy control that copies the text of that part only.

The planner SHALL still send the template as one text inside the system instructions, and the cache marks SHALL stay where they are. The template text SHALL be the same as before this change, except for one blank line added in the declaration of capital template between the part "פעולה 1: בירור (הכלי `set_required`)" and the part "עובדות שהוכחו סגורות".

#### Scenario: List of titles
- **WHEN** the prompt tab of the declaration of capital agent type opens
- **THEN** the template card shows one closed row per part, the first row is "פתיחה", and later rows include "מטרה", "פעולה 1: בירור (הכלי `set_required`)" and "קביעת `send_at`"

#### Scenario: Open one part
- **WHEN** the admin clicks the row "התנהלות ב-WhatsApp"
- **THEN** the text of that part is shown under the row, and the other parts stay closed

#### Scenario: Title inside a paragraph
- **WHEN** the first line of a part's file opens with a bold title and continues with text on the same line (for example "**מטרה:** להסדיר את כל השורות…")
- **THEN** the row title is "מטרה", and the open part shows the whole line

#### Scenario: Bold text that is not a title
- **WHEN** a line inside a part opens with bold text (for example "- **`not_required`** - …", or a bold line in the middle of the file)
- **THEN** no new part starts at that line: a part is one file

#### Scenario: Open all and close all
- **WHEN** the admin uses the open-all control of the template card
- **THEN** every part shows its text, and the control now offers to close all parts

#### Scenario: Copy one part
- **WHEN** the admin uses the copy control of the part "מטרה"
- **THEN** the clipboard holds the text of that part only

#### Scenario: Nothing is lost
- **WHEN** the texts of all parts of an agent type's template are joined in order with one blank line between them
- **THEN** the result equals the template text the planner sends for that agent type (before the variables are filled), character for character

#### Scenario: Variable inside a part
- **WHEN** the admin opens the part "מטרה" of the declaration of capital agent type
- **THEN** `{{tax_year}}` is shown highlighted and no year is in its place

#### Scenario: Other agent type
- **WHEN** the prompt tab of the annual report agent type opens
- **THEN** the template card shows the parts of the annual report template, including "שאלות הבירור הקבועות (מקטע INTAKE QUESTIONS AND ANSWERS, הכלי `record_answer`)"

#### Scenario: The request does not change
- **WHEN** the planner builds a request after this change
- **THEN** its system instructions are in the same blocks with the same cache marks as before; the annual report text is the same character for character, and the declaration of capital text differs only by the one added blank line

### Requirement: The screen shows the intake questions and the document types
The screen SHALL show the intake questions of the agent type with the text of each question, its key and the document types its answer decides. The screen SHALL show the document types of the agent type's catalog with the key and name of each.

Each list SHALL be shown inside the card of the input block that carries it in the request: the intake questions inside the `INTAKE QUESTIONS AND ANSWERS` block, the document types inside the `DOCUMENT TYPE REQUIREMENTS` block. The screen SHALL NOT show either list anywhere else on the prompt tab. When the planner moves one of these blocks, its list SHALL move with it, with no separate edit of the screen.

Each list SHALL be shown in the open body of its block, under a title that shows the number of its rows.

For an agent type with no intake questions the screen SHALL NOT show an intake questions list at all.

#### Scenario: Agent type with no intake questions
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** no intake questions list is shown anywhere on the prompt tab

#### Scenario: Agent type with intake questions
- **WHEN** the admin opens the INTAKE QUESTIONS AND ANSWERS block on the screen of the annual report agent type
- **THEN** its seventeen intake questions are listed under a title with the count 17, each with its text, its key and the document types it decides

#### Scenario: Document types sit in their block
- **WHEN** the admin opens the DOCUMENT TYPE REQUIREMENTS block on the screen of the annual report agent type
- **THEN** its twenty-six document types are listed under a title with the count 26, each with its name and its key

#### Scenario: Lists come before the new messages
- **WHEN** the screen of the annual report agent type opens
- **THEN** the DOCUMENT TYPE REQUIREMENTS block and the INTAKE QUESTIONS AND ANSWERS block, which hold the two lists, are both above the MESSAGE THREAD - NEW MESSAGES block
