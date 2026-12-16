## MODIFIED Requirements

### Requirement: The model chooses immediate send only for a waiting client
The planner prompt SHALL instruct the model to mark a reply for immediate send only when the client is active right now and is waiting for the answer: the client wrote within the last few minutes and the message answers what they wrote, or the reply reports the result of files the client just sent (the reply after verification). The prompt SHALL instruct the model to choose a wall-clock time instead when the client signalled they need a moment ("I'm looking for it now, I'll answer soon"), when the message is a reminder or any proactive message (including the first message to a new client), when the client has been silent for more than a short while, and when the next message is the check-in while waiting for a verification code. This requirement SHALL NOT apply to the annual report agent, whose planner chooses no send time for its answer. Code SHALL send its answer at once, on any day and at any hour, while the client's 24-hour window is open; when the window is closed, code SHALL send it at the next moment inside working hours: Sunday to Thursday, 09:00 to 17:00, not on a holiday or a holiday eve.

#### Scenario: Client asks a question and waits
- **WHEN** the last message in the thread is from the client, sent a minute ago, and asks which document is needed
- **THEN** the planner's answer carries the immediate-send marker

#### Scenario: Client says they are looking for the document
- **WHEN** the client's last message says they are looking for the document now and will send it soon
- **THEN** the planner's answer carries a wall-clock time that gives the client room, not the immediate-send marker

#### Scenario: Reply after verification
- **WHEN** the client sent files a few minutes ago and the planner writes the reply that reports the verification results
- **THEN** the planner's answer carries the immediate-send marker

#### Scenario: Reminder
- **WHEN** the last message in the thread is the agent's own and the client has not answered
- **THEN** the planner's answer carries a wall-clock time, not the immediate-send marker

#### Scenario: Annual report answer to an active client
- **WHEN** an annual report client wrote two minutes ago, on a Saturday
- **THEN** the answer is sent at once

#### Scenario: Annual report answer after a silent day
- **WHEN** the office answers a question on Thursday at 18:00 and the client's last message is three days old
- **THEN** the message to the client is scheduled for Sunday at 09:00
