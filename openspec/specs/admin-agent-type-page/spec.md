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
- **THEN** the tool list holds the seventeen tools of the capability `annual-report-planner-tools` and no tool for a cost or a vehicle

#### Scenario: One card per tool
- **WHEN** the admin opens the declaration of capital agent type and clicks the top of the `set_required` card
- **THEN** that card shows the description and the parameters of `set_required`, and the other tool cards stay closed

#### Scenario: Ending tools
- **WHEN** the admin reads the tool cards without opening them
- **THEN** `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined` and `wait` are marked as tools that end a run, and on the annual report agent type the five ending tools of the capability `annual-report-planner-tools` are

#### Scenario: Copy a block
- **WHEN** the admin uses the copy control of the scheduling contract block
- **THEN** the clipboard holds the text of that block only

#### Scenario: Copy the whole template
- **WHEN** the admin uses the copy control of the template card
- **THEN** the clipboard holds the full template text, all parts together

### Requirement: The template block is shown as parts
The template card SHALL show the template of the agent type as a list of parts, in the order of the template text. Each part SHALL be the content of one section file of the agent type (see "Every section of the system instructions is its own file"). The first part, which has no title, SHALL be shown with the Hebrew title "פתיחה". The screen SHALL call them "parts" ("חלקים"), not "blocks" and not "sections". The parts SHALL NOT be numbered.

Each part SHALL be one row that shows the short title of the part. The short title SHALL be the bold title that opens the first line of its file, without the bold marks and without a closing colon, cut before the first " (" (a space and an opening bracket) and before the first " - " (a space, a hyphen, a space), whichever comes first. So a note in brackets (the tools of the part, the input block it speaks of) and a subtitle after a dash SHALL NOT be in the row title. A name in backticks that is part of the title itself (for example "קביעת `send_at`") SHALL stay. Two parts of one agent type SHALL NOT have the same short title. The text of the part SHALL NOT change: the file keeps its full title. A click anywhere on the row's top SHALL open and close the text of the part; a click inside the open text SHALL NOT close it. All parts SHALL be closed when the screen loads, except a part the address names (see "Every section has its own address"). An open part SHALL show its text exactly as its file writes it, title line included, with the variables highlighted. Joined in order with one blank line between two parts, the texts of the parts SHALL equal the full template text, with nothing else added, dropped or reordered.

The template card SHALL have one control that opens all parts. When all parts are open, the same control SHALL close all parts. Each part SHALL have a copy control that copies the text of that part only.

The planner SHALL still send the template as one text inside the system instructions, and the cache marks SHALL stay where they are. The template text SHALL be the same as before this change, except for one blank line added in the declaration of capital template between the part "פעולה 1: בירור (הכלי `set_required`)" and the part "עובדות שהוכחו סגורות".

#### Scenario: List of titles
- **WHEN** the prompt tab of the declaration of capital agent type opens
- **THEN** the template card shows one closed row per part, the first row is "פתיחה", and later rows include "מטרה", "פעולה 1: בירור" and "קביעת `send_at`"

#### Scenario: Open one part
- **WHEN** the admin clicks the row "התנהלות ב-WhatsApp"
- **THEN** the text of that part is shown under the row, and the other parts stay closed

#### Scenario: Title inside a paragraph
- **WHEN** the first line of a part's file opens with a bold title and continues with text on the same line (for example "**מטרה:** להסדיר את כל השורות…")
- **THEN** the row title is "מטרה", and the open part shows the whole line

#### Scenario: Title with the tools in brackets
- **WHEN** the first line of a part's file is "**פעולה 2ג: תזכורות (הכלים `create_future_reminder`, `remove_future_reminder`, `stop_weekly_reminders`)**"
- **THEN** the row title is "פעולה 2ג: תזכורות", it names no tool, and the open part shows the whole line with the three tools

#### Scenario: Title with a subtitle after a dash
- **WHEN** the first line of a part's file opens with "**רקע מקצועי - הדוח השנתי ליחיד (טופס 1301):**"
- **THEN** the row title is "רקע מקצועי"

#### Scenario: Hyphen inside a word
- **WHEN** the title of a part is "התנהלות ב-WhatsApp"
- **THEN** the row title is "התנהלות ב-WhatsApp": a hyphen with no space on both sides does not cut the title

#### Scenario: Every row title fits one line
- **WHEN** the prompt tab of the annual report agent type opens on a 13-inch laptop
- **THEN** every row of the template card shows its title on one line, and no row shows a tool name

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
- **THEN** the template card shows the parts of the annual report template, including "השאלון הקבוע"

#### Scenario: The request does not change
- **WHEN** the planner builds a request after this change
- **THEN** its system instructions are in the same blocks with the same cache marks as before; the annual report text is the same character for character, and the declaration of capital text differs only by the one added blank line

### Requirement: The blocks of the system instructions have plain names
Each of the four blocks of the system instructions SHALL be shown under a Hebrew name that says what the block does, in words a person who does not know the code understands. The names SHALL be the same for every agent type:

- the prompt template of the agent type: "הוראות העבודה של הסוכן";
- the scheduling contract: "איך כל ריצה מסתיימת";
- the input-safety rule: "הגנה מפני הוראות שמגיעות מהלקוח";
- the calendar: "לוח התאריכים לשבועות הקרובים".

The name SHALL NOT use the words "תבנית" or "חוזה". The code name of the block (`template`, `scheduling_contract`, `input_safety`, `calendar`) SHALL still be shown beside the name. The note of a block SHALL name another block by its new name. The variables tab SHALL show a block under the same name as the prompt tab.

#### Scenario: Names of the four blocks
- **WHEN** the prompt tab of an agent type opens
- **THEN** the four cards of the system instructions are named "הוראות העבודה של הסוכן", "איך כל ריצה מסתיימת", "הגנה מפני הוראות שמגיעות מהלקוח" and "לוח התאריכים לשבועות הקרובים", in this order, each with its code name beside it

#### Scenario: A note that names another block
- **WHEN** the admin reads the note of the block "איך כל ריצה מסתיימת"
- **THEN** the note speaks of "הוראות העבודה" and not of "התבנית"

#### Scenario: Same name on the variables tab
- **WHEN** the variables tab lists a place that is a block of the system instructions and not a part of the template
- **THEN** the place is shown under the name the prompt tab gives that block, and a place that is a part of the template is shown under its short title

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
Under the header of the agent type, the screen SHALL show nine tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים"), a "tools" tab ("כלים"), a "documents" tab ("מסמכים"), a "stages" tab ("שלבים"), a "code checks" tab ("בדיקות קוד על תשובות"), a "judge" tab ("בדיקות שופט על הודעות"), a "functions" tab ("פונקציות") and a "models" tab ("מודלים"). A tab that another capability adds for some agent types (the WhatsApp forms tab) SHALL come after these nine. The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The tools tab SHALL hold one card per tool of the planner (see "The screen has a tools tab"). The documents tab SHALL hold one card per document type (see "The screen has a documents tab"). The stages tab SHALL hold one card per LLM stage of the agent type (see "The screen has a stages tab"). The code checks tab SHALL hold one card per code check of a model answer (see "The screen has a code checks tab"). The judge tab SHALL hold the judge mode and one card per judgment of the message judge (see "The screen has a judge tab"). The functions tab SHALL hold one card per function that builds the value of a stage variable (see "The screen has a functions tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab, `#/agents/<agentType>/tools` opens the tools tab, `#/agents/<agentType>/documents` opens the documents tab, `#/agents/<agentType>/stages` opens the stages tab, `#/agents/<agentType>/checks` opens the code checks tab, `#/agents/<agentType>/judge` opens the judge tab, `#/agents/<agentType>/functions` opens the functions tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all of them. All the tabs of an agent type SHALL fit in one row in a window 1440 pixels wide.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the tabs are "פרומפט", "משתנים", "כלים", "מסמכים", "שלבים", "בדיקות קוד על תשובות", "בדיקות שופט על הודעות", "פונקציות" and "מודלים", in this order

