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

- **WHEN** the `TEAM QUESTIONS` section holds three instruction lines and then two questions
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
