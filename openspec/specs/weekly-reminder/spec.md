# weekly-reminder Specification

## Purpose
Defines the fixed weekly reminder of the annual report agent: code, not the AI, reminds a silent client once a week with one approved text. The agent has three tools about reminders: it can create a future reminder for a date, remove it, and stop the weekly reminders while only a question to the office is left. It also covers the first message, which code sends in the same way.

## Requirements

### Requirement: A silent client is reminded once a week
When a message of an annual report agent is delivered to a client, the system SHALL schedule the weekly reminder for 7 days later, without a model call, unless a future reminder the agent created waits ("The agent creates a future reminder") or the agent stopped the weekly reminders ("The agent stops the weekly reminders only for an open office question"). When the reminder itself is delivered, the next one SHALL be scheduled for 7 days later. The collection due date SHALL NOT change the interval. No reminder SHALL be scheduled for a client whose collection is complete, who declined, or who is paused. This requirement SHALL NOT apply to the capital declaration agent.

#### Scenario: Client does not answer
- **WHEN** an annual report client receives a message on Monday 2027-01-11 at 11:00 and writes nothing
- **THEN** the client receives the weekly reminder on Monday 2027-01-18 at 11:00, and the next one on Monday 2027-01-25 at 11:00, with no planner call in between

#### Scenario: Due date is near
- **WHEN** the client's due date is 5 days away and the last message was delivered today
- **THEN** no earlier reminder is sent, and the conversation stops at the due date as before

#### Scenario: Capital declaration client
- **WHEN** a message is delivered to a capital declaration client
- **THEN** the planner writes the next follow-up and picks its time, as before this change

### Requirement: The agent creates a future reminder
The agent SHALL have a tool `create_future_reminder(when, reason)`. `when` SHALL be a date, or a date with an hour when the client named an hour. `reason` SHALL be one short sentence that says why; it is kept for the agent's later runs and for the admin, and SHALL NOT be sent to the client. Code sends the fixed reminder text at that time, without a model call. The call SHALL NOT end the run: the agent calls it before the tool that ends the run, and the result SHALL say when the reminder will leave.

The agent SHALL create a future reminder only for a specific reason found in the conversation: the client asked to be reminded at a time, or said when a document will be ready. When the client asked for it, the agent's message in the same run SHALL confirm the date. The agent SHALL promise a date only when it created the reminder.

A client SHALL have at most one future reminder: a new one SHALL replace the one before it. While it waits, no weekly reminder SHALL be sent. It SHALL stay until it is sent, removed by the agent, or replaced, also when the client writes in the meantime; the agent SHALL see its time and reason in its input. When its time passes before the agent's answer is delivered, the answer SHALL take its place and the reminder SHALL be cleared. After it is delivered, the weekly reminder SHALL be scheduled for 7 days later. A completed collection or a decline SHALL clear it.

The system SHALL refuse the call, answering it with the reason, when the time is not a real date or hour, is not in the future, or is later than the client's collection due date, and when the reason is empty.

#### Scenario: Remind me in three days
- **WHEN** the client writes on Monday 2027-01-11 at 11:00 "remind me in 3 days to send Form 106"
- **THEN** the agent calls `create_future_reminder` with 2027-01-14, its message confirms the date, the reminder is scheduled for Thursday 2027-01-14 at 11:00, and no planner call is made when it is sent

#### Scenario: Remind me in two weeks
- **WHEN** the client writes "remind me in 2 weeks" and the agent answers
- **THEN** the future reminder is scheduled for two weeks later, and the client gets no weekly reminder after one week

#### Scenario: A document that comes later
- **WHEN** the client writes "the bank sends me the form on the 25th"
- **THEN** the agent may create a future reminder for the 25th or shortly after it, with that reason

#### Scenario: Client names an hour
- **WHEN** the client writes "remind me tonight at 20:00"
- **THEN** the future reminder is sent that evening at 20:00, also outside working hours

#### Scenario: No specific reason
- **WHEN** the client answers a question and names no time
- **THEN** the agent does not call the tool, and the weekly reminder is scheduled for 7 days later

#### Scenario: Client says thanks before the reminder
- **WHEN** a future reminder waits for 2027-02-01 and the client writes "thanks" the next day
- **THEN** the agent calls none of the reminder tools, and the reminder stays on 2027-02-01

