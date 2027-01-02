# capital-declaration-formless Specification

## Purpose

The formless capital declaration agent type: a WhatsApp collector of the documents a client's capital declaration needs, for a client who filled no form. It defines how the type is enabled, how its clients are started with no form, how the agent finds out in the conversation which documents the client needs and mixes its questions with its document requests, and which parts of the capital declaration agent it shares.

## Requirements

### Requirement: The platform registers a formless capital declaration agent type
The platform SHALL register a third agent type with the id `capital_declaration_formless`, beside `declaration_of_capital` and `annual_report_assistant`. It is a flavour of the capital declaration group (capability `agent-type-groups`): its Hebrew default name is the name of the group, "הצהרת הון", and its flavour name, shown to admins only, is "ללא שאלון". An admin SHALL be able to enable it for an accountant from the admin panel in the same way as the other two types, and an accountant MAY have it together with `annual_report_assistant`, each with its own client list, WhatsApp number and settings. An accountant SHALL NOT have it turned on together with `declaration_of_capital`. No instance SHALL be switched on by the deploy itself. The deploy SHALL NOT change any instance, client, setting or template of the two existing types, and SHALL NOT move any client to the new type.

#### Scenario: Admin enables the type
- **WHEN** an admin opens the agent activation of an accountant
- **THEN** "הצהרת הון · ללא שאלון" is offered beside "הצהרת הון · עם שאלון" and "דוח שנתי", and enabling it gives that accountant one instance of type `capital_declaration_formless` named "הצהרת הון"

#### Scenario: Two capital declaration agents for one accountant
- **WHEN** an admin asks to enable the type for an accountant whose `declaration_of_capital` agent is turned on
- **THEN** the request is refused, and the accountant still has one capital declaration agent

#### Scenario: Nothing switches on by itself
- **WHEN** the change is deployed
- **THEN** no accountant has an instance of the new type, and every capital declaration and annual report client is exactly as before

### Requirement: Formless clients come from a monday board and are started with no form
The type SHALL be WhatsApp-only and manual-kickoff. Its board mapping SHALL offer the CRM link column, the year column, the file number column, the tax advisor column and the documents status column, and SHALL NOT offer a form link column. A kickoff webhook for a mapped board row SHALL follow the CRM link to read the client's phone, name and id number, read the declaration year from the row, enroll the phone-keyed client when it is new, and start the first message under the same rules as the capital declaration type (startable-state checks, the tax advisor gate, first-message approval, kickoff audit). The kickoff SHALL NOT read any form item, SHALL NOT store questionnaire answers on the client, and SHALL NOT log or treat a missing form link as a fault. A row without a parseable year, without a linked CRM item or without a usable phone SHALL NOT be started. The admin's test client form of this type SHALL show no questionnaire block, and a test client of this type SHALL be stored with no questionnaire answers even when a request carries some.

#### Scenario: Kickoff of a new row
- **WHEN** the kickoff webhook fires for a row whose CRM card has a phone, whose year cell is "2025" and whose tax advisor has an email
- **THEN** a client is enrolled with declaration year 2025, and its first message is drafted (held for approval when the instance's first-message approval is on)

#### Scenario: No form column in the mapping
- **WHEN** the accountant maps a board for a formless capital declaration agent
- **THEN** the mapping form shows no form link column

#### Scenario: A board row that links a form item
- **WHEN** the kickoff fires for a row of a board whose stored mapping still names a form link column with a linked item
- **THEN** the linked item is not read, the client holds no questionnaire answers, and no document type is decided

#### Scenario: Empty advisor cell
- **WHEN** the kickoff fires for a row with an empty tax advisor cell
- **THEN** the client is enrolled, nothing is drafted, and the header shows the missing-advisor notice

### Requirement: Every client starts with the whole capital declaration list open
A new client of the type SHALL be seeded with one open line per document type of the capital declaration's catalog (the same 17 types, with the same keys, names and descriptions, rendered for the client's declaration year), every line in the state "not yet clarified". Nothing SHALL decide a line before the conversation: no form, no import column and no code rule. The questionnaire mapping stage SHALL NOT run for a client of this type.

#### Scenario: A new client's list
- **WHEN** a client of the type is enrolled for declaration year 2025
- **THEN** its document list holds 17 lines in catalog order, all not yet clarified, and the bank line is named for 31.12.2025