#### Scenario: Agent type with a forms tab
- **WHEN** the screen of the annual report agent type opens in a window 1440 pixels wide
- **THEN** the first nine tabs are "פרומפט", "משתנים", "כלים", "מסמכים", "שלבים", "בדיקות קוד על תשובות", "בדיקות שופט על הודעות", "פונקציות" and "מודלים", the forms tab comes after them, and the ten tabs are in one row

#### Scenario: Open the variables tab
- **WHEN** the admin clicks the variables tab on the screen of the declaration of capital agent
- **THEN** the variable cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/variables`

#### Scenario: Refresh on the variables tab
- **WHEN** the admin refreshes the browser on `#/agents/declaration_of_capital/variables`
- **THEN** the screen of the declaration of capital agent opens again on the variables tab

#### Scenario: Prompt tab starts with the tools
- **WHEN** the admin opens the prompt tab of an agent type
- **THEN** no list of variables is shown on it, and the first group is the tools

#### Scenario: Open the tools tab
- **WHEN** the admin clicks the tools tab on the screen of the declaration of capital agent
- **THEN** the tool cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/tools`

#### Scenario: Refresh on the tools tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/tools`
- **THEN** the screen of the annual report agent opens again on the tools tab

#### Scenario: Open the documents tab
- **WHEN** the admin clicks the documents tab on the screen of the declaration of capital agent
- **THEN** the document type cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/documents`

#### Scenario: Refresh on the documents tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/documents`
- **THEN** the screen of the annual report agent opens again on the documents tab

#### Scenario: Open the stages tab
- **WHEN** the admin clicks the stages tab on the screen of the declaration of capital agent
- **THEN** the stage cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/stages`

#### Scenario: Refresh on the stages tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/stages`
- **THEN** the screen of the annual report agent opens again on the stages tab

#### Scenario: Open the code checks tab
- **WHEN** the admin clicks the code checks tab on the screen of the declaration of capital agent
- **THEN** the groups of checks are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/checks`

#### Scenario: Refresh on the code checks tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/checks`
- **THEN** the screen of the annual report agent opens again on the code checks tab

#### Scenario: Open the judge tab
- **WHEN** the admin clicks the judge tab on the screen of the declaration of capital agent
- **THEN** the judge mode and the judgment cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/judge`

#### Scenario: Refresh on the judge tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/judge`
- **THEN** the screen of the annual report agent opens again on the judge tab

#### Scenario: Open the functions tab
- **WHEN** the admin clicks the functions tab on the screen of the declaration of capital agent
- **THEN** the function cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/functions`

#### Scenario: Refresh on the functions tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/functions`
- **THEN** the screen of the annual report agent opens again on the functions tab

#### Scenario: Open the models tab
- **WHEN** the admin clicks the models tab on the screen of the annual report agent
- **THEN** the model pickers of the annual report agent are shown, the prompt blocks are not, and the address is `#/agents/annual_report_assistant/models`

#### Scenario: Refresh on the models tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/models`
- **THEN** the screen of the annual report agent opens again on the models tab

#### Scenario: Header on both tabs
- **WHEN** the admin switches between the tabs
- **THEN** the header of the agent type (name, id, description) stays in place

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

### Requirement: The screen has a documents tab
The screen SHALL have a tab named "מסמכים" that shows what the models are told about each document type of the agent type. The tab SHALL show one card per document type of the agent type's catalog, in the order of the catalog, each card visually separate from the next one. After the cards of the catalog the tab SHALL show one more card: the shared instructions (see "The shared instructions are one card"). The cards SHALL NOT be numbered. A document type of another agent type SHALL NOT be shown.

Every card SHALL have the same build as a block card of the prompt tab: a top that shows the Hebrew name of the document type and, beside it, its key as the code and the database write it (for example `mortgage_balance`), and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

Under its opening note the tab SHALL explain, once, every `{{name}}` variable that the texts of this tab use (the instructions and the catalog texts): the variable as the text writes it, highlighted the same way as in the text, and its meaning in Hebrew. A variable no text of this tab uses SHALL NOT be listed.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a document type or one of its texts. The data of the tab SHALL be served to admins only. A request for the document types of an agent type the platform does not know SHALL be answered as not found.

The tab SHALL take its content from the same catalog and the same instruction texts the code uses when it checks a file, so a change of a text is on the tab with no separate edit of the screen.

#### Scenario: One card per type
- **WHEN** the admin opens the documents tab of the declaration of capital agent type
- **THEN** the tab shows one closed card for each document type of the capital declaration catalog, in catalog order, the card of the mortgage type shows "משכנתא" and `mortgage_balance`, and no card shows a number

#### Scenario: Other agent type
- **WHEN** the admin opens the documents tab of the annual report agent type
- **THEN** the cards are the document types of the annual report catalog, and no card of a capital declaration type is shown

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of the mortgage type
- **THEN** that card shows its body, and the other cards stay closed

#### Scenario: Variables are explained once
- **WHEN** the admin opens the documents tab of the declaration of capital agent type
- **THEN** the top of the tab lists `{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}` and `{{tax_year}}`, each with its meaning in Hebrew

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the document types of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the document types of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the documents tab
- **THEN** nothing on the card can be changed

### Requirement: A document type card shows every text of the type
The open body of a document type card SHALL show, in this order, each under a Hebrew label:

- the name of the list item of this type and the description of the type, as the catalog writes them, with a variable shown highlighted and not filled;
- the guidance for recognising a file of this type, when the catalog has one for the type;
- the papers of the type, when the type has papers: one row per paper, in catalog order, with the name of the paper, its key, and its own guidance when it has one;
- the instructions of the file check: the full system instructions the `file_content_extraction` call sends for this type, as the code writes them, with the variables highlighted and no value in their place, and a copy control that copies that text only;
- the fields the type reads beside the common ones: one row per field, in the order of the answer, with its Hebrew label, its key, its kind (text, number, date or year, said in Hebrew), whether a missing value fails the check, and the lowest allowed value when the field has one.

A part the type does not have (no recognition guidance, no papers, no fields of its own) SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for it. The rows of papers and of fields SHALL use the same row style as the section rows of the prompt tab.

The instructions SHALL be shown whole. The screen SHALL NOT shorten, summarise or reorder them.

#### Scenario: Mortgage card
- **WHEN** the admin opens the card of the mortgage type on the declaration of capital screen
- **THEN** the card shows the item name with `{{tax_year}}` highlighted, the description, the recognition guidance, the full instructions of the file check with `{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}` and `{{tax_year}}` highlighted, and two field rows: "מספר הלוואה/תיק" (`loan_number`, text, not required) and "יתרת קרן ליום 31.12" (`principal_balance`, number, required, lowest value 0)

#### Scenario: The text is the text the code sends
- **WHEN** the instructions shown on the card of a type are filled with the name, the description, the paper and the tax year of a list item of that type
- **THEN** the result equals the system instructions the `file_content_extraction` call sends for that list item, character for character

#### Scenario: Type with papers
- **WHEN** the admin opens the card of the real estate type
- **THEN** the card lists its papers in catalog order, including "חוזה רכישה" (`purchase_contract`) and "נספח תשלומים" (`payments_appendix`), each with its own guidance

#### Scenario: Type with no papers
- **WHEN** the admin opens the card of the mortgage type
- **THEN** the card shows no papers area

#### Scenario: Copy the instructions
- **WHEN** the admin uses the copy control of the instructions on the mortgage card
- **THEN** the clipboard holds the instructions of the mortgage type only, with the variables as written

