## ADDED Requirements

### Requirement: Type requirements are listed once, in a section that only grows
The planner's input SHALL carry a platform-written section named DOCUMENT TYPE REQUIREMENTS, fenced like the other platform sections. The section SHALL open with one line that says what it holds and that document lines refer to its entries by type key. After that line it SHALL hold one entry per document type: the type's key and the requirements paragraph of the type for the client's tax year.

A type SHALL get an entry the first time a planner query of the client holds a document line that refers to it. From then on the entry SHALL appear in every later query of the client, in the same position, also when no document of that type is required any more. A new entry SHALL be added after all existing entries. The section SHALL be absent as long as the client has no entry. The section SHALL NOT show any fact that depends on the time of the run, on the status of a document, or on the messages of the thread.

The system instructions SHALL NOT change because of this section.

#### Scenario: Two documents of one type
- **WHEN** the client has two pending documents of the bank balance type
- **THEN** the section holds one bank balance entry

#### Scenario: A new type appears
- **WHEN** the section holds entries for bank balance and pension, and the client then gets a first document of the mortgage type
- **THEN** the next query holds the bank balance and pension entries unchanged and in the same order, followed by the mortgage entry

#### Scenario: A document is no longer required
- **WHEN** the client's only pension document becomes `not_required`
- **THEN** the pension entry stays in the section at the same position

#### Scenario: Client with no entry yet
- **WHEN** no document line of the client refers to a type
- **THEN** the input has no DOCUMENT TYPE REQUIREMENTS section

#### Scenario: Instructions are untouched
- **WHEN** the planner runs for a client with the section and for a client without it, on the same local day and for the same tax year
- **THEN** the two system instructions are identical, and identical to the instructions before this change

## MODIFIED Requirements

### Requirement: The planner's input is ordered by how often each part changes
The planner's input SHALL consist of five parts, in this order:

1. **The submitted questionnaire**: the question and answer pairs stored on the client at enrollment, in their own fenced section. This part SHALL be present only when the client has stored pairs. It SHALL be in the input and never in the system instructions.
2. **The document type requirements**: the DOCUMENT TYPE REQUIREMENTS section (see "Type requirements are listed once, in a section that only grows"). This part SHALL be present only when the client has at least one entry. It SHALL be in the input and never in the system instructions.
3. **The old conversation**: every delivered message of the client's thread up to and including the agent's last delivered outbound message, oldest first. When the agent has not delivered any message yet, this part holds no message.
4. **The per-run part**: every other section of the input (per-request facts, required documents, files, client identity, intake status, collection deadline, WhatsApp channel, document fetch, unsent drafts, team questions, verification results), each present under the same rules as before this change.
5. **The new client messages**: every delivered message after the agent's last delivered outbound message, oldest first, followed by the closing line that tells the model to decide now. When there is none, the section says so.

Nothing SHALL come after the new client messages except that closing line. Message numbers SHALL run continuously across the old conversation and the new client messages. The instructions SHALL name the two message sections and state that together they are the message thread, and that the new client messages are the ones waiting for an answer. The instructions SHALL state that the submitted questionnaire, when one was submitted, is the first section of the input.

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
- **THEN** the input has no questionnaire section and starts with the document type requirements, or with the old conversation when the client has no entry

#### Scenario: The questionnaire is not in the instructions
- **WHEN** the planner runs for a client with a stored questionnaire and for a client without one, on the same local day and for the same tax year
- **THEN** the two system instructions are identical and contain none of the client's answers

#### Scenario: Client with a questionnaire and type entries
- **WHEN** the planner runs for a client with stored questionnaire pairs and two type entries
- **THEN** the input shows the questionnaire, then the document type requirements, then the old conversation

### Requirement: The old conversation is byte-identical between runs
The text of the submitted questionnaire (when one is stored), followed by the text of the document type requirements (when the client has an entry), followed by the text of the old conversation in one planner run SHALL appear unchanged, byte for byte, as the beginning of the input of every later run for the same client, as long as no earlier message changed state, the stored questionnaire was not replaced, and no type entry was added. A message in the old conversation SHALL show only: its number, its delivery time, its channel, its sender, its message id (inbound), its subject (email), its text (or the withheld / waiting-for-safety-check marker), and the security note for instruction-like text. It SHALL NOT show anything about attached files, and it SHALL NOT show any fact that depends on the time of the run or on the state of a document. The questionnaire section SHALL NOT show any fact that depends on the time of the run, on the state of a document, or on the messages of the thread.

A change of state of an earlier message (a message that was waiting for its safety check and is now shown or withheld) MAY change the old conversation once. A re-fired kickoff that replaces the stored questionnaire MAY change the questionnaire section once. A first document of a new type MAY add one entry at the end of the document type requirements once; the questionnaire and the entries before the new one SHALL stay unchanged. A change of the catalog's requirements paragraph by a deploy MAY change the document type requirements once. Each of these SHALL affect only the cost of the next run, never its content rules.

#### Scenario: A new exchange is appended
- **WHEN** a run's old conversation holds messages 1–8, and the next run's old conversation holds messages 1–10
- **THEN** the text of messages 1–8 in the second input is identical to the first, and starts at the same byte of the input

#### Scenario: A file is verified between two runs
- **WHEN** a file the client sent with message 5 is analysed and matched between two runs
- **THEN** the text of message 5 in the old conversation is the same in both runs, and the new analysis appears only in the FILES section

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
- **WHEN** the client gets a first document of a type between two runs
- **THEN** the second input starts with the same questionnaire and the same earlier entries, then holds the new entry, and the run after it starts with the same bytes as that one

### Requirement: Cache hits on consecutive Anthropic planner runs for one client
When two planner runs for the same client run on an Anthropic model within the cache lifetime of the admin setting, and no earlier message changed state, the stored questionnaire was not replaced and no type entry was added between them, the second run's recorded cached tokens on its first turn SHALL cover the tool definitions, the instructions, the submitted questionnaire (when one is stored), the document type requirements (when the client has an entry) and the first run's old conversation.

When one planner run takes more than one model turn on an Anthropic model, every turn after the first SHALL record cached tokens that cover the whole request of the turn before it.

#### Scenario: Two runs four minutes apart
- **WHEN** a client's message triggers a planner run, the agent answers, and the client's next message triggers another run four minutes later
- **THEN** the first turn of the second run records cached tokens at least the size of the tools, the instructions and the first run's old conversation

#### Scenario: Two runs of a client with a questionnaire
- **WHEN** a client with a stored questionnaire triggers two planner runs four minutes apart, and the agent delivered a message before the first of them
- **THEN** the first turn of the second run records cached tokens at least the size of the tools, the instructions, the questionnaire section and the first run's old conversation

#### Scenario: Two runs of a client with type entries
- **WHEN** a client with three type entries triggers two planner runs four minutes apart with no new type between them, and the agent delivered a message before the first of them
- **THEN** the first turn of the second run records cached tokens at least the size of the tools, the instructions, the document type requirements and the first run's old conversation

#### Scenario: Three-turn run
- **WHEN** a planner run takes three model turns
- **THEN** turn 2 records cached tokens that cover everything turn 1 sent, and turn 3 records cached tokens that cover everything turn 2 sent

#### Scenario: Another client in between
- **WHEN** the planner runs for client A, then for client B, then again for client A within the cache lifetime
- **THEN** the second run for client A still reads client A's old conversation from the cache
