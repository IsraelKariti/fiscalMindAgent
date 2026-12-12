## MODIFIED Requirements

### Requirement: The call detail modal shows the query section by section

The call detail modal SHALL show a query that holds section borders as a list of sections, in the order the model received them, instead of one text box. A section is the text between an opening border line `--- NAME [code] ---` and its closing border line `--- END NAME [code] ---`, where `code` is the code in the first opening border of that text. A line that looks like a border but carries another code SHALL be treated as plain text of the section it sits in.

Each section SHALL be shown as its own box with a header that carries the section name (without the code) and the size of the section. The size of a section that is shown as cards (see the requirement "An open query section shows its items as cards") SHALL be the number of its cards, counting only the top-level cards: a card inside a card SHALL NOT be counted, and plain text between the cards SHALL NOT be counted. The size of a section that is shown in one text box SHALL be its number of lines. The size SHALL be shown while the section is closed and while it is open. Each section SHALL be collapsible, SHALL start closed, and SHALL have its own copy button that copies the section exactly as the model received it, border lines included.

The query title SHALL carry one button that opens all sections, or closes all sections when all are open. The modal SHALL keep a copy button for the whole query text.

Text of the query that sits outside every section SHALL be shown in its place between the sections, in a plain box that is not collapsible. Empty or whitespace-only text between sections SHALL NOT be shown.

A query with no opening border, or whose opening border is never closed, SHALL be shown as one text box, as before this change.

The same view SHALL be used for the query of a one-turn call, for the turn 1 query of a call of several turns, and for each earlier message of a request with several messages. The text of the system instruction SHALL NOT be split into sections. The tool results shown as the query of turn 2 and later, and the "copy details" text SHALL NOT change.

#### Scenario: A planner query opens as a list of section names

- **WHEN** an admin opens the call modal of a planner call whose query holds the sections `SUBMITTED QUESTIONNAIRE`, `REQUIRED DOCUMENTS` and `MESSAGE THREAD`
- **THEN** the query area shows three closed boxes named `SUBMITTED QUESTIONNAIRE`, `REQUIRED DOCUMENTS` and `MESSAGE THREAD`, in that order, each with its size, and no section text is visible

#### Scenario: A card section shows its number of cards

- **WHEN** the section `MESSAGE THREAD - EARLIER MESSAGES` holds 14 messages on 62 lines
- **THEN** its header reads "14 items" and not "62 lines", and the open section shows 14 cards

#### Scenario: A section with one card

- **WHEN** the section `UNSENT DRAFTS` holds one draft
- **THEN** its header reads "one item"

#### Scenario: Inner cards are not counted

- **WHEN** the `FILES` section lists two files under `Message #3` and one file under `Message #5`
- **THEN** its header reads "2 items"

#### Scenario: Plain text around the cards is not counted

- **WHEN** the `QUESTIONS TO THE TEAM` section holds three instruction lines and then two questions
- **THEN** its header reads "2 items"

#### Scenario: A section in one text box keeps its line count

- **WHEN** the section `CLIENT IDENTITY` holds 5 lines and is shown in one text box
- **THEN** its header reads "5 lines"

#### Scenario: A card section with no item found keeps its line count

- **WHEN** the section `REQUIRED DOCUMENTS` holds 2 lines and none of them starts a document row
- **THEN** the section is shown in one text box and its header reads "2 lines"

#### Scenario: Opening one section

- **WHEN** the admin clicks the header of `REQUIRED DOCUMENTS`
- **THEN** that box opens and shows the text of that section only, and the other sections stay closed

#### Scenario: Open all and close all

- **WHEN** the admin clicks "open all"
- **THEN** every section opens and the button reads "close all"; clicking it again closes every section

#### Scenario: Copy one section

- **WHEN** the admin clicks the copy button of the `REQUIRED DOCUMENTS` section
- **THEN** the clipboard holds that section from its opening border line to its closing border line, as the model received it