### Requirement: The shared instructions are one card
The tab SHALL show the shared instructions of the file check as one card, after the cards of the catalog, on every agent type: the instructions the `file_content_extraction` call sends for a list item with no catalog type and for a document type that has no instructions of its own. The card SHALL be named in Hebrew, SHALL show the key `generic`, and SHALL say in Hebrew when these instructions are used. Its open body SHALL show the full instructions the same way a document type card does, with a copy control.

The card of a document type that has no instructions of its own SHALL NOT show a copy of the shared instructions. In their place it SHALL say in Hebrew that the type uses the shared instructions and SHALL show a link that opens the shared instructions card. Such a card SHALL still show its catalog texts.

#### Scenario: Shared card on the capital declaration
- **WHEN** the admin scrolls to the end of the documents tab of the declaration of capital agent type
- **THEN** the last card is the shared instructions, with the key `generic`

#### Scenario: Annual report type
- **WHEN** the admin opens the card of an annual report document type (for example `ar_family_status`)
- **THEN** the card shows the item name, the description and the recognition guidance of that type, says that the type uses the shared instructions, and shows no instructions text of its own

#### Scenario: Link to the shared instructions
- **WHEN** the admin clicks the link to the shared instructions on the card of an annual report type
- **THEN** the address is `#/agents/annual_report_assistant/documents/generic` and the shared instructions card is open and in view

### Requirement: Every document type card has its own address
Every card of the documents tab SHALL have its own address: `#/agents/<agentType>/documents/<typeKey>`, where `<typeKey>` is the key of the document type, and `generic` for the shared instructions card. Opening the address SHALL show the documents tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a key that is not a document type of this agent type SHALL open the documents tab with every card closed and SHALL say that the document type was not found.

#### Scenario: Link to a document type
- **WHEN** the admin opens `#/agents/declaration_of_capital/documents/mortgage_balance`
- **THEN** the documents tab opens, the mortgage card is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the bank balance card on the declaration of capital screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/declaration_of_capital/documents/bank_balance`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a document type card
- **THEN** the same card is open and in view again

#### Scenario: Key of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/documents/mortgage_balance`
- **THEN** the documents tab of the annual report agent opens with every card closed, and a note says the document type was not found

### Requirement: The screen has a stages tab
The screen SHALL have a tab named "שלבים" that shows every kind of request the agent type sends to a model (its LLM stages). The tab SHALL show one card per stage the agent type runs, each card visually separate from the next one. A stage the agent type never runs SHALL NOT be shown. The cards SHALL be in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `page_orientation`, `file_splitting`, `file_classification`, `file_content_extraction`. The cards SHALL NOT be numbered.

Every card SHALL have the same build as a block card of the prompt tab: a top that shows the Hebrew name of the stage, beside it its key as the code and the database write it, and under them one line in Hebrew that says what the stage does; and a body that is hidden until the card is opened. The Hebrew names SHALL be:

- `injection_detection_llm`: "בדיקת אבטחה לטקסט ולקבצים";
- `questionnaire_schema_mapping`: "מיפוי השאלון לרשימת המסמכים";
- `planner`: "מתכנן השיחה";
- `page_orientation`: "זיהוי כיוון העמודים הסרוקים";
- `file_splitting`: "פיצול קובץ לכמה מסמכים";
- `file_classification`: "זיהוי סוג הקובץ";
- `file_content_extraction`: "בדיקת תוכן הקובץ".

A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a stage, one of its texts or its model. The data of the tab SHALL be served to admins only. A request for the stages of an agent type the platform does not know SHALL be answered as not found.

The tab SHALL take its content from the same texts, answer forms and settings the code uses when it sends the request of a stage, so a change of one of them is on the tab with no separate edit of the screen.

#### Scenario: Cards of the declaration of capital
- **WHEN** the admin opens the stages tab of the declaration of capital agent type
- **THEN** the tab shows seven closed cards in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `page_orientation`, `file_splitting`, `file_classification`, `file_content_extraction`, and no card shows a number

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens the stages tab of the annual report agent type
- **THEN** the tab shows six cards and no card of `questionnaire_schema_mapping`

#### Scenario: Top of a card
- **WHEN** the admin reads the closed card of the file classification stage
- **THEN** it shows "זיהוי סוג הקובץ", the key `file_classification` and one line in Hebrew that says what the stage does

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of the file splitting stage
- **THEN** that card shows its body, and the other cards stay closed

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the stages of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the stages of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the stages tab
- **THEN** nothing on the card can be changed

### Requirement: A stage card shows what the stage sends
The open body of a stage card SHALL show, in this order, each under a Hebrew label:

- when the stage runs, in Hebrew;
- the code check that checks the answer of the stage, by its key (for example `validate_classification`), and the temperature of the stage. The key SHALL be a link that opens the group of this stage on the code checks tab of this agent type: `#/agents/<agentType>/checks/<stageKey>`;
- the model the stage runs on now for this agent type and its backup model, each with its provider, or a Hebrew "none" when the stage has no backup, and a link that opens the models tab of this agent type;
- the instructions of the stage: the full system instructions the stage sends for this agent type, as the code writes them, with the variables highlighted and no value in their place, and a copy control that copies that text only;
- the variables these instructions use: each variable as the text writes it, highlighted the same way as in the text, with its meaning in Hebrew, where its value comes from (see "A stage variable shows where its value comes from") and an example of its value (see "A stage variable shows an example value");
- the build of the user message: its parts in the order they are sent, where a text part is shown as the code writes it and a part that is the file itself is shown as a Hebrew mark and not as text;
- the answer the model must give: one row per field with its name, its kind, whether it is required and its description, with a way to see the answer form as raw JSON.

A stage that has more than one instructions text (the `injection_detection_llm` stage: one text for a text, one text for a file) SHALL show each text under its own Hebrew title that says which input it is for, each with its own copy control and, when the stage has one user message build per text, with that build. The `file_content_extraction` stage has one instructions text per document type: its card SHALL show the text of one chosen document type at a time (see "The file check card shows the instructions of a chosen document type").

The instructions SHALL be the ones of this agent type. A fixed text that differs per agent type (the tax year rule inside the instructions of the `file_classification` stage) SHALL be shown with the wording of this agent type, in its place in the text, and SHALL NOT be shown as a variable. A value that differs per client, per file or per request SHALL be shown as its variable.

The instructions SHALL be shown whole. The screen SHALL NOT shorten, summarise or reorder them. A variable the instructions of a card do not use SHALL NOT be listed on that card. A part a stage does not have SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for it, except the backup model.

#### Scenario: File splitting card
- **WHEN** the admin opens the card of the file splitting stage on the declaration of capital screen
- **THEN** the card shows when the stage runs, the code check `validate_file_split`, the model and the backup model of this agent type, the full instructions with `{{page_count}}` highlighted, the meaning of `{{page_count}}` in Hebrew with where its value comes from and an example, the build of the user message (the file itself, then the line with the file name) and the fields of the answer

#### Scenario: Link to the code checks
- **WHEN** the admin clicks `validate_file_split` on the card of the file splitting stage on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/checks/file_splitting`, the code checks tab is shown, and the file splitting group is open and in view

#### Scenario: Two instructions texts
- **WHEN** the admin opens the card of the `injection_detection_llm` stage
- **THEN** the card shows two instructions texts, one titled for a text and one titled for a file, each with its own copy control and its own build of the user message

#### Scenario: Wording of the agent type
- **WHEN** the admin opens the card of the file classification stage on the annual report screen
- **THEN** the instructions hold the annual report sentence about the tax year of the report, hold no sentence about the 31.12 date of the declaration of capital, and show no `{{year_context}}` variable

#### Scenario: The text is the text the code sends
- **WHEN** the instructions shown on the file classification card of an agent type are filled with the list items, the document types and the tax year of a client of that agent type
- **THEN** the result equals the system instructions the `file_classification` call sends for that client, character for character

#### Scenario: Models of this agent type
- **WHEN** the planner runs on a GPT model for the declaration of capital agent and on a Claude model with a Gemini backup for the annual report agent
- **THEN** the planner card on the annual report screen shows the Claude model and the Gemini backup, each with its provider, and shows no GPT model

#### Scenario: No backup
- **WHEN** a stage has no backup model for this agent type
- **THEN** its card says "none" in Hebrew in place of the backup model

#### Scenario: Link to the models tab
- **WHEN** the admin clicks the link beside the models on a stage card of the annual report screen
- **THEN** the address is `#/agents/annual_report_assistant/models`