#### Scenario: No mapping call
- **WHEN** an admin opens the trace of a client of the type after the kickoff
- **THEN** it holds no `questionnaire_schema_mapping` call and no step of a form intake

### Requirement: The agent finds out in the conversation which documents the client needs
The planner of the type SHALL settle the open lines by asking the client in the chat. Its instructions SHALL tell it to: ask about one subject at a time, in its own words, as a person would write on WhatsApp; take the subjects in the order of the list unless the client raises another subject first; ask a follow-up about the same subject when the answer lacks what a decision needs (how many, at which bank or company); never send the questions as a numbered list or a form, and never ask the client to answer several subjects in one message. A message of the agent SHALL ask about at most one subject that is not yet clarified. When one client message answers several subjects, the agent SHALL decide every one of them in that run and SHALL NOT ask about them again.

#### Scenario: The first question
- **WHEN** a client taps the start button of the intro message and nothing is clarified yet
- **THEN** the agent's reply asks about one subject only, the first of the list, and asks for no document

#### Scenario: An answer that lacks a detail
- **WHEN** the agent asked about bank accounts and the client answers "כן יש לי"
- **THEN** the next message asks how many accounts and at which banks, and asks about no other subject

#### Scenario: The client volunteers two subjects
- **WHEN** the client writes "יש לי דירה ברחובות ורכב אחד, מאזדה 3" in one message
- **THEN** the real estate line and the vehicle line are both decided in that run, and no later message asks whether the client has a property or a car

#### Scenario: The client changes the subject
- **WHEN** the agent asked about a study fund and the client answers "רגע, לגבי המשכנתא שלי" with a question
- **THEN** the agent answers about the mortgage first and returns to the study fund question afterwards

### Requirement: After each answer the agent chooses between the next question and a document request
The conversation of the type SHALL have no stages. After the agent recorded the decision of an answer, it SHALL choose by itself what the next message does: ask for the documents of the subject just confirmed, ask about the next open subject, or do both in one short message. Its instructions SHALL give the considerations for the choice and SHALL leave the choice to the agent: ask for the document now when the client can likely send it at once or offered to; go on to the next question when the document takes time to obtain, and name it so the client can send it later; do not let requests pile up without saying what is still open. No code rule SHALL refuse a document request, a received file or a verification result because lines are still not clarified, and no code rule SHALL refuse a question because requested documents are still missing. The type SHALL have no summary of the answers and no approval step by the client.

#### Scenario: A document asked for at once
- **WHEN** the client confirms one car and the vehicle licence is a paper the client can photograph at once
- **THEN** the agent may ask for the licence in its next message, before every other subject is clarified, and the message is sent

#### Scenario: The next question instead
- **WHEN** the client confirms a pension fund at a named company, and the annual report of the fund takes time to obtain
- **THEN** the agent may name the report as needed and ask about the next subject in the same message

#### Scenario: A file in the middle of the questions
- **WHEN** the client sends a bank balance confirmation while eight subjects are still not clarified
- **THEN** the file is attached to its list item and checked as for a capital declaration client, the agent reports the result, and the questions continue

#### Scenario: No summary, no approval
- **WHEN** the last open subject is clarified
- **THEN** the agent sends no summary of the answers and asks for no approval; it goes on with the documents that are still missing

### Requirement: An answer is kept as the decision of its line, with the client's words
An answer of the client SHALL be recorded the way the capital declaration agent records a clarification: the line of the subject becomes "not required" or "required" with the list items the answer names, and the decision carries the inbound message and the exact quote it rests on. Every evidence rule of the capital declaration planner SHALL hold unchanged: a decision without a real quote from a stored inbound message is refused, a general "nothing else" does not cover a subject the client was not asked about, and a file alone decides nothing except a report that is evident by itself. The documents tab SHALL show every decided line with its quote, as for a capital declaration client. The type SHALL have no separate list of questions and answers: no answers tab, no answers file and no questionnaire tab.

#### Scenario: A "no" with its quote
- **WHEN** the client answers "אין לי קרן השתלמות" and the agent decides the study fund line as not required
- **THEN** the documents tab shows the line as not required with the quote "אין לי קרן השתלמות" and a link to that message

#### Scenario: A decision with an invented quote
- **WHEN** the planner decides a line with a quote that is in no stored message of the client
- **THEN** the call is refused and the line stays not yet clarified

