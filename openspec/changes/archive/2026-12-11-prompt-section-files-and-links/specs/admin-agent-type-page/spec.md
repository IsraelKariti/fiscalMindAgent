## ADDED Requirements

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

## MODIFIED Requirements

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