#### Scenario: Variables of one card only
- **WHEN** the admin opens the card of the questionnaire mapping stage
- **THEN** the card lists `{{tax_year}}`, `{{catalog}}` and `{{token}}`, each with its meaning in Hebrew, and does not list `{{page_count}}`

#### Scenario: Copy the instructions
- **WHEN** the admin uses the copy control of the instructions on the file splitting card
- **THEN** the clipboard holds the instructions of the file splitting stage only, with the variables as written

### Requirement: A stage whose instructions are on another tab links to that tab
The card of the `planner` stage SHALL NOT show a copy of its instructions, because the prompt tab of the screen already shows them whole with the tools and the input. In their place the card SHALL say in Hebrew where they are and SHALL show a link that opens the prompt tab of this agent type: `#/agents/<agentType>`. The card SHALL still show when the stage runs, its code check, its temperature and its models. It SHALL NOT show a list of variables, a build of the user message or an answer area.

No other stage card SHALL put a link in the place of its instructions. The `file_content_extraction` card SHALL show its instructions itself (see "The file check card shows the instructions of a chosen document type"). Beside them it SHALL show a link to the card of the chosen document type on the documents tab, where the catalog texts of that type are: `#/agents/<agentType>/documents/<typeKey>`.

#### Scenario: Planner card
- **WHEN** the admin opens the planner card on the declaration of capital screen
- **THEN** the card shows when the stage runs, the code check `validate_message` and its models, says that the instructions and the tools are on the prompt tab, and shows no instructions text

#### Scenario: Link to the prompt tab
- **WHEN** the admin clicks the link on the planner card of the annual report screen
- **THEN** the address is `#/agents/annual_report_assistant` and the prompt tab is shown

#### Scenario: File check card
- **WHEN** the admin opens the card of the `file_content_extraction` stage
- **THEN** the card shows the code check `verify_extraction`, its models and the full instructions of the chosen document type, and shows no sentence that says the instructions are on another tab

#### Scenario: Link to the documents tab
- **WHEN** the mortgage type is chosen on the `file_content_extraction` card of the declaration of capital screen and the admin clicks the link to the document type
- **THEN** the address is `#/agents/declaration_of_capital/documents/mortgage_balance` and the mortgage card of the documents tab is open and in view

### Requirement: Every stage card has its own address
Every card of the stages tab SHALL have its own address: `#/agents/<agentType>/stages/<stageKey>`, where `<stageKey>` is the key of the stage. Opening the address SHALL show the stages tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a key that is not a stage of this agent type SHALL open the stages tab with every card closed and SHALL say that the stage was not found.

#### Scenario: Link to a stage
- **WHEN** the admin opens `#/agents/declaration_of_capital/stages/file_classification`
- **THEN** the stages tab opens, the file classification card is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the file splitting card on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/stages/file_splitting`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a stage card
- **THEN** the same card is open and in view again

#### Scenario: Stage of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/stages/questionnaire_schema_mapping`
- **THEN** the stages tab of the annual report agent opens with every card closed, and a note says the stage was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a stage card and clicks the models tab
- **THEN** the address is `#/agents/<agentType>/models`, with no stage key in it

### Requirement: A stage variable shows where its value comes from
On a stage card every variable SHALL be its own small card inside the variables area, visually separate from the next one and not numbered. Beside the variable and its meaning the card SHALL say in one Hebrew line where the value comes from: a value the code passes as it is (for example the tax year of the client, the number of pages of the file, the name of the list item) or a value a function builds.

When a function builds the value, the card SHALL also show the name of the function, as the code writes it. The name SHALL be a link that opens the card of that function on the functions tab of this agent type (see "Every function card has its own address"). The variable card SHALL NOT show the code of the function or the list of what it reads: those are on the function card.

A variable whose value no function builds SHALL NOT show a function name, and SHALL NOT show an empty area in its place.

#### Scenario: Variable that a function builds
- **WHEN** the admin opens the card of the questionnaire mapping stage on the declaration of capital screen
- **THEN** the card of `{{catalog}}` shows its meaning, a Hebrew line that says a function builds the value, and the function name `catalogLines` as a link

