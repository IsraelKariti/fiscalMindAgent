## MODIFIED Requirements

### Requirement: The planner's input is ordered by how often each part changes
The planner's input SHALL consist of six parts, in this order:

1. **The submitted questionnaire**: the question and answer pairs stored on the client at enrollment, in their own fenced section. This part SHALL be present only when the client has stored pairs. It SHALL be in the input and never in the system instructions.
2. **The document type requirements**: the DOCUMENT TYPE REQUIREMENTS section (see "Type requirements are listed once, in a section that never changes"). This part SHALL be present whenever a tax year is known for the client. It SHALL be in the input and never in the system instructions.
3. **The old conversation**: every delivered message of the client's thread up to and including the agent's last delivered outbound message, oldest first, each followed by the files that came with it. When the agent has not delivered any message yet, this part holds no message.
4. **The stable sections**: the sections that change only when the client's record changes or when the calendar day changes, in this order: client identity, intake status, team questions, required documents, document fetch, collection deadline. Each is present under the same rules as before this change.
5. **The volatile sections**: the sections that change on most runs, in this order: unsent drafts, verification results, WhatsApp channel, per-request facts. Each is present under the same rules as before this change.
6. **The new client messages**: every delivered message after the agent's last delivered outbound message, oldest first, each followed by the files that came with it, then the closing line that tells the model to decide now. When there is none, the section says so.

Nothing SHALL come after the new client messages except that closing line. No stable section SHALL show a fact that depends on the time of the run, with one exception: the collection deadline shows the number of days left, which changes once per UTC day. The collection deadline SHALL be the last stable section, so that a change of the day changes no other stable section's place in the input. The text of every section SHALL be the same as before this change; only the order of the sections changes. Message numbers SHALL run continuously across the old conversation and the new client messages. The instructions SHALL name the two message sections and state that together they are the message thread, and that the new client messages are the ones waiting for an answer. The instructions SHALL state that the submitted questionnaire, when one was submitted, is the first section of the input. The input SHALL NOT carry a separate section that lists files.

#### Scenario: Client replied after the agent's last message
- **WHEN** the thread holds 8 messages ending with the agent's message, and the client then sends message 9
- **THEN** the input shows messages 1–8 in the old conversation, then the stable sections, then the volatile sections, then message 9 as the last section

#### Scenario: Follow-up run with no new client message
- **WHEN** the planner runs for a scheduled follow-up and the last delivered message is the agent's own
- **THEN** the old conversation holds the whole thread and the new-messages section states that no new message arrived

#### Scenario: First contact
- **WHEN** the planner runs for a client with no delivered message
- **THEN** the old conversation section states that there are no messages yet, and the new-messages section states the same

#### Scenario: Client wrote before the agent ever did
- **WHEN** the client's thread holds only inbound messages
- **THEN** the old conversation holds no message and all of the client's messages appear in the new-messages section

#### Scenario: Client with a stored questionnaire
- **WHEN** the planner runs for a client whose record holds questionnaire pairs
- **THEN** the input starts with the questionnaire section, and the questionnaire appears nowhere else in the input

#### Scenario: Client with no stored questionnaire
- **WHEN** the planner runs for a client whose record holds no questionnaire pairs
- **THEN** the input has no questionnaire section and starts with the document type requirements

#### Scenario: The questionnaire is not in the instructions
- **WHEN** the planner runs for a client with a stored questionnaire and for a client without one, on the same local day and for the same tax year
- **THEN** the two system instructions are identical and contain none of the client's answers

#### Scenario: Client with a questionnaire
- **WHEN** the planner runs for a client with stored questionnaire pairs
- **THEN** the input shows the questionnaire, then the document type requirements, then the old conversation

#### Scenario: No separate files section
- **WHEN** the planner runs for a client who sent files with messages 2 and 9, where message 9 came after the agent's last message
- **THEN** the files of message 2 appear under message 2 in the old conversation, the files of message 9 appear under message 9 in the new client messages, and the input has no FILES section

#### Scenario: The clock is after the document list
- **WHEN** the planner runs for a client with a document list, a collection deadline and an enabled WhatsApp channel
- **THEN** the required documents section appears before the collection deadline, the WhatsApp channel and the per-request facts, and the per-request facts appear directly before the new client messages

#### Scenario: The deadline is the last stable section
- **WHEN** the planner runs for a client with a document list, a website download, a collection deadline, an unsent draft and an enabled WhatsApp channel
- **THEN** the collection deadline appears directly after the website downloads section and before the unsent drafts, and the cache mark of the stable sections is at the end of the collection deadline

#### Scenario: Client with no due date
- **WHEN** the planner runs for a client with no due date
- **THEN** the input has no collection deadline section, and the cache mark of the stable sections is at the end of the last stable section that is present

#### Scenario: Only the clock moved
- **WHEN** two runs for one client happen an hour apart on the same UTC day, with no new message and no change in the client's record
- **THEN** the input of the second run is identical to the first up to the end of the stable sections

#### Scenario: The day changed
- **WHEN** two runs for one client with a collection deadline happen on two different UTC days, with no new message and no change in the client's record
- **THEN** the input of the second run is identical to the first up to the start of the collection deadline section, and the collection deadline shows the new number of days left

### Requirement: Each section of the planner's input is its own block
On an Anthropic model, the planner's input SHALL be sent as a list of blocks in which every section is a block of its own: the submitted questionnaire, the document type requirements, every message of the old conversation, every stable section, every volatile section, and the new client messages section. No block SHALL hold two sections, except that the line that closes the old conversation opens the block of the first section after it, and the line that opens the old conversation is in the block of its first message (or is a block of its own when the old conversation holds no message).

Cutting the input into blocks SHALL NOT change its text: the blocks joined in order SHALL be byte-identical to the input as it was before this change. A block SHALL end exactly where its section ends; the empty line between two sections SHALL open the later block.

The cache marks SHALL stay at the same places in the text: the end of the last message of the old conversation, the end of the last stable section, and the end of the newest message of the request. A request SHALL carry no more cache marks than before this change.

#### Scenario: Client with a full record
- **WHEN** the planner runs on an Anthropic model for a client with a questionnaire, 10 old messages, the sections client identity, intake status, team questions, required documents, website downloads and collection deadline, the sections WhatsApp channel and run context, and one new message
- **THEN** the request's input has 21 blocks: 2 for the questionnaire and the type requirements, 10 for the old messages, 6 for the stable sections, 2 for the volatile sections and 1 for the new messages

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
- **WHEN** two planner runs for one client happen four minutes apart on the same UTC day on an Anthropic model, with no new message and no change in the client's record
- **THEN** the first turn of the second run records cached tokens that cover every block up to and including the last stable section, as before this change
