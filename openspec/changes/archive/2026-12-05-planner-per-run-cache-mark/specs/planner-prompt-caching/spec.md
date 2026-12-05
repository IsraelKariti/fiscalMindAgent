## MODIFIED Requirements

### Requirement: Per-request facts are given in a platform-written section of the input
The planner's input SHALL contain a platform-written section, fenced like the other platform sections, that states: the accountant's name, the client's name and WhatsApp number, the engagement start date, the current date and time in UTC and in the accountant's local timezone (naming the timezone), and the time since the last message (or that none was sent yet). The section SHALL be the last section of the volatile sections of the input, directly before the new client messages (see "The planner's input is ordered by how often each part changes"). The section SHALL NOT contain the upcoming-dates calendar. The instructions SHALL point to this section by its name wherever they refer to those facts (the agent's identity, the goal, the self-introduction, the "later than now" rule for `send_at`). The calendar rule in the instructions SHALL point to the calendar at the end of the instructions. The day the calendar marks as today SHALL be the same day as the local date stated in this section.

#### Scenario: Self-introduction uses the accountant's name
- **WHEN** the client asks who is writing
- **THEN** the planner introduces itself as the digital assistant of the accountant's office using the name given in the per-request section, never a personal name

#### Scenario: send_at still comes from the calendar
- **WHEN** the planner schedules a follow-up
- **THEN** the date it writes is a line copied from the calendar at the end of the instructions, later than the local time stated in the per-request section

#### Scenario: A run just after local midnight
- **WHEN** the planner runs at 00:05 local time
- **THEN** the calendar's first line is the new day, marked as today, and the per-request section states the same local date

#### Scenario: The section comes after the old conversation
- **WHEN** the planner runs for a client who already exchanged messages with the agent
- **THEN** the per-request section appears after every other platform section of the input, and the only section after it is the new client messages

### Requirement: The planner's input is ordered by how often each part changes
The planner's input SHALL consist of six parts, in this order:

1. **The submitted questionnaire**: the question and answer pairs stored on the client at enrollment, in their own fenced section. This part SHALL be present only when the client has stored pairs. It SHALL be in the input and never in the system instructions.
2. **The document type requirements**: the DOCUMENT TYPE REQUIREMENTS section (see "Type requirements are listed once, in a section that never changes"). This part SHALL be present whenever a tax year is known for the client. It SHALL be in the input and never in the system instructions.
3. **The old conversation**: every delivered message of the client's thread up to and including the agent's last delivered outbound message, oldest first, each followed by the files that came with it. When the agent has not delivered any message yet, this part holds no message.
4. **The stable sections**: the sections that change only when the client's record changes, in this order: client identity, intake status, team questions, required documents, document fetch. Each is present under the same rules as before this change.
5. **The volatile sections**: the sections that change on most runs, in this order: unsent drafts, verification results, collection deadline, WhatsApp channel, per-request facts. Each is present under the same rules as before this change.
6. **The new client messages**: every delivered message after the agent's last delivered outbound message, oldest first, each followed by the files that came with it, then the closing line that tells the model to decide now. When there is none, the section says so.

Nothing SHALL come after the new client messages except that closing line. No stable section SHALL show a fact that depends on the time of the run. The text of every section SHALL be the same as before this change; only the order of the sections changes. Message numbers SHALL run continuously across the old conversation and the new client messages. The instructions SHALL name the two message sections and state that together they are the message thread, and that the new client messages are the ones waiting for an answer. The instructions SHALL state that the submitted questionnaire, when one was submitted, is the first section of the input. The input SHALL NOT carry a separate section that lists files.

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

#### Scenario: Only the clock moved
- **WHEN** two runs for one client happen an hour apart, with no new message and no change in the client's record
- **THEN** the input of the second run is identical to the first up to the end of the stable sections

## ADDED Requirements

### Requirement: Cache hits on the stable sections between runs of one client
When two planner runs for the same client run on an Anthropic model within the cache lifetime of the admin setting, the old conversation of the second run is the same as the first run's, and no stable section changed between them, the second run's recorded cached tokens on its first turn SHALL also cover the stable sections, and its cache write SHALL NOT hold them.

When a stable section changed between the two runs, or the old conversation grew, the second run SHALL still read from the cache everything it read before this change (the tools, the instructions, the questionnaire, the document type requirements and the first run's old conversation).

#### Scenario: Two runs with the same document list
- **WHEN** a client's message triggers a planner run that ends without a delivered message, and the client's next message triggers another run four minutes later with no change in the document list
- **THEN** the first turn of the second run records cached tokens that cover the required documents section, and its cache write holds only the volatile sections and the new client messages

#### Scenario: A document changed status between two runs
- **WHEN** a pending document becomes approved between two planner runs four minutes apart
- **THEN** the first turn of the second run still records cached tokens that cover the tools, the instructions, the document type requirements and the first run's old conversation, and its cache write holds the stable sections

#### Scenario: The agent answered between two runs
- **WHEN** the agent delivers a message between two planner runs, so the old conversation of the second run is longer
- **THEN** the first turn of the second run records cached tokens that cover the first run's old conversation, as before this change

#### Scenario: Client with no earlier message
- **WHEN** the planner runs twice for a client to whom the agent has not delivered any message, with no change in the client's record
- **THEN** the first turn of the second run records cached tokens that cover the stable sections