#### Scenario: Link to the function
- **WHEN** the admin clicks `catalogLines` on the card of `{{catalog}}` on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/functions/catalogLines`, the functions tab is shown, and the card of `catalogLines` is open and in view

#### Scenario: Variable that is passed as it is
- **WHEN** the admin opens the card of the file splitting stage
- **THEN** the card of `{{page_count}}` says in Hebrew that the code reads the number of pages from the file, and shows no function name

#### Scenario: No code on the stage card
- **WHEN** the admin opens any stage card
- **THEN** no variable card shows the code of a function

### Requirement: A stage variable shows an example value
The card of every variable on the stages tab SHALL show an example of its value, in a block that is closed at first and opens on a click, with a copy control. For a variable a function builds, the example SHALL be what that same function returns for example input of this agent type: the catalog of the agent type, the last tax year that ended, and the first document list of a new client (one list item per document type of the catalog, with the name and the description of the catalog). For a variable the code passes as it is, the example SHALL be one plain value of the right kind. An example SHALL NOT be written by hand as a copy of a text: a change of a catalog text or of a function SHALL change the example with no separate edit.

The variables area SHALL say once, in Hebrew, what the examples were built from, with the tax year that was used. The example of a random value SHALL be marked in Hebrew as changing on every request. A variable whose value is empty for the shown text (the paper of a document type that has no papers) SHALL say in Hebrew that the value is empty, and SHALL NOT show an empty block.

The examples SHALL be built from the code and the catalog only. Building them SHALL NOT read a client, SHALL NOT send a request to a model and SHALL NOT write anything.

#### Scenario: Example of the catalog variable
- **WHEN** the admin opens the example of `{{catalog}}` on the questionnaire mapping card of the declaration of capital screen
- **THEN** the block shows one line per document type of the capital declaration catalog, each line starts with the key of the type, the line of the mortgage type holds the item name and the description of the mortgage type with the example tax year in place of `{{tax_year}}`

#### Scenario: Examples fill the whole text
- **WHEN** the instructions shown on the file classification card are filled with the example values shown on that card
- **THEN** no `{{name}}` variable is left in the result

#### Scenario: Other agent type
- **WHEN** the admin opens the example of `{{document_types}}` on the file classification card of the annual report screen
- **THEN** the block lists the document types of the annual report catalog and no capital declaration type

#### Scenario: What the examples were built from
- **WHEN** the admin opens any stage card that has variables
- **THEN** the variables area says in Hebrew that the examples are for a new client and names the tax year of the examples

#### Scenario: Empty value
- **WHEN** the mortgage type is chosen on the `file_content_extraction` card
- **THEN** the card of `{{paper_context}}` says in Hebrew that the value is empty for this document type

### Requirement: The file check card shows the instructions of a chosen document type
The card of the `file_content_extraction` stage SHALL show a document type picker under a Hebrew label. The picker SHALL list every document type of the agent type's catalog, in the order of the catalog, by its Hebrew name with its key, and after them the shared instructions. The first document type of the catalog SHALL be chosen when the card opens. The choice SHALL NOT be part of the address: after a refresh the first document type is chosen again.

For the chosen document type the card SHALL show the same parts as every stage card: the full instructions the `file_content_extraction` call sends for a list item of that type, with the variables highlighted and a copy control; the variables of that text, each with its meaning, where its value comes from and an example for that type; the build of the user message; and the answer form of that type, with the fields the type reads beside the common ones. A change of the choice SHALL change these parts and nothing else on the card, and SHALL NOT close the card.

For a document type that has no instructions of its own, the card SHALL show the shared instructions and SHALL say in Hebrew that this type uses the shared instructions. The examples SHALL still be those of the chosen type.

#### Scenario: Mortgage is chosen
- **WHEN** the admin chooses the mortgage type on the `file_content_extraction` card of the declaration of capital screen
- **THEN** the card shows the full instructions of the mortgage type with `{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}` and `{{tax_year}}` highlighted, the example of `{{expected_name}}` is the item name of the mortgage type with the example tax year, and the answer form holds `loan_number` and `principal_balance`

#### Scenario: The text is the text the code sends
- **WHEN** the instructions shown for the chosen document type are filled with the name, the description, the paper and the tax year of a list item of that type
- **THEN** the result equals the system instructions the `file_content_extraction` call sends for that list item, character for character

#### Scenario: First type at open
- **WHEN** the admin opens the `file_content_extraction` card
- **THEN** the picker shows the first document type of the agent type's catalog, and the instructions of that type are shown

#### Scenario: Annual report type
- **WHEN** the admin chooses an annual report document type (for example `ar_form_106`) on the annual report screen
- **THEN** the card shows the shared instructions, says that this type uses the shared instructions, and the example of `{{expected_name}}` is the item name of that annual report type

#### Scenario: Shared instructions
- **WHEN** the admin chooses the shared instructions in the picker
- **THEN** the card shows the instructions the call sends for a list item with no catalog type

#### Scenario: Copy the instructions
- **WHEN** the mortgage type is chosen and the admin uses the copy control of the instructions
- **THEN** the clipboard holds the instructions of the mortgage type only, with the variables as written

### Requirement: A catalog text names who reads it
On a document type card of the documents tab, the item name, the description, the recognition guidance and the papers area SHALL each show, under the text, one line under a Hebrew label that names everything that reads that text:

- every stage of this agent type that gets the text from the catalog: the Hebrew name of the stage and, beside it, the variable or the input section that carries the text (for example `{{catalog}}`, or the input section "DOCUMENT TYPE REQUIREMENTS" of the planner). The name SHALL be a link that opens the card of that stage on the stages tab;
- every code step that copies the text into a list item with no model, named in Hebrew (the first document list of a new client; a document that was downloaded from a website);
- a Hebrew note that the file check instructions of this type hold a fixed copy of the text, when the instructions of this type hold the whole text. The note SHALL be decided from the instructions themselves, per document type, and SHALL NOT be written by hand.

A stage the agent type does not run SHALL NOT be named. The line of a stage reader SHALL come from the same reads list the functions tab shows for the function of that variable, so the two tabs cannot say different things. A text nothing reads SHALL say so in Hebrew.

#### Scenario: Item name of the mortgage type
- **WHEN** the admin opens the mortgage card on the documents tab of the declaration of capital screen
- **THEN** the line under the item name names the questionnaire mapping stage with `{{catalog}}`, the file classification stage with `{{document_types}}`, and the two code steps, and does not name the `file_content_extraction` stage as a reader of the catalog

#### Scenario: Description of the mortgage type
- **WHEN** the admin reads the line under the description on the mortgage card
- **THEN** it names the questionnaire mapping stage with `{{catalog}}`, the file classification stage with `{{documents}}`, the planner with its input section, the two code steps, and the note that the file check instructions of this type hold a fixed copy of the description

#### Scenario: Recognition guidance
- **WHEN** the admin reads the line under the recognition guidance on the mortgage card
- **THEN** it names the file classification stage with `{{documents}}` only

#### Scenario: Link to the stage
- **WHEN** the admin clicks the name of the questionnaire mapping stage in a readers line on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/stages/questionnaire_schema_mapping` and that stage card is open and in view

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens a document type card on the annual report screen
- **THEN** no readers line names the questionnaire mapping stage

#### Scenario: Papers
- **WHEN** the admin opens the card of the real estate type
- **THEN** the papers area shows one readers line that names the `file_content_extraction` stage with `{{paper_context}}` among the readers

### Requirement: The screen has a functions tab
The screen SHALL have a tab named "פונקציות" that shows every function that builds the value of a variable of a stage's instructions, on every agent type. The tab SHALL show one card per function that a stage of this agent type uses, each card visually separate from the next one. A function that only a stage the agent type never runs uses SHALL NOT be shown. A function several stages use SHALL have one card. The cards SHALL be in the order of the stages and, inside a stage, in the order its variables first appear. The cards SHALL NOT be numbered. The functions of the planner are not part of this tab yet.

Every card SHALL have the same build as a block card of the prompt tab: a top that shows the name of the function, as the code writes it, and under it one line in Hebrew that says what the function does; and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

The open body of a function card SHALL show, in this order, each under a Hebrew label:

- who uses the function: one row per stage and variable, with the Hebrew name of the stage and the variable as the text writes it. The row SHALL be a link that opens the card of that stage on the stages tab;
- what the function reads, as a short Hebrew list: the catalog texts of a document type (item name, description, recognition guidance, the names and the guidance of its papers), the marks of a document type in the catalog (for example that one company always issues it), the list items of the client, the settings of the agent type, or a Hebrew "nothing" when the value is random;
- an example of the value the function returns for this agent type, built the same way as the example on the stage card (see "A stage variable shows an example value"), with a Hebrew line that says what it was built from, and a copy control. When the value depends on the document type, the example SHALL be for the first document type of the catalog that gives a value that is not empty, and the line SHALL name that type; when no document type of the agent type gives a value, the card SHALL say so in Hebrew;
- the code of the function: the text of the function's file as it is written, with its comments, shown left to right in a fixed-width font, with a copy control, and the path of the file beside it.

The reads list of a function SHALL match what the function really reads: a catalog text the list names SHALL be found in the value the function returns, and a catalog text the list does not name SHALL NOT be found in it.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a function. The data of the tab SHALL be served to admins only. A request for the functions of an agent type the platform does not know SHALL be answered as not found. The tab SHALL take its content from the same functions the requests call, so a change of a function is on the tab with no separate edit of the screen.

#### Scenario: Cards of the declaration of capital
- **WHEN** the admin opens the functions tab of the declaration of capital agent type
- **THEN** the tab shows closed cards, one of them named `catalogLines` and one named `paperContext`, each with one line in Hebrew, and no card shows a number

#### Scenario: Annual report agent
- **WHEN** the admin opens the functions tab of the annual report agent type
- **THEN** the tab shows the function cards of the stages this agent type runs, and shows no card of `catalogLines`

#### Scenario: Function that two stages use
- **WHEN** the admin opens the card of the function that makes the random code on the declaration of capital screen
- **THEN** there is one such card, and it names the `injection_detection_llm` stage and the questionnaire mapping stage, each with `{{token}}`

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of `catalogLines`
- **THEN** that card shows who uses it (the questionnaire mapping stage, `{{catalog}}`), a reads list that names the open list items of the client and the item name, the description and the paper names of each document type, an example with one line per document type of the catalog, and the whole file of the function with its comments, left to right; the other cards stay closed

#### Scenario: Link to the stage
- **WHEN** the admin clicks the row of the questionnaire mapping stage on the card of `catalogLines`
- **THEN** the address is `#/agents/declaration_of_capital/stages/questionnaire_schema_mapping` and that stage card is open and in view

