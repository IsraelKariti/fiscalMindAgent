# admin-agent-type-page Specification

## Purpose

Gives the admin one read-only screen per agent type that shows what the planner of that agent type sends to the model: the system instructions block by block, the input sections in order, the tools, the intake questions and the document types.

## Requirements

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
- **THEN** the template card shows the parts of the annual report template, including "שאלות הבירור הקבועות (מקטע INTAKE QUESTIONS, הכלי `record_answer`)"

#### Scenario: The request does not change
- **WHEN** the planner builds a request after this change
- **THEN** its system instructions are in the same blocks with the same cache marks as before; the annual report text is the same character for character, and the declaration of capital text differs only by the one added blank line

### Requirement: Every section of the system instructions is its own file
The fixed text of every section of the system instructions SHALL live in its own file in the backend: one file per part of an agent type's template, and one file each for the scheduling contract, the input-safety rule and the calendar rule. No file SHALL hold the text of two sections. Each section SHALL have an id that is the name of its file without the extension, written in English lower case with underscores. An id SHALL be unique among the sections of one agent type's system instructions. The id of a section SHALL NOT change when the section moves to another place in the order or when its title changes.

The order of the template parts of an agent type SHALL be written in one list per agent type. The service SHALL refuse to start when a file of that list is missing, and the tests SHALL fail when a section file exists that no list names.

The values that differ per agent type or per day (the names of the platform blocks in the input-safety rule, the dates of the calendar) SHALL still be filled in by the code; only the fixed text is in the file.

#### Scenario: One file per template part
- **WHEN** a developer looks for the part "מטרה" of the declaration of capital agent type
- **THEN** its text is the whole content of one file, and that file holds no other part

#### Scenario: Single-section blocks
- **WHEN** a developer looks for the text of the scheduling contract
- **THEN** it is the content of one file, not a string inside the code

#### Scenario: Missing file
- **WHEN** the list of an agent type names a section whose file does not exist
- **THEN** the service does not start

#### Scenario: File outside the list
- **WHEN** a section file exists in the folder of an agent type and the list of that type does not name it
- **THEN** a test fails

#### Scenario: Same id in both agent types
- **WHEN** both agent types have a part with the same role (for example the goal)
- **THEN** the part has the same id in both, and each agent type keeps its own file and its own text

### Requirement: Every section has its own address
Every section of the system instructions SHALL have its own address on the agent type screen: `#/agents/<agentType>/prompt/<sectionId>`. This holds for each part of the template and for each of the three blocks that are one section (the scheduling contract, the input-safety rule, the calendar). Opening the address SHALL show the prompt tab with that section open, scrolled into view and marked for a short time, so the admin sees which section the link meant. The other sections SHALL keep their normal starting state. A refresh, the browser's back button and a pasted link SHALL all land on the same section. The agents tab of the admin navigation SHALL stay highlighted.

Every section SHALL show a copy-link control that copies the full address of that section to the clipboard. The control SHALL be visible without opening the section, and a click on it SHALL NOT open or close the section.

An address with a section id the agent type does not have SHALL open the prompt tab in its normal starting state and SHALL say that the section was not found.

#### Scenario: Link to a template part
- **WHEN** the admin opens `#/agents/declaration_of_capital/prompt/goal`
- **THEN** the prompt tab opens, the template card is open, the part "מטרה" shows its text and is scrolled into view, and the other parts are closed

#### Scenario: Link to a single-section block
- **WHEN** the admin opens `#/agents/declaration_of_capital/prompt/scheduling_contract`
- **THEN** the prompt tab opens with the scheduling contract card open and scrolled into view

#### Scenario: Copy the link of a part
- **WHEN** the admin uses the copy-link control of the part "התנהלות ב-WhatsApp" on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/prompt/whatsapp_conduct`, and the part does not open or close

#### Scenario: Same id, other agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/prompt/goal`
- **THEN** the part "מטרה" of the annual report template is shown, with the annual report text

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a section
- **THEN** the same section is open and in view again

#### Scenario: Unknown section
- **WHEN** the admin opens `#/agents/declaration_of_capital/prompt/no_such_section`
- **THEN** the prompt tab opens in its normal starting state and a note says the section was not found

