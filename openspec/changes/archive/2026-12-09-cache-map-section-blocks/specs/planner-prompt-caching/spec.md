## ADDED Requirements

### Requirement: Each section of the planner's input is its own block
On an Anthropic model, the planner's input SHALL be sent as a list of blocks in which every section is a block of its own: the submitted questionnaire, the document type requirements, every message of the old conversation, every stable section, every volatile section, and the new client messages section. No block SHALL hold two sections, except that the line that closes the old conversation opens the block of the first section after it, and the line that opens the old conversation is in the block of its first message (or is a block of its own when the old conversation holds no message).

Cutting the input into blocks SHALL NOT change its text: the blocks joined in order SHALL be byte-identical to the input as it was before this change. A block SHALL end exactly where its section ends; the empty line between two sections SHALL open the later block.

The cache marks SHALL stay at the same places in the text: the end of the last message of the old conversation, the end of the last stable section, and the end of the newest message of the request. A request SHALL carry no more cache marks than before this change.

#### Scenario: Client with a full record
- **WHEN** the planner runs on an Anthropic model for a client with a questionnaire, 10 old messages, the sections client identity, intake status, team questions, required documents and website downloads, the sections collection deadline, WhatsApp channel and run context, and one new message
- **THEN** the request's input has 21 blocks: 2 for the questionnaire and the type requirements, 10 for the old messages, 5 for the stable sections, 3 for the volatile sections and 1 for the new messages

#### Scenario: The text does not change
- **WHEN** the planner builds its input for any client
- **THEN** the blocks joined in order equal the input text that the same client state produced before this change

#### Scenario: The marks do not move
- **WHEN** the planner runs on an Anthropic model for a client with old messages
- **THEN** the request has a cache mark on the block of the last old message, a cache mark on the block of the last stable section and a cache mark on the last block, and no other mark in the input

#### Scenario: A section that is absent
- **WHEN** the planner runs for a client with no team question and no website download
- **THEN** the input has no block for those sections, and the cache mark of the stable sections is on the block of the last stable section that is present

#### Scenario: Two runs with the same record
- **WHEN** two planner runs for one client happen four minutes apart on an Anthropic model, with no new message and no change in the client's record
- **THEN** the first turn of the second run records cached tokens that cover every block up to and including the last stable section, as before this change
