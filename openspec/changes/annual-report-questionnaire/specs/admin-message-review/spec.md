## ADDED Requirements

### Requirement: A fixed questionnaire message needs no approval
When an agent instance is in review mode, a questionnaire message that holds only fixed text (a question, the summary, the question what to correct, the confirmation after "אחר כך") SHALL be sent without waiting for an approval. A questionnaire message that also holds a sentence the model wrote SHALL wait for the approval like every other message of the model.

#### Scenario: Question after a tap
- **WHEN** review mode is on and the client taps "לא"
- **THEN** the next question is sent at once and no review alert is created

#### Scenario: Question with a reply of the model
- **WHEN** review mode is on and the model answers a client's question and asks the next one
- **THEN** the message waits for the admin's approval