#### Scenario: No answers tab
- **WHEN** an accountant opens a client of the type
- **THEN** the client screen shows the tabs of a capital declaration client without the questionnaire tab, and no answers tab

### Requirement: The type shares the capital declaration's documents, tools and checks
The type SHALL use the capital declaration's document catalog, its fifteen planner tools under the same names, in the same order and with the same parameters, the same way of judging the calls of one step, the same limit of 12 model steps per run, the same file reading (splitting, classification, extraction, per-type checks, the 31.12 valuation date rule), the same company clarification, the same facts a client may state in the chat (a property's cost, a vehicle's details), the same questions to the office team and the same website downloads. The description of a tool SHALL be the capital declaration's description, read from one place, except a description that names a questionnaire: for such a tool the type SHALL have its own description, which differs from the capital declaration's only where the questionnaire is named. Every code check of a planner answer that applies to the capital declaration type SHALL apply to this type, and no check of the questionnaire mapping stage SHALL be listed for it. A download site that keeps only capital declaration files SHALL keep only those files for a client of this type too. The type SHALL NOT change one character of the capital declaration planner's system instructions or tool list.

#### Scenario: The same tool list
- **WHEN** a planner request of the type is built
- **THEN** it offers the same fifteen tools, with the same names, order and parameters, as a capital declaration request, and every description that names no questionnaire is the same text

#### Scenario: The vehicle tool has its own description
- **WHEN** the description of the vehicle tool of the type is read
- **THEN** it says that the car's name in the item name is not a quote, holds no mention of a questionnaire, and is the capital declaration's description in every other word

#### Scenario: A shared description changes once
- **WHEN** the description of a tool that names no questionnaire is changed for the capital declaration
- **THEN** the type offers the tool with the new description

#### Scenario: An own description that falls behind
- **WHEN** the capital declaration's description of the vehicle tool is changed and the type's own description is not
- **THEN** a test fails and names the tool

#### Scenario: A file of the wrong date
- **WHEN** a client of the type sends a bank confirmation dated 30.06 for a declaration as of 31.12.2025
- **THEN** the file is rejected by the same check and with the same reason as for a capital declaration client

#### Scenario: The capital declaration is untouched
- **WHEN** the tests that pin the capital declaration's system instructions and tool list run after the change
- **THEN** they pass with their stored files unchanged

### Requirement: The type has its own instructions, and they never speak of a form
The planner of the type SHALL run on its own system instructions template. The template SHALL hold one section on how the agent runs the interview (the rules of "The agent finds out in the conversation which documents the client needs" and "After each answer the agent chooses between the next question and a document request"). No section of the template SHALL say that the client filled a questionnaire, that a line was decided from one, or that answers of one are shown in the input. A section whose text does not differ from the capital declaration's SHALL be the same text for both types, read from one place, so a change of it reaches both. A block of the system instructions that every agent type shares and that names a questionnaire SHALL have an own text for the type, which differs from the shared text only where the questionnaire is named. The planner's input for a client of the type SHALL NOT hold a submitted questionnaire section, and the instructions SHALL NOT name one.

#### Scenario: No word of a questionnaire
- **WHEN** the system instructions of the type are built for any declaration year
- **THEN** no block of them (the template, the scheduling rules, the input-safety rule, the calendar) holds a mention of a questionnaire

#### Scenario: The input-safety rule of the type
- **WHEN** the input-safety rule of the type is read
- **THEN** its list of the kinds of client content holds the messages, file names, file contents, labels, sheet rows and documents, and no questionnaire answers

#### Scenario: A shared section changes once
- **WHEN** the text of a section that both types share is changed
- **THEN** the system instructions of both types carry the new text

#### Scenario: No questionnaire in the input
- **WHEN** a planner request is built for a client of the type
- **THEN** the input opens with the document type requirements section, not with a submitted questionnaire

