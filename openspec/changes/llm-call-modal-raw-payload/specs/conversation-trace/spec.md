## ADDED Requirements

### Requirement: A planner call record keeps the request body of every turn as sent
Every planner call record SHALL store the request body exactly as it was handed to the provider, one body per model turn, in turn order. A body SHALL be the request's own content only (model, instructions, tools or answer schema, generation settings, messages with their content blocks and prompt-cache marks); it SHALL NOT contain the API key, any transport header, or a timeout setting. When a turn is retried, the body of the attempt that was answered (or of the last attempt, when none was) SHALL be the one stored for that turn. A call that fell back to a backup model SHALL store the bodies sent to the model that the record names. A call of any other stage SHALL store no body. Storing the body SHALL NOT change what is sent, and a failure to store it SHALL NOT fail the call. The stored bodies SHALL be served only by the admin route of this capability; the call list, the call detail answer, "copy details" and an accountant's session SHALL NOT carry them.

#### Scenario: Anthropic planner call with one turn
- **WHEN** a planner call is sent to Anthropic with its query cut into 8 content blocks and three cache marks
- **THEN** the call record holds one body with the system block, the 8 text blocks in order and the three marks exactly where they were sent

#### Scenario: Tool loop with three turns
- **WHEN** a planner call takes three model turns
- **THEN** the call record holds three bodies in order, the second and third including the tool calls and tool results sent back

#### Scenario: No secret
- **WHEN** any body is stored
- **THEN** it holds no API key and no header

#### Scenario: Gemini
- **WHEN** a planner call is sent to Gemini
- **THEN** the stored body is the request given to Gemini

#### Scenario: Another stage
- **WHEN** a file-classification call is recorded
- **THEN** it stores no body

### Requirement: The call detail modal shows the raw request as sent
The call detail modal of a planner call SHALL have a collapsed section labelled "raw request as sent" (Hebrew UI: "הבקשה הגולמית כפי שנשלחה"), placed right under the raw usage section, wherever the modal is opened. Opened, it SHALL show the stored body as formatted JSON in a left-to-right technical font. The body SHALL be loaded only when the section is opened; while it loads the section SHALL say so, and a failed load SHALL show an in-app error line with a retry control. For a call with more than one stored body the section SHALL show a turn picker (turn 1 to N) and SHALL show turn 1 first. The modal of a call of any other stage SHALL NOT show the section. Everything the modal shows today SHALL remain unchanged.

#### Scenario: Anthropic planner call
- **WHEN** the admin opens the section on a planner call sent to Anthropic whose query was cut into 8 blocks with marks on the instructions, on block 7 and on the newest message
- **THEN** the JSON shows the system block with its cache mark, one user message with 8 text blocks in order, the mark on the seventh block and on the last block, and the tools as sent

#### Scenario: OpenAI call
- **WHEN** the admin opens the section on a planner call sent to OpenAI
- **THEN** the JSON shows the body in OpenAI's shape with no cache marks

#### Scenario: Several turns
- **WHEN** the call has three stored bodies and the admin picks turn 3
- **THEN** the body of turn 3 is shown, with its own summary

#### Scenario: Another stage has no section
- **WHEN** the admin opens the modal of a file-extraction call
- **THEN** the modal shows no "raw request as sent" section

#### Scenario: Closed section costs nothing
- **WHEN** the admin opens a call modal and never opens the section
- **THEN** the body is not requested

### Requirement: The raw request section summarizes blocks and cache marks
Above the JSON the section SHALL show a summary of the body shown, in plain words: the provider that received the request, the number of content blocks of the query, and one line per cache mark stating where it sits (the instructions, or the number of the block and the name of the query section that block ends in, or the newest message) and its lifetime. A body with no cache mark SHALL say that no mark was sent. In the JSON, every block that carries a mark SHALL be visibly marked so it can be found without reading the whole body.

#### Scenario: Three marks
- **WHEN** the body carries marks on the instructions (1 hour), on block 7 (1 hour) and on the newest message (5 minutes)
- **THEN** the summary reads 8 blocks and lists the three marks with their places and lifetimes, block 7 named with the query section it ends in, and the three marked blocks stand out in the JSON

#### Scenario: No marks
- **WHEN** the call was sent to OpenAI
- **THEN** the summary says no cache mark was sent

### Requirement: A planner call without a stored body says so
For a planner call recorded before bodies were stored, or whose body could not be stored, the section SHALL show one line, "the raw request was not recorded for this call", and SHALL show no JSON, no summary, no turn picker and no copy button. The system SHALL NOT rebuild a body for such a call.

#### Scenario: Old call
- **WHEN** the admin opens the section on a planner call recorded before this change
- **THEN** the section shows only the line that the raw request was not recorded

### Requirement: The raw request can be copied
The section SHALL have its own "copy" button that copies the formatted JSON body shown (the picked turn), with an in-app confirmation and never a browser-native dialog.

#### Scenario: Copy
- **WHEN** the admin presses the section's copy button on turn 2
- **THEN** the clipboard holds the JSON of turn 2 as shown

### Requirement: The raw request is served to admins only
The route that returns the stored bodies SHALL answer only to an admin session, under the same rule as the call detail route; an accountant's session, a staff viewer's session and the monday embed SHALL get an authorization error. An unknown or malformed call id, and a call of another stage, SHALL get "not found".

#### Scenario: Accountant
- **WHEN** an accountant's session requests the raw request of a call
- **THEN** the request is refused as not authorized

#### Scenario: Unknown call
- **WHEN** an admin requests the raw request of an id that matches no call
- **THEN** the answer is "not found"