#### Scenario: Reads list is true
- **WHEN** `catalogLines` runs for the catalog of the declaration of capital
- **THEN** its value holds the item name and the description of the mortgage type, and holds no part of the recognition guidance of the mortgage type, and the reads list on its card names the item name and the description and does not name the recognition guidance

#### Scenario: Random value
- **WHEN** the admin opens the card of the function that makes the random code
- **THEN** the reads list says in Hebrew that the function reads nothing, and the example is marked as changing on every request

#### Scenario: Example that depends on the document type
- **WHEN** the admin opens the card of `paperContext` on the declaration of capital screen
- **THEN** the example is the text for a paper of a document type that has papers, and the line above it names that document type

#### Scenario: Code in production
- **WHEN** the admin opens a function card on a server that runs the built code
- **THEN** the card shows the same file text as on a development server

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the functions of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the functions of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the functions tab
- **THEN** nothing on the card can be changed

### Requirement: Every function card has its own address
Every card of the functions tab SHALL have its own address: `#/agents/<agentType>/functions/<functionName>`, where `<functionName>` is the name of the function as the code writes it. Opening the address SHALL show the functions tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a name that is not a function of this agent type SHALL open the functions tab with every card closed and SHALL say that the function was not found.

#### Scenario: Link to a function
- **WHEN** the admin opens `#/agents/declaration_of_capital/functions/catalogLines`
- **THEN** the functions tab opens, the card of `catalogLines` is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the card of `paperContext` on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/functions/paperContext`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a function card
- **THEN** the same card is open and in view again

#### Scenario: Function of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/functions/catalogLines`
- **THEN** the functions tab of the annual report agent opens with every card closed, and a note says the function was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a function card and clicks the stages tab
- **THEN** the address is `#/agents/<agentType>/stages`, with no function name in it

### Requirement: Every function that builds a variable value is its own file
Every function that builds the value of a variable of a stage's instructions SHALL be one file that holds that function and nothing that another module uses. The request of the stage SHALL call that function, and the functions tab SHALL show that file as the code of the function, so the screen and the request cannot differ. A value that a request builder computes inside a longer function SHALL NOT be shown as code: it SHALL first become such a file.

Moving a function to its own file SHALL NOT change any request: for the same input, the system instructions, the user message and the answer form of every stage SHALL be the same as before, character for character.

A variable that is declared as built by a function whose file is missing SHALL stop the server at start and SHALL fail the tests, and SHALL NOT be shown as a card with an empty code block.

#### Scenario: The request does not change
- **WHEN** each of the five stages builds its request for the same client, file and tax year before and after this change
- **THEN** the system instructions, the user message and the answer form are equal, character for character

#### Scenario: One function per file
- **WHEN** a developer opens the file of `catalogLines`
- **THEN** the file holds that function only, and the questionnaire mapping request calls it

#### Scenario: Value that was computed inline
- **WHEN** the admin opens the card of `{{holdings_types}}` on the file classification card
- **THEN** the card names a function that builds the list of keys, the functions tab shows the code of that function, and the `file_classification` request calls that function

#### Scenario: Missing file
- **WHEN** a variable is declared as built by a function and the file of that function is not there
- **THEN** the server does not start, and the test of the stage list fails

### Requirement: The screen has a code checks tab
The screen SHALL have a tab named "בדיקות קוד על תשובות" that shows every code check of a model answer that this agent type runs: every rule that code applies to an answer of a model before anything uses it (see "Every code check of a model answer has an id and is listed once" in `code-gates`). The tab SHALL be shown on every agent type.

The tab SHALL show the checks in groups, one group per stage of this agent type whose answer is checked, in the order of the stages tab. A stage the agent type never runs SHALL have no group. Each group SHALL open with a header that shows the Hebrew name of the stage, the key of its code check (for example `validate_message`) and the number of its checks. The name of the stage SHALL be a link that opens the card of that stage on the stages tab. A click anywhere else on the header SHALL open and close the group, and the header SHALL show a sign that tells whether the group is open or closed. Every group SHALL be closed when the tab opens, except the group the address names and the group that holds the check the address names.

Inside a group the tab SHALL show one card per check, each card visually separate from the next one, in the order the code runs the checks. A check that applies to several tools SHALL have one card. A check that does not apply to this agent type SHALL NOT be shown. The cards SHALL NOT be numbered.

The group of the planner SHALL show a tool picker under a Hebrew label. The picker SHALL list "all tools" first and then every tool of this agent type that has at least one check, by its name as the request writes it, in the order of the tools on the prompt tab. "All tools" SHALL be chosen when the tab opens. When one tool is chosen, the group SHALL show only the checks that apply to that tool. The choice SHALL NOT be part of the address. When the address names a check, the picker SHALL be on "all tools".

A check of a text that came from the client and not from a model SHALL NOT be shown on the tab, and the opening note of the tab SHALL say so in Hebrew.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a check. The data of the tab SHALL be served to admins only. A request for the checks of an agent type the platform does not know SHALL be answered as not found. The tab SHALL take its content from the same list and the same files the checks run from (see "Every code check is its own file" in `code-gates`), so a new check or a changed check is on the tab with no separate edit of the screen.

#### Scenario: Groups of the declaration of capital
- **WHEN** the admin opens the code checks tab of the declaration of capital agent type
- **THEN** the tab shows seven closed groups in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `page_orientation`, `file_splitting`, `file_classification`, `file_content_extraction`, each with the Hebrew name of its stage, the key of its code check and the number of its checks

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens the code checks tab of the annual report agent type
- **THEN** the tab shows six groups and no group of `questionnaire_schema_mapping`

#### Scenario: Open a group
- **WHEN** the admin clicks the header of the file splitting group
- **THEN** the group shows four cards, in this order: `document_count_within_cap`, `ranges_inside_file`, `ranges_ordered_no_overlap`, `all_pages_covered`, and the other groups stay closed

#### Scenario: Checks differ per agent type
- **WHEN** the admin opens the planner group on the annual report screen
- **THEN** the cards are the checks of the tools the annual report agent offers, the tool names are the names of the annual report agent (for example `set_managing_company_of_document`), and no card of a check about a stated cost or a vehicle is shown

#### Scenario: Pick one tool
- **WHEN** the admin chooses `set_company` in the tool picker of the planner group on the declaration of capital screen
- **THEN** the group shows only the checks that apply to `set_company`, among them `set_company_row_allows`, `set_company_in_quote` and the check of the evidence quote

#### Scenario: Check that several tools share
- **WHEN** the admin opens the planner group with "all tools" chosen
- **THEN** the check of the evidence quote has one card, and the card names every tool it applies to

