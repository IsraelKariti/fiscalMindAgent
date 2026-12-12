## MODIFIED Requirements

### Requirement: The planner's input is ordered by how often each part changes
The planner's input SHALL consist of eight parts, in this order:

1. **The submitted questionnaire**: the question and answer pairs stored on the client at enrollment, in their own fenced section. This part SHALL be present only when the client has stored pairs. It SHALL be in the input and never in the system instructions.
2. **The document type requirements**: the DOCUMENT TYPE REQUIREMENTS section (see "Type requirements are listed once, in a section that never changes"). This part SHALL be present whenever a tax year is known for the client. It SHALL be in the input and never in the system instructions.
3. **The WhatsApp templates**: the WHATSAPP TEMPLATES section (see "The planner reads the templates in a section of their own" in `whatsapp-templates`). This part SHALL be present whenever the WhatsApp channel of the client is usable.
4. **The collection deadline**: the COLLECTION DEADLINE section, with the date and the number of days left. This part SHALL be present only when the client has a due date.
5. **The old conversation**: every delivered message of the client's thread up to and including the agent's last delivered outbound message, oldest first, each followed by the files that came with it. When the agent has not delivered any message yet, this part holds no message.
6. **The stable sections**: the sections that change only when the client's record changes, in this order: client identity, intake questions and answers (only for an agent type with intake questions), required documents, intake status, website downloads, questions to the team. Each is present under the same rules as before this change. The intake status SHALL stand after the intake questions and after the required documents: it is a summary computed from these two lists, so the agent reads both lists first and the summary after them. The website downloads SHALL stand directly after the intake status, so the four connected sections (intake questions, required documents, intake status, website downloads) stand together. The questions to the team SHALL be the last stable section: they are a separate topic, and a question that is asked or closed then writes no other stable section again.
7. **The volatile sections**: the sections that change on most runs, in this order: verification results, WhatsApp channel, per-request facts. Each is present under the same rules as before this change; the verification results follow "A file check result stays in the input until a message is delivered" in `verification-reply`. The input SHALL NOT hold a section of the agent's unsent drafts.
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
- **WHEN** the planner runs for a client with a document list, a website download, a collection deadline, a file check result that waits for a delivered message and an enabled WhatsApp channel
- **THEN** this no longer holds: the collection deadline is not a stable section, and the last stable section is the website downloads section (see "The deadline is before the old conversation")

#### Scenario: The deadline is before the old conversation
- **WHEN** the planner runs for a client with a document list, a website download, a collection deadline, a file check result that waits for a delivered message and an enabled WhatsApp channel
- **THEN** the collection deadline appears after the document type requirements and the WhatsApp templates and directly before the old conversation, the website downloads section is directly before the verification results, and the cache mark of the stable sections is at the end of the website downloads section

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

#### Scenario: The status stands after the two lists
- **WHEN** the planner runs for an annual report client that has every stable section
- **THEN** the stable sections are, in order: CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, REQUIRED DOCUMENTS, INTAKE STATUS, WEBSITE DOWNLOADS, QUESTIONS TO THE TEAM

#### Scenario: An agent type with no intake questions
- **WHEN** the planner runs for a declaration of capital client that has every stable section
- **THEN** the stable sections are, in order: CLIENT IDENTITY, REQUIRED DOCUMENTS, INTAKE STATUS, WEBSITE DOWNLOADS, QUESTIONS TO THE TEAM

#### Scenario: Client with a question to the team
- **WHEN** the planner runs for a client with a document list, a website download and one question to the team
- **THEN** the last stable section is QUESTIONS TO THE TEAM, and the cache mark of the stable sections is at its end

#### Scenario: Client with no website download and no question to the team
- **WHEN** the planner runs for a client with a document list, no website download and no question to the team
- **THEN** the last stable section is INTAKE STATUS, and the cache mark of the stable sections is at its end

#### Scenario: Only the place changes
- **WHEN** the planner builds the input of one client and one clock before and after this change
- **THEN** the INTAKE STATUS section and the REQUIRED DOCUMENTS section hold the same text, character for character, and only their order differs