### Requirement: The conversation follows the capital declaration lifecycle
A conversation of the type SHALL follow the lifecycle rules of a capital declaration conversation: the first contact goes out as the type's own intro template (capability `whatsapp-templates`); a tap on its decline button or a refusal in words pauses the client, acknowledges it once and emails the accountant; the first delivered message sets the due date from the instance's collection window, which is 14 days for a new instance of the type; the planner writes every message and picks its time, including the reminders to a silent client, under the same send-time rules and blocked days; a reminder written as a free text to a client who left a question open SHALL repeat that one question, and after the 24-hour window closed the reminder SHALL be the later-contact template (which holds no question) and the agent's first message after the client answers it SHALL repeat that one question; the agent stops when the window ends and the client receives the handoff notice on the next business morning; the goal is complete when every line of the list is settled, and it is never complete while a line is not yet clarified; pause, resume, send now, retry, admin review of drafts, the status dot, the monday documents status and the status set by hand behave the same; a deleted or test client is treated the same. Every fixed text the client or the office receives SHALL name the capital declaration.

#### Scenario: A silent client, inside the 24-hour window
- **WHEN** a client answered four subjects, left the fifth question open, and the planner writes a reminder that goes out while the 24-hour window is open
- **THEN** the reminder asks the one question that was left open, and no other

#### Scenario: A silent client, after the window closed
- **WHEN** a client left a question open, received the later-contact template two days later, and answers that he is ready
- **THEN** the agent's next message asks the one question that was left open, not the next one

#### Scenario: Not complete while a subject is open
- **WHEN** every requested document is approved and one subject is still not clarified
- **THEN** the agent cannot finish the collection, and it asks about that subject

#### Scenario: Complete with no summary
- **WHEN** the last line of the list is settled
- **THEN** the collection is complete and the client receives the same closing message as a capital declaration client

### Requirement: The admin screens show the type as a full agent type
The agent type screen (`#/agents/capital_declaration_formless`) SHALL show the type with every tab of an agent type: its own instructions with each section and its link, the fifteen tools, the document types of the capital declaration's catalog, the stages it runs without the questionnaire mapping stage, its code checks, the message judge and the models. Its description SHALL say that the agent settles the list in the conversation, with no form. The model of every stage, the backup models and the cache lifetime of the type SHALL start as a copy of the capital declaration's values at the time of the deploy, and the message judge of the type SHALL start in "record only"; an admin changes them for the type alone. Usage, cost and audit screens SHALL name the type by its own name.

#### Scenario: The stages tab
- **WHEN** an admin opens the stages tab of the type
- **THEN** it shows the stages of the capital declaration type except the questionnaire mapping

#### Scenario: Models start as the capital declaration's
- **WHEN** an admin opens the models tab of the type right after the deploy
- **THEN** every stage shows the model the capital declaration type has for it, and a change there does not change the capital declaration's model

#### Scenario: A section link
- **WHEN** an admin opens `#/agents/capital_declaration_formless/prompt/interview`
- **THEN** the prompt tab opens on the interview section of the type

### Requirement: No text the model of the type receives names a questionnaire
Every text that a model receives in a call made for a client of the type SHALL hold no mention of a questionnaire or of form answers: the system instructions, the tool names, descriptions and parameter descriptions, the texts the code writes into the planner input, the instructions of the security screen, of the file stages and of the message judge, and the text a code check returns to the planner when it refuses a call. Where such a text is shared with another agent type and names a questionnaire, the type SHALL receive its own text, and the other agent types SHALL receive the text they received before. Words the client or the office wrote (a message, a file, a board cell) are not texts of the platform and are not covered.

#### Scenario: The marital status names its real source
- **WHEN** the planner input is built for a client of the type whose CRM card says married
- **THEN** the CLIENT IDENTITY block reads that the client is married (CRM card)

#### Scenario: A spouse of a test client
- **WHEN** an admin creates a test client of the type with a spouse name
- **THEN** the spouse is stored with the CRM card as the source of the name, and the CLIENT IDENTITY block reads "name from CRM card"

#### Scenario: The security screen of a message
- **WHEN** a message of a client of the type is sent to the text security screen
- **THEN** the instructions of the screen say that the text is a chat message an outside user typed, and do not name form answers

#### Scenario: The other agent types are untouched
- **WHEN** the same texts are built for a client of the capital declaration type or of the annual report type
- **THEN** each is, character for character, the text that type received before the change

#### Scenario: A new text that names a questionnaire
- **WHEN** a text that reaches the model of the type gains the word "שאלון", "questionnaire" or "תשובות טופס"
- **THEN** a test fails and names the text

#### Scenario: A refusal that speaks of a questionnaire cannot reach the type
- **WHEN** the planner of the type calls a tool that changes the document list
- **THEN** the call is not refused for a missing questionnaire