#### Scenario: Link to the stage
- **WHEN** the admin clicks the name of the stage on the header of the file classification group on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/stages/file_classification` and that stage card is open and in view

#### Scenario: Client text checks are not shown
- **WHEN** the admin reads the code checks tab of any agent type
- **THEN** no card of a pattern of `injection_detection_regex` is shown, and the opening note says the tab holds only the checks of model answers

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the checks of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the checks of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the code checks tab
- **THEN** nothing on the card can be changed

#### Scenario: Open the page orientation group
- **WHEN** the admin clicks the header of the page orientation group
- **THEN** the group shows two cards, in this order: `turned_pages_inside_file`, `turned_pages_listed_once`, and the other groups stay closed

### Requirement: A code check card shows what the check does
Every card of the code checks tab SHALL have the same build as a block card of the prompt tab: a top that shows the Hebrew name of the check, beside it its id as the code writes it (for example `set_company_in_quote`), and under them one line in Hebrew that says what the check checks; and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

The open body of a card SHALL show, in this order, each under a Hebrew label:

- for a check of the planner, the tools the check applies to, each by its name as the request of this agent type writes it;
- what happens when the check fails, in Hebrew: the tool call is refused and the model is told why and may call again; that part of the answer is dropped and the rest is used; the file is not accepted for the item; the answer is not used; or the check is reported for information and never fails;
- who reads the failure text, in Hebrew: the model of the planner (as the result of its tool call) and the conversation trace; the planner, which tells the client (a check of the file check); or the conversation trace only. A check that never fails SHALL NOT show this part;
- the name under which the check is listed in the conversation trace, when it differs from the id of the check (a rule of the planner that the trace lists under `business_rules`). A check the trace lists under no name SHALL NOT show this part;
- the code of the check: the text of the check's file as it is written, with its comments, shown left to right in a fixed-width font, with a copy control that copies that text only, and the path of the file beside it.

A part a check does not have SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for it.

The code SHALL be shown whole. The screen SHALL NOT shorten, translate or reword it. The failure text of the check is part of that code: a value the code fills in is shown as the code names it and is not filled.

#### Scenario: The check of the example
- **WHEN** the admin opens the card of `set_company_in_quote` on the declaration of capital screen
- **THEN** the card shows its Hebrew name and the id `set_company_in_quote`, the tool `set_company`, that the tool call is refused and the model is told why, that the model and the conversation trace read the text, and the whole file of the check, whose code holds `is not written in the quote` with the company shown as the code names it and not as "מגדל"

#### Scenario: The code is the code that runs
- **WHEN** the planner calls `set_company` with a company that is not in the quote
- **THEN** the refusal the model receives is written by the function shown on the card of `set_company_in_quote`

#### Scenario: Rule listed under business_rules
- **WHEN** the admin opens the card of the check of the evidence quote
- **THEN** the card says the conversation trace lists it under `business_rules`

#### Scenario: Check with two wordings
- **WHEN** the admin opens the card of `set_company_in_quote`
- **THEN** the code on the card holds both failure texts: the one for an empty company and the one for a company that is not in the quote

#### Scenario: Check that never fails
- **WHEN** the admin opens the card of `set_company_recognised`
- **THEN** the card says the check is reported for information and never fails, shows no line on who reads a failure text, and shows the file of the check

#### Scenario: Check the model never reads
- **WHEN** the admin opens the card of `ranges_inside_file` in the file splitting group
- **THEN** the card says the proposed split is not used, and that only the conversation trace reads the failure text

#### Scenario: Copy the code
- **WHEN** the admin uses the copy control of the code on a card
- **THEN** the clipboard holds the text of that file only, as it is written

#### Scenario: Path of the file
- **WHEN** the admin opens the card of `set_company_in_quote`
- **THEN** the path beside the code ends in `setCompanyInQuote.ts`

#### Scenario: Code in production
- **WHEN** the admin opens a card on a server that runs the built code
- **THEN** the card shows the same file text as on a development server

### Requirement: Every code check card has its own address
Every card of the code checks tab SHALL have its own address: `#/agents/<agentType>/checks/<checkId>`, where `<checkId>` is the id of the check. Opening the address SHALL show the code checks tab with the group of that check open and that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

An address that names the key of a stage in place of a check id (`#/agents/<agentType>/checks/<stageKey>`) SHALL show the tab with the group of that stage open and scrolled into view, and every card closed.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with an id that is not a check of this agent type and not a stage of this agent type SHALL open the tab with every group closed and SHALL say that the check was not found.

#### Scenario: Link to a check
- **WHEN** the admin opens `#/agents/declaration_of_capital/checks/set_company_in_quote`
- **THEN** the code checks tab opens, the planner group is open, the card of `set_company_in_quote` is open and scrolled into view, and the other cards are closed

#### Scenario: Link to a group
- **WHEN** the admin opens `#/agents/annual_report_assistant/checks/file_classification`
- **THEN** the code checks tab of the annual report agent opens with the file classification group open and in view, and every card closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the card of `matched_id_known` on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/checks/matched_id_known`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a check card
- **THEN** the same card is open and in view again

#### Scenario: Check of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/checks/stated_cost_amount_in_quote`
- **THEN** the code checks tab of the annual report agent opens with every group closed, and a note says the check was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a check card and clicks the stages tab
- **THEN** the address is `#/agents/<agentType>/stages`, with no check id in it

### Requirement: The screen has a tools tab
The screen SHALL have a tab named "כלים" that shows every tool the planner of this agent type offers to the model. The tab SHALL be shown on every agent type. The tab SHALL open with a note in Hebrew that says what a tool is: an action the model may ask for in its answer, which code checks and then carries out.

The tab SHALL show one card per tool, each card visually separate from the next one, in the order the request carries the tools: the same tools in the same order as the tools group of the prompt tab. A tool this agent type does not offer SHALL NOT be shown. The cards SHALL NOT be numbered and SHALL NOT be grouped.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a tool. The data of the tab SHALL be served to admins only. A request for the tools of an agent type the platform does not know SHALL be answered as not found. The tab SHALL take its content from the same tool list the planner sends, so a new tool or a changed tool is on the tab with no separate edit of the screen.

Adding the tab SHALL NOT change any request: the tools the planner of each agent type sends (names, descriptions, parameters and order) SHALL be the same as before, character for character.

#### Scenario: Cards of the declaration of capital
- **WHEN** the admin opens the tools tab of the declaration of capital agent type
- **THEN** the tab shows fifteen closed cards, the first is `send_whatsapp_text`, the last is `document_fetch`, and no card shows a number

#### Scenario: Tools differ per agent type
- **WHEN** the admin opens the tools tab of the annual report agent type
- **THEN** the tab shows eighteen cards with the names of the annual report agent (for example `set_managing_company_of_document`), and no card of a tool for a cost or a vehicle

#### Scenario: Same order as the prompt tab
- **WHEN** the admin compares the tools tab and the tools group of the prompt tab of one agent type
- **THEN** both show the same tool names in the same order

#### Scenario: The request does not change
- **WHEN** the planner of each agent type builds its tools before and after this change
- **THEN** the names, the descriptions, the parameters and the order of the tools are equal, character for character, and no Hebrew line of a tool is part of the request

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the tools of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the tools of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the tools tab
- **THEN** nothing on the card can be changed

### Requirement: A tool card shows what the tool is
Every card of the tools tab SHALL have the same build as a block card of the prompt tab: a top that shows the name of the tool as the request writes it, a mark on a tool that ends a run, and under them one line in Hebrew that says what the tool does; and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

Every tool of every agent type SHALL have a Hebrew line. The line SHALL be shown on the screen only and SHALL NOT be sent to a model.

The open body of a card SHALL show, in this order, each under a Hebrew label:

- the description of the tool as the model receives it, shown as written, left to right, with a copy control that copies that text only;
- the parameters of the tool, shown the same way as on a tool card of the prompt tab;
- the code checks of the tool: one row per code check of the planner that applies to this tool on this agent type, in the order of the code checks tab, with the Hebrew name of the check and its id. Each row SHALL be a link that opens the card of that check on the code checks tab. A check of the whole turn, which applies to no single tool, SHALL NOT be listed;
- the places of the instructions that name the tool: one row per section of the system instructions, and per input block whose wording is a fixed text, whose text writes the name of the tool as code (between backticks), in the order the request sends them. A row SHALL show the place as the variables tab names a place, and SHALL be a link that opens that place on the prompt tab.

A part a tool does not have SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for a tool with no code check or a tool that no place names.

The screen SHALL NOT shorten, translate or reword the description or the parameters of a tool.

#### Scenario: A closed card
- **WHEN** the admin reads the card of `tie_file` on the declaration of capital screen without opening it
- **THEN** the card shows the name `tie_file` and one line in Hebrew that says the tool ties a received file to a required document, and shows no mark of a tool that ends a run