#### Scenario: Client asks for another date
- **WHEN** a future reminder waits for 2027-02-01 and the client writes "better on the 10th"
- **THEN** the agent creates a reminder for 2027-02-10, and only that one waits

#### Scenario: After the future reminder
- **WHEN** a future reminder was delivered and the client stays silent
- **THEN** the weekly reminder is scheduled for 7 days after it

#### Scenario: Later than the due date
- **WHEN** the client asks for a reminder in two months and the client's due date is in one month
- **THEN** the call is refused with the due date in the reason, and the run goes on

### Requirement: The agent removes a future reminder that is no longer relevant
The agent SHALL have a tool `remove_future_reminder(reason)`, with one short sentence that says why. It SHALL remove the waiting future reminder, and the weekly reminder SHALL apply again. The call SHALL NOT end the run. The agent SHALL remove the reminder when its reason is settled or the client no longer wants it. The system SHALL refuse the call when no future reminder waits or when the reason is empty.

#### Scenario: The document came early
- **WHEN** a future reminder about Form 106 waits for next week, the client sends the form today and it is approved, and one other document is still missing
- **THEN** the agent removes the reminder, and after its answer the weekly reminder is scheduled for 7 days later

#### Scenario: Nothing to remove
- **WHEN** the model calls `remove_future_reminder` and no future reminder waits
- **THEN** the call is refused with that reason, and the run goes on

### Requirement: The reminder leaves in working hours
The reminder SHALL be sent on a business day (Sunday to Thursday, not a holiday and not a holiday eve) between 09:00 and 17:00 in the accountant's timezone, except a future reminder created with an hour, which leaves at that hour. A future reminder created with a date only SHALL take the clock time at which it was created. When the planned moment is earlier than 09:00 on a business day, the reminder SHALL leave at 09:00 that day. When it is 17:00 or later, or not on a business day, the reminder SHALL leave at 09:00 on the next business day.

#### Scenario: Last message in the evening
- **WHEN** the last message was delivered on Tuesday at 21:30
- **THEN** the reminder is scheduled for Wednesday of the next week at 09:00

#### Scenario: Last message on a Friday
- **WHEN** the agent answered a client on Friday at 10:00
- **THEN** the reminder is scheduled for the Sunday after the next Friday, at 09:00

#### Scenario: Holiday
- **WHEN** the moment 7 days later falls on a holiday eve
- **THEN** the reminder is scheduled for 09:00 on the first business day after the holiday

### Requirement: The reminders have one fixed text
The weekly reminder and the future reminder SHALL both be the approved template `annual_report_update` of the annual report agent, with the client's first name and the office name filled in by code. The agent SHALL give no part of the text. It SHALL be sent as this template also while the 24-hour window is open. When the template is not registered, or a value for it is empty, nothing SHALL be sent, and the client SHALL show the failed state with a reason that names what is missing and a retry.

#### Scenario: Reminder text
- **WHEN** the reminder of client "ישראל ישראלי" of office "אריה רותם" is sent
- **THEN** the client receives `annual_report_update` with "ישראל" and "אריה רותם", and no document is named

#### Scenario: Future reminder text
- **WHEN** the future reminder of the same client is sent
- **THEN** the client receives exactly the same text as the weekly reminder

#### Scenario: Template missing
- **WHEN** a reminder must be scheduled and no `annual_report_update` template is registered
- **THEN** nothing is scheduled, no planner runs, and the client shows the failed state with a reason that names the missing template

### Requirement: A client's message cancels the waiting reminder
When the client writes or sends a file, the waiting reminder SHALL be cancelled at once, as any scheduled message is. After the agent's answer is delivered, a future reminder the agent created and did not remove SHALL be scheduled again for its own time; otherwise the week SHALL start again. When the agent decides that the client's message needs no answer, the week SHALL start at that decision.

#### Scenario: Client writes on day five
- **WHEN** the client writes 5 days after the last message and the agent answers the same day
- **THEN** the old reminder is not sent, and a new one is scheduled for 7 days after the answer

#### Scenario: Client says thanks
- **WHEN** the client writes "thanks", the agent ends its run without a message, and documents are still missing
- **THEN** a reminder is scheduled for 7 days later

