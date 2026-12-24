## MODIFIED Requirements

### Requirement: Each titled part of the call detail modal opens and closes

The call detail modal SHALL show each of these parts as its own box with a title row: the provider's raw usage report, the system instruction, the earlier messages of the request, the query, the answer schema, the offered tools, and the answer. A click on the title row SHALL open a closed box and close an open box. The title row SHALL show an arrow that tells whether the box is open, the same way a query section does.

When the modal opens, every box SHALL be closed: the raw usage report, the system instruction, the earlier messages, the query, the answer schema, the offered tools and the answer. Any other box the modal shows with a title row (for example the cache map) SHALL be closed too. Opening the modal on another call SHALL put every box back in this starting state.

A part that the modal does not show today for a call (for example the system instruction of a call that has none) SHALL NOT get a box.

The query SHALL get a box for every call, of one turn or of several turns. The query box SHALL come after the system instruction box, and after the box of the earlier messages when the request has earlier messages.

The content of an open box SHALL be the same as the content the modal shows for that part before this change, including the query sections, their "open all" button and the per-turn layout of the answer. There are two exceptions, both in the answer of a planner call (see "The trace shows tools and calls" in `planner-answer-tools`): turn 1 of a call of several turns shows no query part, and every tool call is a box of its own that is closed until its tool name is clicked.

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