#### Scenario: Ending tools
- **WHEN** the admin reads the tool cards without opening them
- **THEN** `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined` and `wait` are marked as tools that end a run on the declaration of capital screen, and the six ending tools of the annual report agent are marked on its screen

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of `set_company` on the declaration of capital screen
- **THEN** that card shows the description of `set_company` as the model receives it, its parameters, its code checks and the places that name it, and the other cards stay closed

#### Scenario: Code checks of a tool
- **WHEN** the admin opens the card of `set_company` on the declaration of capital screen
- **THEN** the code checks part lists, among others, `set_company_row_allows`, `set_company_in_quote` and the check of the evidence quote, each with its Hebrew name, and lists no check of the whole turn

#### Scenario: Link to a code check
- **WHEN** the admin clicks the row of `set_company_in_quote` on the card of `set_company`
- **THEN** the address is `#/agents/declaration_of_capital/checks/set_company_in_quote` and that check card is open and in view

#### Scenario: Checks of the annual report agent
- **WHEN** the admin opens the card of `set_managing_company_of_document` on the annual report screen
- **THEN** the code checks part lists the checks that the code checks tab of the annual report agent shows for that tool, and no other check

#### Scenario: Places that name a tool
- **WHEN** the admin opens the card of `set_company` on the declaration of capital screen
- **THEN** the places part lists every part of the prompt template whose text writes `set_company` between backticks, in the order of the template, and no part that does not

#### Scenario: Link to a place
- **WHEN** the admin clicks a row of the places part on the card of `set_company`, and the row is the part whose file is `action_1b_update_list`
- **THEN** the address is `#/agents/declaration_of_capital/prompt/action_1b_update_list` and that part is open and in view on the prompt tab

#### Scenario: A word that is also a tool name
- **WHEN** a part of the prompt template writes the word "wait" in a sentence, not between backticks
- **THEN** the card of the tool `wait` does not list that part

#### Scenario: Tool that no place names
- **WHEN** the admin opens the card of a tool whose name no place writes between backticks
- **THEN** the card shows no places part and no "none" line

#### Scenario: Copy the description
- **WHEN** the admin uses the copy control of the description on the card of `tie_file`
- **THEN** the clipboard holds the description of `tie_file` only, as the model receives it

### Requirement: Every tool card has its own address
Every card of the tools tab SHALL have its own address: `#/agents/<agentType>/tools/<toolName>`, where `<toolName>` is the name of the tool as the request of this agent type writes it. Opening the address SHALL show the tools tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a name that is not a tool of this agent type SHALL open the tools tab with every card closed and SHALL say that the tool was not found.

#### Scenario: Link to a tool
- **WHEN** the admin opens `#/agents/declaration_of_capital/tools/tie_file`
- **THEN** the tools tab opens, the card of `tie_file` is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the card of `ask_office_team_a_question` on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/tools/ask_office_team_a_question`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a tool card
- **THEN** the same card is open and in view again

#### Scenario: Tool of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/tools/state_vehicle`
- **THEN** the tools tab of the annual report agent opens with every card closed, and a note says the tool was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a tool card and clicks the stages tab
- **THEN** the address is `#/agents/<agentType>/stages`, with no tool name in it

### Requirement: A tool named on another tab links to its card
A tool that a card of the code checks tab names (see "A code check card shows what the check does") SHALL be a link that opens the card of that tool on the tools tab of the same agent type. The link SHALL show the name of the tool as before.

The open body of a tool card of the prompt tab SHALL show a link in Hebrew that opens the card of that tool on the tools tab. The tools group of the prompt tab SHALL otherwise stay as it is (see "The screen shows every block in the order it is sent").

#### Scenario: From a code check to its tool
- **WHEN** the admin opens the card of `set_company_in_quote` on the code checks tab of the declaration of capital agent and clicks `set_company`
- **THEN** the address is `#/agents/declaration_of_capital/tools/set_company` and that tool card is open and in view

#### Scenario: From a code check on the annual report screen
- **WHEN** the admin clicks a tool on a check card of the planner group on the annual report screen
- **THEN** the address ends in `/tools/` and the name of that tool as the annual report agent offers it, and that tool card is open

#### Scenario: From the prompt tab
- **WHEN** the admin opens the card of `set_required` in the tools group of the prompt tab and clicks the link to the tool card
- **THEN** the address is `#/agents/declaration_of_capital/tools/set_required` and that tool card is open and in view

#### Scenario: The prompt tab keeps its tools
- **WHEN** the admin opens the prompt tab of an agent type
- **THEN** the first group is still the tools, one card per tool, with the description and the parameters of each

### Requirement: The screen has a judge tab
The screen SHALL have a tab named "בדיקות שופט על הודעות" that shows the message judge of this agent type (capability `message-judge`). The tab SHALL be shown on every agent type, and it SHALL be visible to admins only.

At its top the tab SHALL show the judge mode of this agent type as a picker with three values: "כבוי" (off), "רישום בלבד" (record only) and "חוסם" (blocking), with one Hebrew line under each value that says what it does. A change of the picker SHALL be saved at once and SHALL show a confirmation in the page, with no browser popup. Next to the picker the tab SHALL name the model of the judge, as a link to the models tab, and SHALL link to the card of the judge stage on the stages tab.

Under the picker the tab SHALL show one card per judgment, in the order of the list of judgments. A card SHALL show: the Hebrew name of the judgment, its key, one Hebrew line on what it checks, the exact question the judge is asked (in English, left to right, as it is sent), and what happens when it fails in the current mode. Every card SHALL have its own address, `#/agents/<agentType>/judge/<judgmentKey>`, and a copy-link control; opening that address SHALL open the tab and scroll to the card. An address with a key that is not a judgment SHALL open the tab with no card marked. The list of cards SHALL be read-only.

#### Scenario: Open the judge tab
- **WHEN** the admin opens `#/agents/declaration_of_capital/judge`
- **THEN** the mode picker shows the saved mode, and three cards are shown: `grounded`, `asks_open_only` and `reports_file_results`

#### Scenario: A card
- **WHEN** the admin looks at the card of `asks_open_only`
- **THEN** it shows the Hebrew name, the key `asks_open_only`, the Hebrew line on what it checks, the English question the judge is asked, and what a failed result does in the current mode

#### Scenario: Change the mode
- **WHEN** the admin picks "חוסם" on the judge tab of the capital declaration agent
- **THEN** the mode is saved, a confirmation is shown in the page, the cards say that a failed judgment refuses the message, and the annual report agent keeps its own mode

#### Scenario: Address of one card
- **WHEN** the admin opens `#/agents/annual_report_assistant/judge/grounded`
- **THEN** the judge tab of the annual report agent opens and the card of `grounded` is in view and marked

#### Scenario: Not an admin
- **WHEN** a signed-in user who is not an admin asks for the judge data or tries to change the mode
- **THEN** the server refuses

### Requirement: The tools tab names a tool as the model is offered it
A card of the tools tab SHALL show the name the model is offered the tool under. When that name differs from the shared name of the tool, the card SHALL also show the shared name, in small text, as the name the code and the code checks use. This SHALL hold for both agent types. The address of a card SHALL use the name the model is offered. An address that names a tool of this agent type by its shared name SHALL open the card of that tool.

#### Scenario: A card of the declaration of capital
- **WHEN** the admin opens the tools tab of the declaration of capital agent type
- **THEN** one card is titled `decide_if_document_type_is_required` and shows `set_required` as its shared name, and no card is titled `set_required`

#### Scenario: An old address
- **WHEN** the admin opens `#/agents/declaration_of_capital/tools/set_required`
- **THEN** the card of `decide_if_document_type_is_required` is open and marked
