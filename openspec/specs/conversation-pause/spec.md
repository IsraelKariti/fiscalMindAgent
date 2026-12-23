# conversation-pause Specification

## Purpose

When the accountant can stop and restart the agent's outreach to a client from the conversation tab, what pausing does to a client that has nothing scheduled, and what resuming does afterwards.

## Requirements

### Requirement: Pause is available whenever the goal is open
The conversation tab SHALL offer a pause control for a client whose goal is open and who is not paused, in every state of the agent's turn: a scheduled message, a message being drafted, inputs being processed, a queued run waiting for its quiet window or after-send delay, or nothing at all. The scheduled-message bubble SHALL keep its own pause control as today; when no scheduled bubble carries one (nothing is scheduled, or the scheduled draft is held for admin review), the pause control SHALL appear in the header row of the conversation timeline, beside the message count, and SHALL NOT add a row to the timeline. The control SHALL NOT appear for a paused client, a completed goal, or a deleted client. A staff viewer and an admin viewing as the accountant SHALL see the control wherever the accountant sees it.

#### Scenario: Agent waits for the client's reply
- **WHEN** the agent's message was delivered, nothing is scheduled and the client has not replied
- **THEN** the timeline header shows a pause control and the timeline still ends at the delivered message

#### Scenario: A message is scheduled
- **WHEN** a message is scheduled for later
- **THEN** the scheduled bubble carries the pause control as today and the header shows none

#### Scenario: The scheduled draft is held for admin review
- **WHEN** the scheduled draft awaits the admin's approval
- **THEN** neither the bubble nor the header shows a pause control

#### Scenario: Client already paused
- **WHEN** the client is paused
- **THEN** the header shows no pause control and the timeline shows the paused notice with its Resume button

#### Scenario: Deleted client or completed goal
- **WHEN** an admin opens a deleted client, or anyone opens a client whose goal is complete
- **THEN** no pause control is shown anywhere

#### Scenario: Staff viewer
- **WHEN** a staff viewer opens a client whose agent waits for a reply
- **THEN** the header shows the pause control and pressing it pauses the client exactly as for the accountant

### Requirement: Pausing a client with nothing scheduled stops the agent
Pausing a client with nothing scheduled SHALL mark the client paused at once and SHALL change nothing else: no message is sent, no message is drafted for the client, and a queued planner run that later fires SHALL schedule nothing. A message or file the client sends while paused SHALL be stored and shown in the timeline, and SHALL NOT be answered. Right after the pause the timeline SHALL show the paused notice with its Resume button, and the header pause control SHALL disappear. The pause SHALL be recorded as the same client update as a pause from the scheduled bubble, so every open view of the client refreshes.

#### Scenario: Pause while waiting for a reply
- **WHEN** the accountant presses the header pause control while the agent waits for the client's reply
- **THEN** the client is paused, the timeline shows the paused notice with Resume, and nothing is sent or drafted

#### Scenario: Client replies while paused
- **WHEN** the client sends a message after the pause
- **THEN** the message appears in the timeline, the agent does not answer, and the paused notice stays

#### Scenario: After-send run fires while paused
- **WHEN** the queued after-send planner run becomes due while the client is paused
- **THEN** nothing is drafted or scheduled and the client stays paused

#### Scenario: Pause while the agent is drafting
- **WHEN** the accountant pauses while the "drafting" notice is shown
- **THEN** the planner run finishes without scheduling a send, and the timeline then shows the paused notice with Resume

### Requirement: Resume after a pause with no preserved draft re-plans
Resuming a paused client that has no preserved scheduled message SHALL hand the client back to the agent: the agent plans again from the client's current state (the messages and files received meanwhile included) and drafts its next message, which is scheduled as any planned message is. The timeline SHALL show the drafting notice while this happens and then the scheduled message. A preserved scheduled message SHALL be restored on resume exactly as today. For an annual report client with nothing waiting for an answer, the resume SHALL schedule the fixed message the client is due instead of a planner run (capability `weekly-reminder`).

#### Scenario: Resume after a pause while waiting
- **WHEN** the accountant resumes a client that was paused while the agent waited for a reply
- **THEN** the timeline shows the drafting notice, then the next scheduled message

#### Scenario: Resume after the client replied during the pause
- **WHEN** the client sent two files during the pause and the accountant resumes
- **THEN** the agent's next draft takes the two files into account

#### Scenario: Resume of a silent annual report client
- **WHEN** an annual report client with no preserved message is resumed and the last message is the agent's
- **THEN** no planner runs, and the timeline shows the scheduled reminder, at the time of the future reminder or at the default week

### Requirement: A paused client shows one paused line, without the planned message
For a paused client whose goal is open, the conversation timeline SHALL end with one line that holds a pause icon, a short text and the Resume control, whether or not a message is preserved for the client. The text SHALL be the single word "מושהה" (paused); for a client stopped because the due date passed (capability `collection-window`) or because the client declined (capability `client-decline`) the text SHALL be that stop's own explanation instead. The timeline SHALL NOT show the text of the preserved message, its planned time, the "scheduled" divider, or any wording that says when the message was or is planned. The line SHALL NOT be shown while the timeline shows the drafting or failed-draft notice of a held first message (capability `first-message-approval`). A deleted client SHALL show the line without the Resume control. A staff viewer and an admin viewing as the accountant SHALL see what the accountant sees.

