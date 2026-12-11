## MODIFIED Requirements

### Requirement: The planner's input is ordered by how often each part changes
The planner's input SHALL consist of eight parts, in this order:

1. **The submitted questionnaire**: the question and answer pairs stored on the client at enrollment, in their own fenced section. This part SHALL be present only when the client has stored pairs. It SHALL be in the input and never in the system instructions.
2. **The document type requirements**: the DOCUMENT TYPE REQUIREMENTS section (see "Type requirements are listed once, in a section that never changes"). This part SHALL be present whenever a tax year is known for the client. It SHALL be in the input and never in the system instructions.
3. **The WhatsApp templates**: the WHATSAPP TEMPLATES section (see "The planner reads the templates in a section of their own" in `whatsapp-templates`). This part SHALL be present whenever the WhatsApp channel of the client is usable.
4. **The collection deadline**: the COLLECTION DEADLINE section, with the date and the number of days left. This part SHALL be present only when the client has a due date.
5. **The old conversation**: every delivered message of the client's thread up to and including the agent's last delivered outbound message, oldest first, each followed by the files that came with it. When the agent has not delivered any message yet, this part holds no message.
6. **The stable sections**: the sections that change only when the client's record changes, in this order: client identity, intake status, team questions, required documents, document fetch. Each is present under the same rules as before this change.
7. **The volatile sections**: the sections that change on most runs, in this order: unsent drafts, verification results, WhatsApp channel, per-request facts. Each is present under the same rules as before this change.
8. **The new client messages**: every delivered message after the agent's last delivered outbound message, oldest first, each followed by the files that came with it, then the closing line that tells the model to decide now. When there is none, the section says so.

Nothing SHALL come after the new client messages except that closing line. No stable section SHALL show a fact that depends on the time of the run. The collection deadline shows the number of days left, which changes once per UTC day. It SHALL stand after the document type requirements and the WhatsApp templates, and directly before the old conversation. The WhatsApp templates SHALL stand directly after the document type requirements: they are the same for every client of the agent type and change for a client once, after the first contact, so they stand before every part that changes more often. The day changes at night, close to the time the calendar of the system instructions changes, and that change already ends every cached start of the request once a night; so the old conversation and the stable sections, which now come after the deadline, lose their cache at most one more time per night, at a time when runs are rare. The text of every section SHALL be the same as before this change; only the order of the sections changes. Message numbers SHALL run continuously across the old conversation and the new client messages. The instructions SHALL name the two message sections and state that together they are the message thread, and that the new client messages are the ones waiting for an answer. The instructions SHALL state that the submitted questionnaire, when one was submitted, is the first section of the input. The input SHALL NOT carry a separate section that lists files.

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
- **THEN** the required documents section appears before the WhatsApp channel and the per-request facts, and the per-request facts appear directly before the new client messages

#### Scenario: The deadline is the last stable section
- **WHEN** the planner runs for a client with a document list, a website download, a collection deadline, an unsent draft and an enabled WhatsApp channel
- **THEN** this no longer holds: the collection deadline is not a stable section, and the last stable section is the website downloads section (see "The deadline is before the old conversation")

#### Scenario: The deadline is before the old conversation
- **WHEN** the planner runs for a client with a document list, a website download, a collection deadline, an unsent draft and an enabled WhatsApp channel
- **THEN** the collection deadline appears after the document type requirements and the WhatsApp templates and directly before the old conversation, the website downloads section is directly before the unsent drafts, and the cache mark of the stable sections is at the end of the website downloads section

#### Scenario: Client with no due date
- **WHEN** the planner runs for a client with no due date
- **THEN** the input has no collection deadline section, and the cache mark of the stable sections is at the end of the last stable section that is present

#### Scenario: Only the clock moved
- **WHEN** two runs for one client happen an hour apart on the same UTC day, with no new message and no change in the client's record
- **THEN** the input of the second run is identical to the first up to the end of the stable sections

#### Scenario: The day changed
- **WHEN** two runs for one client with a collection deadline happen on two different UTC days, with no new message and no change in the client's record
- **THEN** the input of the second run is identical to the first up to the start of the collection deadline section, the collection deadline shows the new number of days left, and the old conversation and every stable section have the same text as in the first run

#### Scenario: The templates are before the deadline and the old conversation
- **WHEN** the planner runs for a client with an enabled WhatsApp channel, one approved template and a collection deadline
- **THEN** the WHATSAPP TEMPLATES section appears directly after the document type requirements and directly before the collection deadline, and the WHATSAPP CHANNEL section appears among the volatile sections and lists no template

#### Scenario: The window closes between two runs
- **WHEN** two runs for one client happen with no change in the client's record and no change of the templates, and the 24-hour window is open in the first run and closed in the second
- **THEN** the WHATSAPP TEMPLATES section, the old conversation and every stable section have the same text in both inputs, and only the WHATSAPP CHANNEL section differs among the WhatsApp sections

#### Scenario: A document changes status
- **WHEN** a pending document becomes approved between two runs of one client
- **THEN** the input of the second run is identical to the first up to the end of the old conversation, and that start holds the WHATSAPP TEMPLATES section