### Requirement: The agent stops the weekly reminders only for an open office question
The agent SHALL have a tool `stop_weekly_reminders(reason)`, for the case in which an open question to the office is the only thing left and there is nothing to ask the client. The call SHALL NOT end the run. After it, no weekly reminder SHALL be scheduled or sent, except one the accountant asks for with the write-now control, and the workspace SHALL show that the agent waits, with the reason. The system SHALL refuse the call when no question to the office is open and none was asked earlier in the same run, and when the reason is empty.

The weekly reminders SHALL come back without any call: the stop SHALL end when the question is closed, and when a new planner run starts for the client (for example, the client wrote). A run that finds that still only the office question is left SHALL call the tool again. The stop SHALL NOT touch a future reminder: a waiting one is still sent, unless the agent removes it. The agent SHALL have no other way to stop the weekly reminders.

#### Scenario: Only the office question is left
- **WHEN** every other item is settled, the agent asks the office about the last one, calls `stop_weekly_reminders`, and tells the client it is checking
- **THEN** no reminder is scheduled, and the workspace shows that the agent waits for the office

#### Scenario: Other documents are missing too
- **WHEN** the agent asked the office about one document and two other documents are still missing from the client
- **THEN** the agent does not call the tool, and the weekly reminder is scheduled

#### Scenario: Office answers
- **WHEN** the weekly reminders are stopped and the office answers the question
- **THEN** the agent writes to the client, and a reminder is scheduled for 7 days after that message, with no call that turns the reminders on

#### Scenario: Client writes during the stop
- **WHEN** the weekly reminders are stopped, the client writes about another document, and the agent answers without calling the tool again
- **THEN** the weekly reminder is scheduled for 7 days after the answer

#### Scenario: No open question
- **WHEN** the model calls the tool and no question to the office is open
- **THEN** the call is refused with the reason, the weekly reminders go on, and the run goes on

#### Scenario: Client asks for no reminders
- **WHEN** the client writes "stop reminding me, I will write when I have the papers" and no office question is open
- **THEN** `stop_weekly_reminders` is refused; the agent may create a future reminder for a later date, and the accountant can pause the client

### Requirement: The reminder is visible and can be controlled
The waiting reminder SHALL be shown in the client's timeline as a scheduled message, with its text and its planned time. Send now, pause, resume, admin review, the admin pause and the platform off switch SHALL act on it as on any scheduled message. The same SHALL hold for a future reminder. A reminder that was cancelled before it was sent SHALL leave no trace in the timeline.

#### Scenario: Accountant looks at a silent client
- **WHEN** the accountant opens a client who received a message two days ago
- **THEN** the timeline shows the reminder scheduled for five days later, with its text

#### Scenario: Pause and resume
- **WHEN** the accountant pauses the client and resumes before the reminder's time
- **THEN** the same reminder is scheduled again for its original time

#### Scenario: Cancelled reminder
- **WHEN** the client wrote before three reminders could be sent, and an admin turns on the LLM calls toggle
- **THEN** no discarded-draft bubble is shown for those reminders

#### Scenario: Retry after a failure
- **WHEN** the reminder could not be scheduled because the template was missing, the template is registered, and the accountant presses retry
- **THEN** the reminder is scheduled for its own time (7 days after the last message), and is not sent at once

#### Scenario: No redraft of a fixed text
- **WHEN** the accountant looks at the scheduled weekly reminder
- **THEN** the send now and pause controls are shown, and no redraft control

### Requirement: Code sends the first message
The first message to an annual report client SHALL be written by code, without a model call: the approved intro template with the client's first name, the office name and the client's tax year. It SHALL be planned for the current moment when that is inside working hours (as for the reminder), otherwise for 09:00 on the next business day. The first-message approval setting SHALL apply to it as before: with approval on, the message is stored and held until the accountant resumes the client. A client who wrote before the first message was sent SHALL be answered by the planner.

#### Scenario: Kickoff in working hours, approval off
- **WHEN** the kickoff starts an annual report client on Monday at 10:00 and the first-message approval is off
- **THEN** the intro is sent at once, filled with the name, the office and the tax year, and no planner call is recorded

#### Scenario: Kickoff with approval on
- **WHEN** the kickoff starts a client and the first-message approval is on
- **THEN** the filled intro is shown as held, and the accountant's resume sends it

#### Scenario: Kickoff on a Friday
- **WHEN** the kickoff starts a client on Friday at 12:00 with approval off
- **THEN** the intro is scheduled for Sunday at 09:00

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