The "next follow-up" tile of the dashboard tab SHALL show "מושהה" for a paused client with an open goal, and SHALL NOT show the planned date or hour of the preserved message. The due date and the stopped markers on that tile stay as they are.

The admin screens (the review queue, the LLM calls, the step trace) and the copy-conversation control are not part of this requirement and keep showing the preserved message.

#### Scenario: Paused by a person, a message is preserved
- **WHEN** the accountant paused a client whose next message was planned for tomorrow at 10:00
- **THEN** the timeline ends with the line "מושהה" and the Resume control, and shows neither the message text, nor "10:00", nor the "scheduled" divider

#### Scenario: Paused with nothing preserved
- **WHEN** a client was paused while the agent waited for a reply
- **THEN** the timeline ends with the same line "מושהה" and the Resume control

#### Scenario: Held first message
- **WHEN** a new client's first message was drafted and is held for the accountant
- **THEN** the timeline shows the line "מושהה" and the Resume control, and not the text of the first message

#### Scenario: Stopped by the due date, a message is preserved
- **WHEN** the due date passed and the agent stopped a client whose reminder was planned for the next day
- **THEN** the timeline shows the due-date explanation with the Resume control, and no planned time

#### Scenario: Declined client
- **WHEN** the client declined and the agent stopped
- **THEN** the timeline shows the decline explanation with the Resume control, and no planned time

#### Scenario: Dashboard tile
- **WHEN** the accountant opens the dashboard tab of a paused client whose preserved message was planned for 24 December at 10:00
- **THEN** the "next follow-up" tile shows "מושהה" and shows neither the date nor the hour

#### Scenario: Deleted client
- **WHEN** an admin opens a deleted client that was paused with a preserved message
- **THEN** the timeline shows the line "מושהה" with no Resume control and no message text

### Requirement: Resume shows the preserved message before anything is sent
When a viewer presses Resume on a paused client that has a preserved message, the workspace SHALL open an in-app modal (never a browser dialog), in Hebrew, and SHALL NOT resume the client yet. The modal SHALL show the full text of the preserved message as it will be sent (and its subject, for an email), the timing of the message, a confirm control and a cancel control. When the text of the preserved message cannot be read, the modal SHALL say so in place of the text. The client SHALL be resumed only when the viewer confirms; cancel, and closing the modal, SHALL leave the client paused and send nothing.

The modal SHALL state the timing in exactly one of three ways, decided from the current time:
- the planned time is still ahead: the message will be sent at that time, and the time is shown;
- the planned time has passed: a warning that the message will be sent immediately on resume, and the confirm control SHALL say that it resumes and sends now;
- the message waits for the admin's approval (capability `review-wait-visibility`): the "awaiting admin approval" badge and a statement that the message is sent only after the admin approves it, and no "sent immediately" warning.

The modal SHALL follow the client's current state while it is open: a preserved message that was replaced shows its new text, and when the planned time passes the modal SHALL switch to the "sent immediately" wording. A confirm SHALL NOT resume the client under the "at the planned time" wording once that time has passed: the modal switches to the "sent immediately" wording and waits for a confirm under it. When the preserved message disappears while the modal is open, the modal SHALL close and the client SHALL stay paused.

Pressing Resume on a paused client with no preserved message SHALL open no modal and SHALL resume at once, as described in "Resume after a pause with no preserved draft re-plans". A staff viewer and an admin viewing as the accountant SHALL get the same modal.

#### Scenario: Planned time still ahead
- **WHEN** the accountant presses Resume on a client whose preserved message is planned for tomorrow at 10:00
- **THEN** the modal shows the message text and says it will be sent tomorrow at 10:00; on confirm the client is resumed and that message is sent tomorrow at 10:00

#### Scenario: Cancel
- **WHEN** the accountant reads the message in the modal and presses cancel
- **THEN** the client stays paused, nothing is sent, and the timeline still shows the paused line

#### Scenario: Planned time passed
- **WHEN** the accountant presses Resume two days after the planned time of the preserved message
- **THEN** the modal shows the message text and warns that it will be sent immediately; on confirm the same text is sent within seconds

#### Scenario: Time passes while the modal is open
- **WHEN** the modal says the message will be sent at 10:00, and the accountant presses confirm at 10:01
- **THEN** the client is not resumed by that press; the modal now warns that the message will be sent immediately, and a second confirm resumes and sends it

#### Scenario: Message awaits admin approval
- **WHEN** the accountant presses Resume on a paused client whose preserved message awaits the admin's approval
- **THEN** the modal shows the message text with the "awaiting admin approval" badge and says it is sent only after the admin approves; on confirm the client is resumed and nothing is sent until the admin approves

#### Scenario: The client writes while the modal is open
- **WHEN** a held first message is replaced by a fresh draft while the accountant has the modal open
- **THEN** the modal shows the fresh text, and a confirm resumes with that text

#### Scenario: Nothing preserved
- **WHEN** the accountant presses Resume on a paused client with no preserved message
- **THEN** no modal opens and the agent plans its next message, as today

#### Scenario: Staff viewer
- **WHEN** a staff viewer presses Resume on a paused client with a preserved message
- **THEN** the same modal opens, and confirm resumes the client exactly as for the accountant
