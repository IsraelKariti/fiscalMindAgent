# planner-prompt-caching Specification

## Purpose

Defines how the planner's request is laid out so that provider prompt caches can serve its fixed instructions: the instructions and tool definitions carry nothing that differs between clients or calls, every per-request fact is given in a platform-written section of the input, and the input is ordered by how often each part changes, so the cache can also serve the earlier conversation of a client.

## Requirements

### Requirement: The planner's fixed instructions are identical across calls
The planner's system instructions SHALL be byte-identical for every planner call of every client whose declaration is for the same tax year, when the calls run on the same calendar day in the accountant's local timezone. They SHALL NOT contain the accountant's name, the client's name or phone number, the engagement start date, the current time, the time since the last message, or the per-request fence token. They SHALL contain the upcoming-dates calendar, which starts at the current local day and marks it as today. The calendar SHALL be the last part of the instructions, so that everything before it is identical on every day.

#### Scenario: Two clients of different accountants
- **WHEN** the planner runs for a client of accountant A and then for a client of accountant B on the same local day, both declaring for the same tax year
- **THEN** the two system instructions are identical

#### Scenario: The same client twice on one day
- **WHEN** the planner runs for one client in the morning and again in the evening of the same local day
- **THEN** the two system instructions are identical, and the current time of each run is given in the input

#### Scenario: The same client on two days
- **WHEN** the planner runs for one client on Monday and again on Tuesday
- **THEN** the two system instructions differ only in the calendar at their end, and the text before the calendar is identical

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

### Requirement: The fence token is stated in the input, not in the instructions
The untrusted-data rule in the instructions SHALL identify the request's fence token as the code inside the square brackets of the first line of the input, and SHALL NOT embed the token itself. The first line of the input SHALL be the opening fence of the first section of the input and SHALL carry that token. Every section of one planner input SHALL carry the same token.

The planner's token SHALL be fixed per client: every planner run for one client carries the same token, and two clients carry different tokens. The token SHALL be derived from the client's id with a server-side secret, so that it cannot be computed from anything a client knows. The token SHALL NOT be stored in the database and SHALL NOT be shown on any screen other than inside a recorded prompt. Other stages keep their own tokens and are not affected.

#### Scenario: Forged fence inside a client message
- **WHEN** a client message contains a line that looks like a section boundary with a different code
- **THEN** the planner treats that line as raw data, because only lines bearing the code from the first line of the input are boundaries

#### Scenario: Two runs for one client
- **WHEN** the planner runs twice for the same client
- **THEN** both inputs carry the same token on every section boundary

#### Scenario: Two clients
- **WHEN** the planner runs for two different clients
- **THEN** the two inputs carry different tokens

#### Scenario: Client with no messages yet
- **WHEN** the planner runs for a client with no delivered message
- **THEN** the first line of the input is still an opening fence that carries the client's token

### Requirement: Cache hits on consecutive OpenAI planner calls
When two planner calls run on an OpenAI model within the provider's cache lifetime, the second call's recorded cached tokens SHALL cover the fixed instructions and tool definitions (at least 15,000 tokens with the current prompt), whichever client each call is for and whatever each client's state is.

#### Scenario: Two client messages a minute apart
- **WHEN** a client's message triggers a planner call and a second message a minute later triggers another
- **THEN** the second call's `cached_tokens` is at least the size of the fixed instructions plus tools

#### Scenario: Different clients back to back
- **WHEN** the planner runs for one client and, a minute later, for another client
- **THEN** the second call's `cached_tokens` is at least the size of the fixed instructions plus tools

### Requirement: The fixed document-fetch rules are part of the instructions
The rules of the document fetch that do not depend on the client or on the call SHALL be part of the planner's system instructions: the meaning of each fetch action (`client_agreed`, `start_login`, `cancel`), the rule for several documents at one site, the rule that the client passes the code on WhatsApp, and the rule for continuing a conversation on WhatsApp. The instructions SHALL state that these rules apply only when a WEBSITE DOWNLOADS section appears in the input. The WEBSITE DOWNLOADS section of the input SHALL carry only per-client state: for each site its documents and their status, the fetch status, where the site sends the code, the note for the current status, and the actions allowed now. The section SHALL NOT repeat the fixed rules, and it SHALL be absent when no site applies to the client.

