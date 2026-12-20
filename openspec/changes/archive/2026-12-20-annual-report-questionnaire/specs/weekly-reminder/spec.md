## MODIFIED Requirements

### Requirement: The planner runs only when there is something to answer
For an annual report client, the planner SHALL run only when one of these waits for an answer: a message or a file of the client, an answer of the office to a question, the result of a file check or a website download, a document the office reopened, or an answer the agent wrote that never reached the client. An action that would otherwise start a planner run (a resume, the end of an admin pause, a retry, a request to write now, a changed WhatsApp number) SHALL run the planner only when one of these still waits for an answer. A tap or a typed option that code stored as a questionnaire answer (capability `questionnaire-conversation`) is already answered by code and SHALL NOT start a planner run. Otherwise code SHALL schedule the fixed message the client is due: the intro before first contact, the weekly reminder after it. A request to write now SHALL plan that message for the next moment inside working hours. Any other such action SHALL keep the time of the future reminder, or the 7 days counted from the last delivered message when there is none; when that time has already passed, the reminder SHALL leave at the next moment inside working hours.

#### Scenario: Resume with nothing to answer
- **WHEN** the accountant resumes a client with no stored message, the last message is the agent's from 3 days ago
- **THEN** no planner runs, and the reminder is scheduled for 4 days later

#### Scenario: Resume after ten days
- **WHEN** the accountant resumes such a client 10 days after the agent's last message, on Monday at 10:00
- **THEN** the reminder is sent at once

#### Scenario: Resume with an unanswered file
- **WHEN** the client sent a file during the pause and the accountant resumes
- **THEN** the planner runs and answers the client

#### Scenario: Write now while waiting for the office
- **WHEN** the weekly reminders are stopped and the accountant asks the agent to write now
- **THEN** the weekly reminder is planned for the next moment inside working hours, with no planner run

#### Scenario: Tap on an answer
- **WHEN** the client taps "כן" on a questionnaire question and then writes nothing
- **THEN** no planner runs, the next question is sent, and the weekly reminder is scheduled for 7 days after it
