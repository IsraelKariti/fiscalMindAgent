## ADDED Requirements

### Requirement: The template block is shown as parts
The template card SHALL show the template of the agent type as a list of parts, in the order of the template text. A new part SHALL start at every line of the template that opens with a bold title. The text before the first such line SHALL be its own part, with the Hebrew title "פתיחה". The screen SHALL call them "parts" ("חלקים"), not "blocks" and not "sections". The parts SHALL NOT be numbered.

Each part SHALL be one row that shows the title of the part as the template writes it, without the bold marks and without a closing colon. A click anywhere on the row's top SHALL open and close the text of the part; a click inside the open text SHALL NOT close it. All parts SHALL be closed when the screen loads. An open part SHALL show its text exactly as the template writes it, title line included, with the variables highlighted. Joined in order, the texts of the parts SHALL equal the full template text, with nothing added, dropped or reordered.

The template card SHALL have one control that opens all parts. When all parts are open, the same control SHALL close all parts. Each part SHALL have a copy control that copies the text of that part only.

The parts are a way to show the template only. The request the planner sends SHALL NOT change: the template stays one text inside the system instructions, and the cache marks stay where they are.

#### Scenario: List of titles
- **WHEN** the prompt tab of the declaration of capital agent type opens
- **THEN** the template card shows one closed row per part, the first row is "פתיחה", and later rows include "מטרה", "פעולה 1: בירור (הכלי `set_required`)" and "קביעת `send_at`"

#### Scenario: Open one part
- **WHEN** the admin clicks the row "התנהלות ב-WhatsApp"
- **THEN** the text of that part is shown under the row, and the other parts stay closed

#### Scenario: Title inside a paragraph
- **WHEN** a template line opens with a bold title and continues with text on the same line (for example "**מטרה:** להסדיר את כל השורות…")
- **THEN** the row title is "מטרה", and the open part shows the whole line

#### Scenario: Bold text that is not a title
- **WHEN** a template line opens with a list dash and then bold text (for example "- **`not_required`** - …")
- **THEN** no new part starts at that line

#### Scenario: Open all and close all
- **WHEN** the admin uses the open-all control of the template card
- **THEN** every part shows its text, and the control now offers to close all parts

#### Scenario: Copy one part
- **WHEN** the admin uses the copy control of the part "מטרה"
- **THEN** the clipboard holds the text of that part only

#### Scenario: Nothing is lost
- **WHEN** the texts of all parts of an agent type's template are joined in order
- **THEN** the result equals the template text of that agent type, character for character

#### Scenario: Variable inside a part
- **WHEN** the admin opens the part "מטרה" of the declaration of capital agent type
- **THEN** `{{tax_year}}` is shown highlighted and no year is in its place

#### Scenario: Other agent type
- **WHEN** the prompt tab of the annual report agent type opens
- **THEN** the template card shows the parts of the annual report template, including "שאלות הבירור הקבועות (מקטע INTAKE QUESTIONS, הכלי `record_answer`)"

#### Scenario: The request does not change
- **WHEN** the planner builds a request after this change
- **THEN** its system instructions are the same text, in the same blocks, with the same cache marks as before

## MODIFIED Requirements

### Requirement: The screen shows every block in the order it is sent
The screen SHALL show the parts of the planner's request in the order the model receives them: the tools first, then the system instructions, then the input. Every block of the system instructions and every block of the input SHALL be its own card, visually separate from the next one. The blocks SHALL NOT be numbered.

The system instructions SHALL be four blocks in this order: the prompt template of the agent type, the scheduling contract, the input-safety rule, the `send_at` calendar. Each SHALL have a title, a note saying what it is for and when its text changes, its full text, and a copy control that copies its text only. The template block SHALL show its full text as parts that open and close (see "The template block is shown as parts"); the other three blocks SHALL show their text as one text. A card that hides its text SHALL open and close on a click anywhere on its top (title and note); it SHALL NOT have a separate button for this, and a click inside the open text SHALL NOT close it. Joined in order, the block texts SHALL equal the system instructions the planner sends for this agent type, except that a value filled per client is shown as its variable. The template block SHALL be open when the screen loads. The calendar block SHALL show the calendar of the current day. The input-safety block SHALL name the platform blocks of this agent type.

Each input block SHALL show its name exactly as the request writes it (for example `REQUIRED DOCUMENTS`), what it holds, when it is sent, and how often it changes. A block this agent type never sends SHALL NOT be shown. The list SHALL follow the planner: when the planner's order changes, the screen SHALL show the new order with no separate edit of the screen.

The tools SHALL be shown in the order the request carries them: each with its name, its description as the model receives it, its parameters, and a mark on the tools that end a run.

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

#### Scenario: Block that is not always sent
- **WHEN** the admin reads the UNSENT DRAFTS block
- **THEN** it says the block is sent only when the agent has drafts that were not delivered

#### Scenario: Tools differ per agent type
- **WHEN** the screen of the annual report agent type opens
- **THEN** the tool list holds `record_answer` and does not hold `state_cost` or `state_vehicle`

#### Scenario: Ending tools
- **WHEN** the admin reads the tool list
- **THEN** `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined` and `wait` are marked as tools that end a run

#### Scenario: Copy a block
- **WHEN** the admin uses the copy control of the scheduling contract block
- **THEN** the clipboard holds the text of that block only

#### Scenario: Copy the whole template
- **WHEN** the admin uses the copy control of the template card
- **THEN** the clipboard holds the full template text, all parts together