### Requirement: The old conversation is byte-identical between runs
The text of the submitted questionnaire (when one is stored), followed by the text of the document type requirements, followed by the WhatsApp templates, followed by the collection deadline (when the client has a due date), followed by the text of the old conversation in one planner run SHALL appear unchanged, byte for byte, as the beginning of the input of every later run for the same client, as long as no earlier message changed state, no file of an earlier message changed its lines, the stored questionnaire was not replaced, and, for a client with a due date, the UTC day and the due date did not change. A message in the old conversation SHALL show only: its number, its delivery time, its channel, its sender, its message id (inbound), its subject (email), its text (or the withheld / waiting-for-safety-check marker), the security note for instruction-like text, and the lines of the files that came with it (see "Files are listed under the message they came with"). It SHALL NOT show any fact that depends on the time of the run, and nothing that depends on the state of a document other than those file lines. The questionnaire section SHALL NOT show any fact that depends on the time of the run, on the state of a document, or on the messages of the thread.

A change of state of an earlier message (a message that was waiting for its safety check and is now shown or withheld) MAY change the old conversation once. A re-fired kickoff that replaces the stored questionnaire MAY change the questionnaire section once. A change of the catalog by a deploy MAY change the document type requirements once. The first delivered message to a client, and a change of the approved templates by the admin, MAY change the WhatsApp templates once. For a client with a due date, a new UTC day or a new due date MAY change the collection deadline once; the text of the old conversation after it stays the same. A change in the lines of a file of an earlier message (its analysis finished after the message was answered, the file was split, its match was set or dropped, it was quarantined) MAY change the old conversation from that message on, once; the input SHALL always show the current lines of the file. Each of these SHALL affect only the cost of the next run, never its content rules.

#### Scenario: A new exchange is appended
- **WHEN** a run's old conversation holds messages 1–8, and the next run's old conversation holds messages 1–10
- **THEN** the text of messages 1–8 in the second input is identical to the first, and starts at the same byte of the input

#### Scenario: A file is verified between two runs
- **WHEN** a file the client sent with message 5 is analysed and matched between two runs, and message 5 is in the old conversation of both
- **THEN** messages 1–4 are identical in both inputs and start at the same byte, message 5 shows the new file lines, and the run after that starts with the same bytes as the second one

#### Scenario: No file changes between two runs
- **WHEN** the client sent files with messages 2 and 5, both runs have them in the old conversation, and no file line changed
- **THEN** the old conversation of the first run, with its file lines, opens the second input unchanged

#### Scenario: The clock moves
- **WHEN** two runs for one client happen an hour apart with no new message
- **THEN** the old conversation is identical in both inputs

#### Scenario: A document is settled between two runs of a client with a questionnaire
- **WHEN** a client with a stored questionnaire has a document approved between two runs, and one more exchange is delivered
- **THEN** the questionnaire section, the document type requirements and the messages of the first run's old conversation open the second input unchanged

#### Scenario: The questionnaire is replaced
- **WHEN** a re-fired kickoff stores different questionnaire pairs between two runs
- **THEN** the next input starts with the new questionnaire, and the run after it starts with the same bytes as that one

#### Scenario: A document changes status
- **WHEN** a pending document becomes approved, and another becomes `not_required`, between two runs
- **THEN** the document type requirements are identical in both inputs

#### Scenario: A first document of a new type
- **WHEN** the client gets a first document of a type between two runs, and one more exchange is delivered
- **THEN** the questionnaire section, the document type requirements and the messages of the first run's old conversation open the second input unchanged

#### Scenario: The day changes for a client with a due date
- **WHEN** two runs for one client with a due date happen on two different UTC days, with no new message
- **THEN** the collection deadline shows the new number of days left, the text of the old conversation is identical in both inputs, and a third run on the second day starts with the same bytes as the second one

### Requirement: Each section of the planner's input is its own block
On an Anthropic model, the planner's input SHALL be sent as a list of blocks in which every section is a block of its own: the submitted questionnaire, the document type requirements, the WhatsApp templates, the collection deadline, every message of the old conversation, every stable section, every volatile section, and the new client messages section. No block SHALL hold two sections, except that the line that closes the old conversation opens the block of the first section after it, and the line that opens the old conversation is in the block of its first message (or is a block of its own when the old conversation holds no message).

Cutting the input into blocks SHALL NOT change its text: the blocks joined in order SHALL be byte-identical to the input as it was before this change. A block SHALL end exactly where its section ends; the empty line between two sections SHALL open the later block.

The cache marks SHALL stay at the same places in the text: the end of the last message of the old conversation, the end of the last stable section, and the end of the newest message of the request. A request SHALL carry no more cache marks than before this change.

#### Scenario: Client with a full record
- **WHEN** the planner runs on an Anthropic model for a client with a questionnaire, WhatsApp templates, a collection deadline, 10 old messages, the sections client identity, intake status, team questions, required documents and website downloads, the sections WhatsApp channel and run context, and one new message
- **THEN** the request's input has 22 blocks: 2 for the questionnaire and the type requirements, 1 for the WhatsApp templates, 1 for the collection deadline, 10 for the old messages, 5 for the stable sections, 2 for the volatile sections and 1 for the new messages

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