### Requirement: The screen marks where the cache marks sit
The screen SHALL show, with an icon and one line of text, each place where an Anthropic request carries a cache mark: after the last block of the system instructions, after the earlier messages, after the last stable input block, and after the new messages. The text of a mark SHALL say only that the content is saved to the cache and for how long: 5 minutes or one hour. The mark after the new messages is always 5 minutes; the other marks show the lifetime currently set for this agent type on its models tab. Each mark SHALL show its number among the marks of the request, counted in the order the request is sent, starting at 1.

#### Scenario: Lifetime of one hour
- **WHEN** the cache lifetime of this agent type is one hour
- **THEN** the marks after the calendar, the earlier messages and COLLECTION DEADLINE say one hour, and the mark after the new messages says 5 minutes

#### Scenario: Lifetime differs per agent type
- **WHEN** the cache lifetime is one hour for the capital declaration agent and 5 minutes for the annual report agent
- **THEN** the marks on the annual report screen all say 5 minutes

#### Scenario: Four marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** a cache mark is shown after the calendar, after MESSAGE THREAD - EARLIER MESSAGES, after COLLECTION DEADLINE and after MESSAGE THREAD - NEW MESSAGES, and after no other block

#### Scenario: Numbered marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** the mark after the calendar shows 1, the mark after MESSAGE THREAD - EARLIER MESSAGES shows 2, the mark after COLLECTION DEADLINE shows 3 and the mark after MESSAGE THREAD - NEW MESSAGES shows 4

### Requirement: The screen has a variables area
The screen SHALL have an area named "משתנים" that lists every value the instructions keep as a variable, filled per client at call time, each with its meaning. The variables SHALL be highlighted where they appear in a block's text.

#### Scenario: Tax year
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the variables area lists `{{tax_year}}` with its meaning, and the template text shows `{{tax_year}}` highlighted and no year in its place

### Requirement: The screen shows the intake questions and the document types
The screen SHALL show the intake questions of the agent type with the text of each question and the document types its answer decides. For an agent type with no intake questions the screen SHALL NOT show an intake questions area at all. The screen SHALL show the document types of the agent type's catalog with the key and name of each.

#### Scenario: Agent type with no intake questions
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** no intake questions area is shown

#### Scenario: Agent type with intake questions
- **WHEN** the screen of the annual report agent type opens
- **THEN** its seven intake questions are listed

### Requirement: The screen is in Hebrew, right to left, and uses the screen width
Every text of the screen SHALL be in Hebrew and read right to left, except the block names, tool names and keys, and the texts the model itself receives (a tool description is shown as written). The screen SHALL call the parts "blocks", not "sections". On a laptop screen the content SHALL use the whole width with slim side margins; on a large monitor the content SHALL stop at a maximum width and keep side margins.

#### Scenario: Laptop
- **WHEN** the screen is opened in a window 1440 pixels wide
- **THEN** the side margins are 24 pixels

#### Scenario: Large monitor
- **WHEN** the screen is opened in a window 1920 pixels wide
- **THEN** the content is 1600 pixels wide and centered

#### Scenario: Notes in Hebrew
- **WHEN** the admin reads what an input block holds and when it is sent
- **THEN** both texts are in Hebrew

### Requirement: The screen is read-only and admin-only
The prompt tab SHALL NOT offer any control that changes the agent type or its prompt. The only controls on the screen that change something SHALL be the model pickers and the cache lifetime picker on the models tab. The data of the screen SHALL be served to admins only, and only admins SHALL save a change. A request for an agent type the platform does not know SHALL be answered as not found, for reading and for saving alike.

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the data or the models of an agent type, or tries to save a model
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the data or the models of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: Prompt tab has no edit control
- **WHEN** an admin opens the prompt tab
- **THEN** no block, tool, question or document type can be changed there

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show tabs: a "prompt" tab and a "models" tab. The prompt tab SHALL hold everything the screen showed before this change (variables, tools, system blocks, input blocks, cache marks, intake questions, document types). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on both.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Open the models tab
- **WHEN** the admin clicks the models tab on the screen of the annual report agent
- **THEN** the model pickers of the annual report agent are shown, the prompt blocks are not, and the address is `#/agents/annual_report_assistant/models`

#### Scenario: Refresh on the models tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/models`
- **THEN** the screen of the annual report agent opens again on the models tab

#### Scenario: Header on both tabs
- **WHEN** the admin switches between the tabs
- **THEN** the header of the agent type (name, id, description) stays in place
