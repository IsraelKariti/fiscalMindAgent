## ADDED Requirements

### Requirement: An unanswered question is reminded to its addressee
While a question is open, the system SHALL send its addressee a reminder email once two business days have passed since the question was asked, and again every two business days since the last reminder, until the question is closed. Fridays, Saturdays, holidays and holiday eves SHALL NOT count as business days, and reminders SHALL be sent only on a business day, at 09:00 in the accountant's timezone. A reminder SHALL NOT be sent when the client is deleted, paused, completed or declined, or when the agent's instance is paused by an admin. The reminder SHALL go to the address the question was sent to, from the platform's no-reply address; it SHALL name the client, say that the agent's question still waits in the questions tab of the client's page, say how long it has waited, say that the agent does not write to the client about it until it is answered, say that a reply to the email is not read, and carry a link to the app. It SHALL NOT carry the question text or the agent's reason. Each reminder SHALL be recorded on the client's trace with the kind `team_question_reminder`, the recipient, the subject, the body and the provider id, or a warning step with the error when the send fails. The same reminder SHALL NOT be sent twice; a failed send SHALL be tried again on the next business morning. Reminders SHALL cover every open question, whether or not the agent's last run ended waiting.

#### Scenario: Two business days pass
- **WHEN** a question was asked on Wednesday 25.11 and is still open on Sunday 29.11 at 09:00
- **THEN** the addressee receives one reminder email that names the client and points to the questions tab, and the trace shows it with the kind `team_question_reminder`

#### Scenario: Still open after the reminder
- **WHEN** a reminder was sent on Sunday and the question is still open on Tuesday at 09:00
- **THEN** a second reminder is sent

#### Scenario: Answered before the reminder
- **WHEN** the question is closed on Thursday
- **THEN** no reminder is sent on Sunday

#### Scenario: Weekend
- **WHEN** a question was asked on Thursday and Saturday 09:00 arrives
- **THEN** no reminder is sent; the first reminder is sent on Monday at 09:00

#### Scenario: Paused client
- **WHEN** a question is open and the client was paused at the end of the collection window
- **THEN** no reminder is sent while the client stays paused

#### Scenario: No question text
- **WHEN** the reminder is sent for the question "does the office hold the previous declaration?"
- **THEN** the email contains neither the question nor the reason

## MODIFIED Requirements

### Requirement: The planner relays the answer and respects an open question
The planner's input SHALL carry a TEAM QUESTIONS section listing the client's questions, newest first: for each, the question, the reason, the addressee's name, the time asked, and one of: "open"; the answer with the answerer's name and time; or "<name> answered the client directly" with the time and the note when one was written. The agent's instructions SHALL say: a typed answer is office knowledge to be relayed to the client in plain, friendly words in the reply (without naming the colleague unless it helps); after a question answered directly, the office's answer is not repeated and the collection simply continues; an open question must not be asked again and the agent must not answer that one topic itself; the agent must not ask the client for a document or a fact that the open question covers; documents, clarifications and reminders about items that do not depend on the open question go on as usual; when everything left depends on the answer, the run ends with `wait` (the `planner-answer-tools` capability, "The agent may end a run waiting") instead of a message, in a run after the one that told the client the office is being consulted; the agent SHALL NOT send, on its own initiative, a message whose only content is that the office is still checking; a client who asks about the open topic again is told the office is still checking; a client whose words show the office already settled the topic (a document for it, "I spoke with the office", "as agreed with Dana") is not told "still checking" and the collection continues. The planner SHALL be run once after a question is closed; after a typed answer the reply of that cycle SHALL relay it. When the 24-hour WhatsApp window is closed at that time, the reply SHALL be an approved template, as any reply outside the window.

#### Scenario: Answer relayed
- **WHEN** the staff member answered "we have the 2019 declaration on file, the client needs to send nothing" and the planner runs
- **THEN** the reply tells the client the office already holds the earlier declaration and nothing more is needed on that point, and the checklist is left as it was

#### Scenario: Handled on the phone
- **WHEN** the staff member closed the question as "answered the client directly" with the note "told him we have the 2019 declaration" and the planner runs
- **THEN** the reply does not repeat that answer and continues with the next missing document

#### Scenario: Client writes while open
- **WHEN** the client writes "did you find out?" while the question is open
- **THEN** the reply says the office is still checking and the planner does not ask the team again

#### Scenario: Client continues after the call
- **WHEN** the question is still open and the client writes "I spoke with Dana, here is the bank confirmation" with a file
- **THEN** the planner ties the file as usual, does not say the office is still checking, and does not ask the team again

#### Scenario: Other items go on
- **WHEN** a question about one old loan is open and the bank confirmation is still missing
- **THEN** the run ends with a message about the bank confirmation, as it would without the question, and not with `wait`

#### Scenario: Window closed
- **WHEN** the answer arrives two days after the client's last message
- **THEN** the relaying reply is sent as the approved reopen template

#### Scenario: Everything depends on the answer
- **WHEN** the client said the office already holds all his documents, the agent asked the team what arrived and told the client so, the holding message was delivered, and the planner runs again with the question still open
- **THEN** the run ends with `wait`, whose reason says the agent waits for the team's answer, and the client receives nothing until the client writes or the team answers

#### Scenario: No update without news
- **WHEN** a day passed since the holding message, the question is still open, the client wrote nothing and every missing item depends on the answer
- **THEN** the client receives no "still waiting" message and no reopen template

#### Scenario: Covered document is not requested
- **WHEN** the open question asks which of the client's documents the office already received, and the client writes about something else
- **THEN** the reply answers the client and does not ask for any of the documents the question covers

#### Scenario: The team answers during the wait
- **WHEN** the agent's last run ended with `wait` and the staff member types an answer
- **THEN** one planner run starts, its reply relays the answer, and the following runs schedule follow-ups as for any client
