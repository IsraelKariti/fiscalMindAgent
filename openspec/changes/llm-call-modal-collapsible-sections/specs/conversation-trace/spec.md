## ADDED Requirements

### Requirement: Each titled part of the call detail modal opens and closes

The call detail modal SHALL show each of these parts as its own box with a title row: the provider's raw usage report, the system instruction, the earlier messages of the request, the query, the answer schema, the offered tools, and the answer. A click on the title row SHALL open a closed box and close an open box. The title row SHALL show an arrow that tells whether the box is open, the same way a query section does.

When the modal opens, the raw usage report, the system instruction, the earlier messages, the answer schema and the offered tools SHALL be closed, and the query and the answer SHALL be open. Opening the modal on another call SHALL put every box back in this starting state.

A part that the modal does not show today for a call (for example the system instruction of a call that has none, or the query title of a call of several turns) SHALL NOT get a box.

The content of an open box SHALL be the same as the content the modal shows for that part before this change, including the query sections, their "open all" button and the per-turn layout of the answer.

The title row of the system instruction box SHALL carry a copy button that copies the full system instruction text, whether the box is open or closed. A click on that button SHALL NOT open or close the box.

The token tiles, the call's header fields, the error banner and the "copy details" text SHALL NOT change.

#### Scenario: The modal opens with the long parts closed

- **WHEN** an admin opens the call modal of a one-turn planner call
- **THEN** the raw usage report, the system instruction and the offered tools show their title row only, and the query and the answer are open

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
- **THEN** there is no query box, and the answer box is open and shows the three turns as before this change

#### Scenario: A call with no raw usage report

- **WHEN** the admin opens the raw usage box of a call that stored no raw usage report
- **THEN** the box shows the same "not stored" note the modal shows today

#### Scenario: Opening another call

- **WHEN** the admin opens the system instruction box of one call, closes the modal and opens another call
- **THEN** the system instruction box of the second call is closed

## MODIFIED Requirements

### Requirement: The call detail modal shows the query section by section

The call detail modal SHALL show a query that holds section borders as a list of sections, in the order the model received them, instead of one text box. A section is the text between an opening border line `--- NAME [code] ---` and its closing border line `--- END NAME [code] ---`, where `code` is the code in the first opening border of that text. A line that looks like a border but carries another code SHALL be treated as plain text of the section it sits in.

Each section SHALL be shown as its own box with a header that carries the section name (without the code) and the number of lines in the section. Each section SHALL be collapsible, SHALL start closed, and SHALL have its own copy button that copies the section exactly as the model received it, border lines included.

The query title SHALL carry one button that opens all sections, or closes all sections when all are open. The modal SHALL keep a copy button for the whole query text.

Text of the query that sits outside every section SHALL be shown in its place between the sections, in a plain box that is not collapsible. Empty or whitespace-only text between sections SHALL NOT be shown.

A query with no opening border, or whose opening border is never closed, SHALL be shown as one text box, as before this change.

The same view SHALL be used for the query of a one-turn call, for the turn 1 query of a call of several turns, and for each earlier message of a request with several messages. The text of the system instruction SHALL NOT be split into sections. The tool results shown as the query of turn 2 and later, and the "copy details" text SHALL NOT change.

#### Scenario: A planner query opens as a list of section names

- **WHEN** an admin opens the call modal of a planner call whose query holds the sections `SUBMITTED QUESTIONNAIRE`, `REQUIRED DOCUMENTS` and `MESSAGE THREAD`
- **THEN** the query area shows three closed boxes named `SUBMITTED QUESTIONNAIRE`, `REQUIRED DOCUMENTS` and `MESSAGE THREAD`, in that order, each with its line count, and no section text is visible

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
