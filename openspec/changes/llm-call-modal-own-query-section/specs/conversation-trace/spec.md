## MODIFIED Requirements

### Requirement: The call detail modal shows the query section by section

The call detail modal SHALL show a query that holds section borders as a list of sections, in the order the model received them, instead of one text box. A section is the text between an opening border line `--- NAME [code] ---` and its closing border line `--- END NAME [code] ---`, where `code` is the code in the first opening border of that text. A line that looks like a border but carries another code SHALL be treated as plain text of the section it sits in.

Each section SHALL be shown as its own box with a header that carries the section name (without the code) and the size of the section. The size of a section that is shown as cards (see the requirement "An open query section shows its items as cards") SHALL be the number of its cards, counting only the top-level cards: a card inside a card SHALL NOT be counted, and plain text between the cards SHALL NOT be counted. The size of a section that is shown in one text box SHALL be its number of lines. The size SHALL be shown while the section is closed and while it is open. Each section SHALL be collapsible, SHALL start closed, and SHALL have its own copy button that copies the section exactly as the model received it, border lines included.

The query title SHALL carry one button that opens all sections, or closes all sections when all are open. The modal SHALL keep a copy button for the whole query text.

Text of the query that sits outside every section SHALL be shown in its place between the sections, in a plain box that is not collapsible. Empty or whitespace-only text between sections SHALL NOT be shown.

A query with no opening border, or whose opening border is never closed, SHALL be shown as one text box, as before this change.

The same view SHALL be used for the query box of every call, of one turn or of several turns, and for each earlier message of a request with several messages. The text of the system instruction SHALL NOT be split into sections. The tool results shown as the query of turn 2 and later, and the "copy details" text SHALL NOT change.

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
- **THEN** the query box shows the prompt section by section, turn 1 of the answer box shows no section of the prompt, and the turn 2 and turn 3 queries show the tool results as before this change

### Requirement: Each titled part of the call detail modal opens and closes

The call detail modal SHALL show each of these parts as its own box with a title row: the provider's raw usage report, the system instruction, the earlier messages of the request, the query, the answer schema, the offered tools, and the answer. A click on the title row SHALL open a closed box and close an open box. The title row SHALL show an arrow that tells whether the box is open, the same way a query section does.

When the modal opens, every box SHALL be closed: the raw usage report, the system instruction, the earlier messages, the query, the answer schema, the offered tools and the answer. Any other box the modal shows with a title row (for example the cache map) SHALL be closed too. Opening the modal on another call SHALL put every box back in this starting state.

A part that the modal does not show today for a call (for example the system instruction of a call that has none) SHALL NOT get a box.

The query SHALL get a box for every call, of one turn or of several turns. The query box SHALL come after the system instruction box, and after the box of the earlier messages when the request has earlier messages.

The content of an open box SHALL be the same as the content the modal shows for that part before this change, including the query sections, their "open all" button and the per-turn layout of the answer. The one exception is turn 1 of a call of several turns: it shows a line that points to the query box, not the prompt (see "The trace shows tools and calls" in `planner-answer-tools`).

The title row of the system instruction box SHALL carry a copy button that copies the full system instruction text, whether the box is open or closed. A click on that button SHALL NOT open or close the box.

The token tiles, the call's header fields, the error banner and the "copy details" text SHALL NOT change.

#### Scenario: The modal opens with every part closed

- **WHEN** an admin opens the call modal of a one-turn planner call
- **THEN** the raw usage report, the system instruction, the offered tools, the query and the answer show their title row only

#### Scenario: Opening the system instruction

- **WHEN** the admin clicks the title row of the system instruction
- **THEN** the box opens and shows the system instruction as it is rendered today, and the other boxes do not change

#### Scenario: Closing the query

- **WHEN** the admin clicks the title row of the query
- **THEN** the query box closes and the answer box moves up below it

#### Scenario: Copy the system instruction while closed

- **WHEN** the system instruction box is closed and the admin clicks its copy button
- **THEN** the clipboard holds the full system instruction text and the box stays closed

#### Scenario: Query sections inside the query box

- **WHEN** the query box is open and the query holds sections
- **THEN** the sections, their "open all" button and the copy button of the whole query work as before this change

#### Scenario: A call of several turns

- **WHEN** an admin opens the call modal of a planner run of three turns
- **THEN** the query box and the answer box are both closed; the query box, once opened, shows the prompt, and the answer box, once opened, shows the three turns

#### Scenario: The place of the query box

- **WHEN** an admin opens the call modal of a planner run of three turns that has a system instruction and no earlier messages
- **THEN** the query box is the next box after the system instruction box

#### Scenario: A call with no raw usage report

- **WHEN** the admin opens the raw usage box of a call that stored no raw usage report
- **THEN** the box shows the same "not stored" note the modal shows today

#### Scenario: Opening another call

- **WHEN** the admin opens the system instruction box of one call, closes the modal and opens another call
- **THEN** the system instruction box of the second call is closed