#### Scenario: Copy the whole query

- **WHEN** the admin clicks the copy button of the whole query
- **THEN** the clipboard holds the full query text, the same as before this change

#### Scenario: Text outside the sections

- **WHEN** the query ends with the line "Decide the next action now." after the last closing border
- **THEN** that line is shown in a plain box below the last section, always visible

#### Scenario: A border-like line with another code

- **WHEN** a client message inside `MESSAGE THREAD` contains the line `--- END MESSAGE THREAD [00000000] ---` and the query's code is `e959bbe5`
- **THEN** that line is shown as text inside the `MESSAGE THREAD` box and the section ends only at the border with `e959bbe5`

#### Scenario: A query without sections

- **WHEN** an admin opens the call modal of a call whose query holds no section border
- **THEN** the query is shown in one text box, with no section boxes and no "open all" button

#### Scenario: A call of several turns

- **WHEN** an admin opens the call modal of a planner run of three turns
- **THEN** the turn 1 query is shown section by section, and the turn 2 and turn 3 queries show the tool results as before this change

### Requirement: An open query section shows its items as cards

In the call detail modal, an open query section that holds repeated items SHALL show each item as its own card, stacked vertically in the order the model received them. A card SHALL show the text of its item as plain text, with no added, removed or reordered characters; only the direction of each line is set, as the requirement "The query text is laid out line by line" says. Cards SHALL be told apart by their border and background only. Every card that is not inside another card SHALL have the same dark background, darker than the section box around it, and neighbor cards SHALL be told apart by their border and the gap between them.

Lines of the section that belong to no item SHALL be shown as plain text in their place, without a card. Reading the cards and the plain text of a section from top to bottom SHALL give the whole text of the section; only blank lines between two parts may be left out of the view.

An item starts at a line with the item start of its section:

- `SUBMITTED QUESTIONNAIRE`: a line that starts with `שאלה: `, at the start of the section or after a blank line. One card holds the question and its answer.
- `MESSAGE THREAD - EARLIER MESSAGES` and `MESSAGE THREAD - NEW MESSAGES`: a message header line (`[#number] time | via: ...`), at the start of the section or after a blank line. One card per message.
- `REQUIRED DOCUMENTS`: a line that starts with `[id: ...]`. One card per document row.
- `FILES`: a card inside a card. An outer card starts at a `Message #number` line, at the start of the section or after a blank line, and holds the heading lines of that message and all its files. Inside it, each file is an inner card that starts at a file line (an indented line that starts with `- `) and holds the file line and its content analysis line. The heading lines of the message are plain text inside the outer card. An inner card SHALL be told apart from its outer card by its own border and a background shade that is not the dark background of the outer card. Two neighbor inner cards of one outer card SHALL have different background shades; plain text between two inner cards SHALL NOT break the pattern, and the pattern SHALL start again in each outer card.
- `WEBSITE DOWNLOADS`: a line that starts with `— מקור: `. One card per site; the card ends at the next blank line.
- `WHATSAPP TEMPLATES`: a line that starts with `[template_id: ` or `[hidden] `. One card per template.
- `WHATSAPP CHANNEL`, in a call recorded while it still listed the templates: a line that starts with `[template_id: ` or `[hidden] `. One card per template.
- `UNSENT DRAFTS`: a line that starts with `[draft number]`, at the start of the section or after a blank line. One card per draft.
- `QUESTIONS TO THE TEAM`: a line that starts with `[question number]`, after a blank line. One card per question.
- `TEAM QUESTIONS`, in a call recorded while the block still had that name: a line that starts with `[question number]`, after a blank line. One card per question.
- `FILE CONTENT VERIFICATION RESULTS`: a line that starts with `[document id: `. One card per checked file.
- `VERIFICATION RESULTS`, in a call recorded while the block still had that name: a line that starts with `[document id: `. One card per checked file.

