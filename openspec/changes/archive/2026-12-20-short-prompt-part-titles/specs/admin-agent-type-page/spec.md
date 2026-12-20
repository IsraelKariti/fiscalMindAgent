## MODIFIED Requirements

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

## ADDED Requirements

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
