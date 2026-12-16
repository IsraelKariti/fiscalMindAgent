## MODIFIED Requirements

### Requirement: The agent records an answer with the client's own words
The planner of a type with intake questions SHALL have a tool `record_client_answer_to_intake_question` with three parameters: the question key, a short answer in Hebrew that summarises what the client said, and a quote of the client's words. The tool SHALL be accepted only when the key is one of the type's questions and the quote appears verbatim in a stored inbound message of this client (compared on the sanitized text, as for the other quote-checked tools). A rejected call SHALL be answered with the reason so the planner can correct it in the same run. `record_client_answer_to_intake_question` SHALL NOT end the run.

#### Scenario: Valid answer
- **WHEN** the client wrote "כן, עבדתי כל השנה באינטל" and the planner calls `record_client_answer_to_intake_question` for the employment question with the answer "כן, שכיר באינטל" and the quote "עבדתי כל השנה באינטל"
- **THEN** the answer is stored and the tool answers that it was recorded

#### Scenario: Invented quote
- **WHEN** the planner calls `record_client_answer_to_intake_question` with a quote that appears in no inbound message of the client
- **THEN** nothing is stored and the tool answers that the quote was not found in the client's messages

#### Scenario: Unknown question
- **WHEN** the planner calls `record_client_answer_to_intake_question` with a key that is not one of the type's questions
- **THEN** nothing is stored and the tool answers with the list of valid keys

#### Scenario: Suspected injection
- **WHEN** the message the quote comes from was withheld by the safety screening
- **THEN** the planner never saw that message and a `record_client_answer_to_intake_question` quoting it is rejected

### Requirement: One stored answer per question, replaceable
The platform SHALL store at most one answer per client and question, holding the answer text, the quote, the inbound message the quote was found in and the time. Recording an answer for a question that already has one SHALL replace it. Every recording SHALL be written to the audit trail with the question key, the new answer and, on a replacement, the previous answer. Each `record_client_answer_to_intake_question` call SHALL appear as its own step in the conversation trace.

#### Scenario: Correction
- **WHEN** the client first said they had no rental income and later writes "טעיתי, יש לי דירה מושכרת", and the planner records the rental question again
- **THEN** the stored answer for the rental question is the new one, and the audit entry names the previous answer

#### Scenario: Trace step
- **WHEN** a planner run records two answers
- **THEN** the trace of that run shows two answer-recording steps, each with its question and answer

### Requirement: The conversation cannot complete with an unanswered question
For a type with intake questions, `finish_collection_because_everything_is_settled` SHALL be refused while any question has no stored answer, with a reason naming the unanswered questions. When every question is answered and every list item is settled, completion SHALL follow the existing completion rules.

#### Scenario: All documents approved, one question open
- **WHEN** every list item is approved or not required and the donations question has no answer
- **THEN** a `finish_collection_because_everything_is_settled` call is refused and the reason names the donations question

#### Scenario: Everything settled
- **WHEN** every question is answered and every list item is approved or not required
- **THEN** `finish_collection_because_everything_is_settled` is accepted and the client receives the closing message