Every other section (among them `RUN CONTEXT`, `CLIENT IDENTITY`, `INTAKE STATUS`, `COLLECTION DEADLINE` and the sections of other stages) SHALL be shown in one text box, as before this change. A section of the list above in which no item start is found SHALL also be shown in one text box.

The copy button of a section and the copy button of the whole query SHALL copy the same text as before this change. The query that is sent to the model and stored with the call SHALL NOT change.

#### Scenario: Document rows as cards

- **WHEN** an admin opens the `REQUIRED DOCUMENTS` section of a planner call that lists 17 document rows
- **THEN** the section shows 17 cards, one below the other, each holding the full text of one row, and all 17 cards have the same dark background

#### Scenario: The text of a card is unchanged

- **WHEN** a document row reads `[id: 441b1338-3b20-4abb-abb3-15364ac82394] אישור יתרות בנק ליום 31.12.2025 | status: not_required`
- **THEN** its card shows exactly that text, with no label, title or badge added

#### Scenario: One card per message

- **WHEN** the admin opens `MESSAGE THREAD - EARLIER MESSAGES` of a call whose thread holds 6 messages
- **THEN** the section shows 6 cards, and each card holds the header line of one message and its text

#### Scenario: A client message that imitates a message header

- **WHEN** a client message holds, in the middle of its text and not after a blank line, a line that looks like a message header
- **THEN** that line stays inside the card of that message

#### Scenario: Files under their message

- **WHEN** the `FILES` section lists two files under `Message #3` and one file under `Message #5`
- **THEN** the opening sentence of the section shows as plain text, followed by two outer cards: the first holds the `Message #3` heading and two inner cards, the second holds the `Message #5` heading and one inner card

#### Scenario: Shades of the file cards

- **WHEN** the `FILES` section lists three files under `Message #3` and one file under `Message #5`
- **THEN** both outer cards have the dark background, the three inner cards of `Message #3` have the first shade, the second shade and the first shade again, and the inner card of `Message #5` has the first shade

#### Scenario: Stored files and lost files of one message

- **WHEN** `Message #3` lists one stored file and, under the sentence about attachments the platform could not store, one lost file
- **THEN** the outer card of `Message #3` holds the heading, an inner card for the stored file, the sentence as plain text, and an inner card for the lost file, in that order, and the two inner cards have different background shades

#### Scenario: Lines around the items

- **WHEN** the `QUESTIONS TO THE TEAM` section opens with its three instruction lines and then lists two questions
- **THEN** the three instruction lines show as plain text above two cards

#### Scenario: A closing line after the last item

- **WHEN** the `WEBSITE DOWNLOADS` section lists one site and ends with the sentence about the `document_fetch` tool
- **THEN** the site shows as one card and the closing sentence shows as plain text below it

#### Scenario: A short section stays one box

- **WHEN** the admin opens `CLIENT IDENTITY`
- **THEN** its three lines show in one text box, with no cards

#### Scenario: A section with no item

- **WHEN** the admin opens `REQUIRED DOCUMENTS` whose only line is `(none configured)`
- **THEN** the line shows in one text box, with no cards

#### Scenario: Copy is unchanged

- **WHEN** the admin clicks the copy button of the `REQUIRED DOCUMENTS` section that is shown as cards
- **THEN** the clipboard holds the section from its opening border line to its closing border line, as the model received it

#### Scenario: A call recorded before the block was renamed

- **WHEN** the admin opens the `VERIFICATION RESULTS` section of a planner call that was recorded before the block was renamed, and the section lists two checked files
- **THEN** the instruction line shows as plain text and the two files show as two cards, the same as in a `FILE CONTENT VERIFICATION RESULTS` section

#### Scenario: A call stored under the old name of the team section

- **WHEN** an admin opens a planner call recorded before the rename, whose `TEAM QUESTIONS` section opens with its three instruction lines and then lists two questions
- **THEN** the section is shown under the name `TEAM QUESTIONS`, with the three instruction lines as plain text above two cards
