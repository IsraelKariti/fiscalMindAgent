## ADDED Requirements

### Requirement: Files are listed under the message they came with
The planner's input SHALL list every file the client sent, and every file the platform could not store, directly under the message it came with, in the section that holds that message (the old conversation or the new client messages). For each stored file the lines SHALL show what the FILES section showed before this change: the file id, the name, the pages of a file cut from a larger one, the type and size, and the content-analysis line (including the split, quarantined, fetched-by-the-platform and not-analysed forms, the matched document, and the self-evident marker). For each file that could not be stored the lines SHALL show the same "not available, ask again" line as before. A message with no file of either kind SHALL show its text only. The instructions SHALL state that a message's files are listed under it, and SHALL NOT name a FILES section.

#### Scenario: Message with two files
- **WHEN** the client sent two files with message 5
- **THEN** message 5 shows its text and, under it, both files with their content analysis, and no other place in the input lists them

#### Scenario: Lost file
- **WHEN** a file the client sent with message 7 could not be downloaded after every attempt
- **THEN** message 7 lists it under its text as not available, and the planner asks the client to send it again

#### Scenario: Message with no file
- **WHEN** the client sent message 3 with text only
- **THEN** message 3 shows its text and no attachment lines

#### Scenario: File of a new client message
- **WHEN** the client sent a file with a message that came after the agent's last message
- **THEN** the file is listed under that message in the new client messages section

#### Scenario: Evidence quotes still work
- **WHEN** the planner cites a file id and a message id as evidence for tying a file to a document
- **THEN** both ids are present in the input, the file id under the message that carries the message id, and the code checks accept them as before

## MODIFIED Requirements

### Requirement: The planner's input is ordered by how often each part changes
The planner's input SHALL consist of five parts, in this order:

1. **The submitted questionnaire**: the question and answer pairs stored on the client at enrollment, in their own fenced section. This part SHALL be present only when the client has stored pairs. It SHALL be in the input and never in the system instructions.
2. **The document type requirements**: the DOCUMENT TYPE REQUIREMENTS section (see "Type requirements are listed once, in a section that never changes"). This part SHALL be present whenever a tax year is known for the client. It SHALL be in the input and never in the system instructions.
3. **The old conversation**: every delivered message of the client's thread up to and including the agent's last delivered outbound message, oldest first, each followed by the files that came with it. When the agent has not delivered any message yet, this part holds no message.
4. **The per-run part**: every other section of the input (per-request facts, required documents, client identity, intake status, collection deadline, WhatsApp channel, document fetch, unsent drafts, team questions, verification results), each present under the same rules as before this change.
5. **The new client messages**: every delivered message after the agent's last delivered outbound message, oldest first, each followed by the files that came with it, then the closing line that tells the model to decide now. When there is none, the section says so.

Nothing SHALL come after the new client messages except that closing line. Message numbers SHALL run continuously across the old conversation and the new client messages. The instructions SHALL name the two message sections and state that together they are the message thread, and that the new client messages are the ones waiting for an answer. The instructions SHALL state that the submitted questionnaire, when one was submitted, is the first section of the input. The input SHALL NOT carry a separate section that lists files.

#### Scenario: Client replied after the agent's last message
- **WHEN** the thread holds 8 messages ending with the agent's message, and the client then sends message 9
- **THEN** the input shows messages 1–8 in the old conversation, then the per-run sections, then message 9 as the last section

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

### Requirement: The old conversation is byte-identical between runs
The text of the submitted questionnaire (when one is stored), followed by the text of the document type requirements, followed by the text of the old conversation in one planner run SHALL appear unchanged, byte for byte, as the beginning of the input of every later run for the same client, as long as no earlier message changed state, no file of an earlier message changed its lines, and the stored questionnaire was not replaced. A message in the old conversation SHALL show only: its number, its delivery time, its channel, its sender, its message id (inbound), its subject (email), its text (or the withheld / waiting-for-safety-check marker), the security note for instruction-like text, and the lines of the files that came with it (see "Files are listed under the message they came with"). It SHALL NOT show any fact that depends on the time of the run, and nothing that depends on the state of a document other than those file lines. The questionnaire section SHALL NOT show any fact that depends on the time of the run, on the state of a document, or on the messages of the thread.

A change of state of an earlier message (a message that was waiting for its safety check and is now shown or withheld) MAY change the old conversation once. A re-fired kickoff that replaces the stored questionnaire MAY change the questionnaire section once. A change of the catalog by a deploy MAY change the document type requirements once. A change in the lines of a file of an earlier message (its analysis finished after the message was answered, the file was split, its match was set or dropped, it was quarantined) MAY change the old conversation from that message on, once; the input SHALL always show the current lines of the file. Each of these SHALL affect only the cost of the next run, never its content rules.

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

### Requirement: Cache hits on consecutive Anthropic planner runs for one client
When two planner runs for the same client run on an Anthropic model within the cache lifetime of the admin setting, and no earlier message changed state, no file of an earlier message changed its lines, and the stored questionnaire was not replaced between them, the second run's recorded cached tokens on its first turn SHALL cover the tool definitions, the instructions, the submitted questionnaire (when one is stored), the document type requirements and the first run's old conversation, including the file lines under its messages.

When one planner run takes more than one model turn on an Anthropic model, every turn after the first SHALL record cached tokens that cover the whole request of the turn before it.

#### Scenario: Two runs four minutes apart
- **WHEN** a client's message triggers a planner run, the agent answers, and the client's next message triggers another run four minutes later
- **THEN** the first turn of the second run records cached tokens at least the size of the tools, the instructions, the document type requirements and the first run's old conversation

#### Scenario: Two runs of a client with a questionnaire
- **WHEN** a client with a stored questionnaire triggers two planner runs four minutes apart, and the agent delivered a message before the first of them
- **THEN** the first turn of the second run records cached tokens at least the size of the tools, the instructions, the questionnaire section and the first run's old conversation

#### Scenario: A new document type between two runs
- **WHEN** a client gets a first document of a new type between two planner runs four minutes apart, and the agent delivered a message before the first of them
- **THEN** the first turn of the second run still records cached tokens at least the size of the tools, the instructions, the document type requirements and the first run's old conversation

#### Scenario: Three-turn run
- **WHEN** a planner run takes three model turns
- **THEN** turn 2 records cached tokens that cover everything turn 1 sent, and turn 3 records cached tokens that cover everything turn 2 sent

#### Scenario: Another client in between
- **WHEN** the planner runs for client A, then for client B, then again for client A within the cache lifetime
- **THEN** the second run for client A still reads client A's old conversation from the cache

#### Scenario: A client with files
- **WHEN** a client who sent three files with earlier messages triggers two planner runs four minutes apart, no file line changed between them, and the agent delivered a message before the first of them
- **THEN** the first turn of the second run records cached tokens that cover the file lines under the first run's old conversation, and its cache write does not hold them

## REMOVED Requirements

### Requirement: Files are listed in their own section of the per-run part
**Reason**: The FILES section sat after the old conversation, so all of it was written to the prompt cache again on every planner call, although about 91% of its text is the same as on the call before. Files now sit under their messages, inside the cached start of the input.
**Migration**: See "Files are listed under the message they came with". The file lines are unchanged; only their place moved. Planner calls recorded before this change still hold a FILES section and are shown as recorded.
