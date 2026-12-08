# intake-questions Specification

## Purpose

The predefined questions an agent type asks its clients in the chat instead of reading a prefilled form: what the question list is, how the agent records an answer, how a recorded answer is checked and stored, and how unanswered questions shape the conversation.

## Requirements

### Requirement: An agent type may define a fixed list of intake questions
An agent type SHALL be able to define an ordered list of intake questions in code. Each question SHALL have a stable key, a Hebrew text (which may name the client's tax year) and the list of document types its answer decides (possibly empty). The annual report type SHALL define seven placeholder questions, in this order: employment as an employee in the tax year (decides Form 106), income from a business or self-employment (decides nothing), rental income (decides the rental contract), a securities portfolio or interest / dividend income (decides Form 867), own deposits to a pension, provident fund or study fund (decides the pension / provident fund document and the study fund document), donations to recognised institutions (decides donation receipts), and a change of family status during the year (decides nothing). The capital declaration type SHALL define no intake questions and its behaviour SHALL NOT change.

#### Scenario: Question list of the annual report type
- **WHEN** the question list of the annual report type is read for tax year 2025
- **THEN** it holds seven questions in the stated order, and the first one asks about employment in 2025 and names Form 106 as the document it decides

#### Scenario: Capital declaration has none
- **WHEN** the planner runs for a capital declaration client
- **THEN** its input holds no intake questions section and it is not offered the answer-recording tool

### Requirement: The agent records an answer with the client's own words
The planner of a type with intake questions SHALL have a tool `record_answer` with three parameters: the question key, a short answer in Hebrew that summarises what the client said, and a quote of the client's words. The tool SHALL be accepted only when the key is one of the type's questions and the quote appears verbatim in a stored inbound message of this client (compared on the sanitized text, as for the other quote-checked tools). A rejected call SHALL be answered with the reason so the planner can correct it in the same run. `record_answer` SHALL NOT end the run.

#### Scenario: Valid answer
- **WHEN** the client wrote "כן, עבדתי כל השנה באינטל" and the planner calls `record_answer` for the employment question with the answer "כן, שכיר באינטל" and the quote "עבדתי כל השנה באינטל"
- **THEN** the answer is stored and the tool answers that it was recorded

#### Scenario: Invented quote
- **WHEN** the planner calls `record_answer` with a quote that appears in no inbound message of the client
- **THEN** nothing is stored and the tool answers that the quote was not found in the client's messages

#### Scenario: Unknown question
- **WHEN** the planner calls `record_answer` with a key that is not one of the type's questions
- **THEN** nothing is stored and the tool answers with the list of valid keys

#### Scenario: Suspected injection
- **WHEN** the message the quote comes from was withheld by the safety screening
- **THEN** the planner never saw that message and a `record_answer` quoting it is rejected

### Requirement: One stored answer per question, replaceable
The platform SHALL store at most one answer per client and question, holding the answer text, the quote, the inbound message the quote was found in and the time. Recording an answer for a question that already has one SHALL replace it. Every recording SHALL be written to the audit trail with the question key, the new answer and, on a replacement, the previous answer. Each `record_answer` call SHALL appear as its own step in the conversation trace.

#### Scenario: Correction
- **WHEN** the client first said they had no rental income and later writes "טעיתי, יש לי דירה מושכרת", and the planner records the rental question again
- **THEN** the stored answer for the rental question is the new one, and the audit entry names the previous answer

#### Scenario: Trace step
- **WHEN** a planner run records two answers
- **THEN** the trace of that run shows two answer-recording steps, each with its question and answer

### Requirement: The planner sees every question and its state
The planner input of a type with intake questions SHALL hold a section that lists every question in order with its key, its text, the document types it decides and its state: unanswered, or answered with the stored answer. The section SHALL sit among the stable sections of the input, after the document list.

#### Scenario: Partly answered
- **WHEN** a client answered three of seven questions
- **THEN** the section lists seven questions, three with their stored answers and four marked unanswered

### Requirement: Documents are decided from the answers
The agent SHALL settle the document types a question decides once that question is answered, using the existing evidence-checked list tools: a type the client does not have becomes not required, a type the client has becomes one pending item per concrete document. The instructions SHALL tell the agent to record the answer and settle the decided types in the same run. A question that decides no document type SHALL only be recorded.

#### Scenario: No rental income
- **WHEN** the client answers that they have no rental income
- **THEN** after the run the rental question holds the answer and the rental contract item is not required, with the client's words as the reason

#### Scenario: Two employers
- **WHEN** the client answers that they worked at two employers in the tax year
- **THEN** after the run the employment question holds the answer and the list holds two pending Form 106 items, one per employer

#### Scenario: Question without documents
- **WHEN** the client answers that a child was born during the year
- **THEN** the family status question holds the answer and no list item changes

### Requirement: The conversation cannot complete with an unanswered question
For a type with intake questions, `goal_complete` SHALL be refused while any question has no stored answer, with a reason naming the unanswered questions. When every question is answered and every list item is settled, completion SHALL follow the existing completion rules.

#### Scenario: All documents approved, one question open
- **WHEN** every list item is approved or not required and the donations question has no answer
- **THEN** a `goal_complete` call is refused and the reason names the donations question

#### Scenario: Everything settled
- **WHEN** every question is answered and every list item is approved or not required
- **THEN** `goal_complete` is accepted and the client receives the closing message

### Requirement: The first free-form message asks the intake questions
The instructions of the annual report type SHALL tell the agent that, once the client replies to the intro and the 24-hour window is open, its first free-form message presents the intake questions, and that later messages ask only the questions still unanswered.

#### Scenario: Client taps start
- **WHEN** the client taps the start button of the intro
- **THEN** the agent's next message asks the intake questions

#### Scenario: Later reminder
- **WHEN** five questions are answered and the agent writes a reminder
- **THEN** the message asks only about the two unanswered questions and the documents still missing