#### Scenario: Client with a fetch site
- **WHEN** the planner runs for a client who has one site available for fetching
- **THEN** the input's WEBSITE DOWNLOADS section holds that site's block and no explanation of what the fetch actions mean, and the system instructions hold that explanation

#### Scenario: Client with no fetch site
- **WHEN** the planner runs for a client with no site available and no fetch in progress
- **THEN** the input has no WEBSITE DOWNLOADS section, and the system instructions are identical to those of a client who has one

#### Scenario: Fetch behavior is unchanged
- **WHEN** a client with a fetch site agrees to the fetch and is active on WhatsApp
- **THEN** the planner answers with the same fetch action and the same kind of message as before the rules moved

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

### Requirement: The planner never sends its section code to anyone
A planner answer whose outgoing text (a message to the client, a WhatsApp template variable, or a question to the client's team) contains the client's fence token SHALL be refused by the code checks of that turn, in the same way as any other refused call: the call is answered with a refusal result, nothing is sent, and the refusal is recorded in the trace.

#### Scenario: Message that repeats the code
- **WHEN** the planner calls the send tool with a text that contains the client's fence token
- **THEN** the call is refused, no message is drafted, and the trace row of that turn names the reason

#### Scenario: Normal message
- **WHEN** the planner calls the send tool with a text that does not contain the token
- **THEN** this check does not change the outcome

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

### Requirement: Type requirements are listed once, in a section that never changes
The planner's input SHALL carry a platform-written section named DOCUMENT TYPE REQUIREMENTS, fenced like the other sections. The section SHALL open with one line that says what it holds and that document lines refer to its entries by type key. After that line it SHALL hold one entry for every document type of the catalog, in the catalog's order: the type's key and the requirements paragraph of the type for the client's tax year.

The section SHALL be identical in every planner query of a client, and identical for two clients who declare for the same tax year, apart from the fence token. It SHALL NOT depend on which documents the client has, on the status of a document, on the messages of the thread or on the time of the run. Nothing about the section SHALL be stored per client. The section SHALL be absent only when no tax year is known for the client.

The system instructions SHALL NOT change because of this section.

#### Scenario: Client with two document types
- **WHEN** the client has documents of the bank balance and pension types only
- **THEN** the section holds an entry for every type of the catalog, including the types the client has no document of

#### Scenario: Two documents of one type
- **WHEN** the client has two pending documents of the bank balance type
- **THEN** the section holds one bank balance entry

#### Scenario: A new type appears
- **WHEN** the client gets a first document of the mortgage type between two runs
- **THEN** the section is identical in both inputs

#### Scenario: A document is no longer required
- **WHEN** the client's only pension document becomes `not_required`
- **THEN** the section is identical before and after

#### Scenario: Two clients of one tax year
- **WHEN** the planner runs for two clients who declare for the same tax year
- **THEN** the two sections differ only in the fence token

#### Scenario: Instructions are untouched
- **WHEN** the planner runs after this change
- **THEN** the system instructions are identical to the instructions before this change and do not name the section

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

### Requirement: The tool definitions are identical in every planner request
The tool definitions of a planner request SHALL be byte-identical in every planner request of one deployed version: the same tools, in the same order, with the same descriptions and the same parameter schemas, whichever client the request is for and whatever that client's state is. Nothing that differs between clients or between calls SHALL add, remove, reorder or reword a tool.

#### Scenario: A website download becomes available
- **WHEN** the planner runs for a client on an Anthropic model, a website download becomes available for that client, and the planner runs again within the cache lifetime
- **THEN** the tool definitions of the two requests are identical, and the second call's recorded cached tokens cover at least the tools and the fixed instructions

#### Scenario: Two clients in different states
- **WHEN** the planner runs for a client with a website download offered and for a client with none
- **THEN** the tool definitions of the two requests are identical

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
