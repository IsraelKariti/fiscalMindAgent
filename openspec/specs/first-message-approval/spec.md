# first-message-approval Specification

## Purpose

How a manual-kickoff client's first message reaches the client only after the accountant has read it: the kickoff drafts the message but keeps the client paused, and the accountant's resume is what sends it, at the planned time or immediately when that time has passed.

## Requirements

### Requirement: The kickoff drafts the first message and keeps the client paused
When the monday kickoff fires for a never-contacted, goal-open manual-kickoff client that has no stored or in-flight first draft, the system SHALL run the questionnaire intake as today and have the agent draft the first message. What happens next depends on the instance's first-message approval setting.

With approval **on** (default), the kickoff SHALL create or keep the client paused, store the draft with its planned send time and keep the client paused. NO send SHALL be queued. The timeline SHALL show the client as any paused client is shown (capability `conversation-pause`): the paused line with a Resume button, and neither the text of the draft nor its planned time. The accountant reads the draft and its timing in the modal that Resume opens.

With approval **off**, the kickoff SHALL create the client not paused, store the draft with its planned send time and queue the send for that time, exactly as a resumed client's draft is queued today. The timeline SHALL show the draft as a scheduled message, with its text and its planned time and no Resume button, and the message SHALL be sent at its planned time with no accountant action.

In both cases the kickoff audit and the monday status sync SHALL stay as they are today; nothing on the monday board changes. The kickoff SHALL start the client whether or not it is paused: a never-contacted client with no stored draft and no draft being written is startable.

#### Scenario: Kickoff
- **WHEN** the accountant clicks the kickoff button on a never-contacted client's board row and the instance's first-message approval is on
- **THEN** the agent drafts the first message, the client stays paused, nothing is sent, and the timeline shows the paused line with a Resume button and not the text of the draft

#### Scenario: Kickoff with approval off
- **WHEN** the accountant clicks the kickoff button on a never-contacted client's board row and the instance's first-message approval is off
- **THEN** the client is created not paused, the agent drafts the first message, the timeline shows it as a scheduled message without a Resume button, and the message is sent at its planned time

#### Scenario: Repeat kickoff
- **WHEN** the kickoff fires again for a client whose first draft already exists, is being written, or was already sent
- **THEN** the system acknowledges the event and changes nothing

#### Scenario: Drafting fails for good
- **WHEN** every drafting attempt of the held first message fails
- **THEN** the client stays paused with no draft, the timeline shows the paused line with a Resume button, and a later resume starts the conversation with a fresh draft as today

#### Scenario: Drafting fails for good with approval off
- **WHEN** the instance's first-message approval is off and every drafting attempt of the first message fails
- **THEN** the client stays not paused with the failed-draft notice and its retry control, and a repeat kickoff drafts again

#### Scenario: Accountant pauses an auto-started client before its first message goes out
- **WHEN** the instance's first-message approval is off, a client's first message is scheduled, and the accountant pauses the client before the planned time
- **THEN** the draft is preserved, the timeline shows the paused line with a Resume button and no longer the text of the draft, and Resume sends that same draft as for a held first message

### Requirement: Resume sends the preserved draft, at its time or immediately with a warning
When the accountant presses Resume on a client that has a preserved draft, the workspace SHALL first show the resume modal of capability `conversation-pause`: the text of the preserved draft and its timing, with confirm and cancel. The client SHALL be resumed only after the accountant confirms. On confirm the system SHALL send that draft at its planned time when that time is still ahead. When the planned time has passed, the modal SHALL warn, in Hebrew, that the planned time has passed and the message will be sent immediately on resume, and on confirm the system SHALL send the **same** preserved draft right away; it SHALL NOT draft a new message. The past-due check SHALL use the current time, not the time the page was loaded. This rule applies to every resume of a client with a preserved draft, first message or later follow-up alike.

#### Scenario: Planned time still ahead
- **WHEN** the accountant resumes a held first message whose planned time is in one hour
- **THEN** the modal shows the text and the planned time with no warning, and on confirm that message is sent in one hour

#### Scenario: Planned time passed
- **WHEN** the accountant resumes a held first message two days after it was drafted
- **THEN** the modal shows the text and warns that the message will be sent immediately; on confirm the same drafted text is sent within seconds; on cancel the client stays paused and nothing is sent

#### Scenario: Time passes while the page is open
- **WHEN** the planned time passed after the page was loaded and the accountant then clicks Resume
- **THEN** the modal shows the warning (the check uses the current time)

#### Scenario: Later follow-up resumed late
- **WHEN** the accountant resumes a mid-conversation client whose preserved follow-up's planned time has passed
- **THEN** the same modal with the warning is shown and, on confirm, that preserved follow-up is sent immediately

### Requirement: A reply before the first message refreshes the held draft
While the first message is held, an inbound WhatsApp message or file from the client SHALL be stored and processed as today, and the deferred re-plan that follows SHALL replace the held draft with a fresh one that accounts for the inbound turn, still held with the client paused. Nothing SHALL be sent until the accountant resumes.

#### Scenario: Client writes first
- **WHEN** a client whose first message is held sends a WhatsApp message
- **THEN** the message appears in the timeline, nothing is sent to the client, and the timeline shows a re-drafted first message, still paused

### Requirement: Each manual-kickoff agent instance has a first-message approval setting
Every agent instance of a manual-kickoff agent type SHALL carry a first-message approval setting, on or off, with a default of on for new and existing instances. An admin SHALL be able to read and change the setting on the agent's admin page, through an in-app confirm modal (never a browser dialog). The accountant's workspace SHALL NOT offer a control for the setting. A change SHALL apply to clients enrolled after the change: a client already holding a first draft keeps holding it until the accountant resumes it, and a client already running keeps running. An agent type that is not manual-kickoff SHALL NOT show the setting.

#### Scenario: Default
- **WHEN** an admin activates a manual-kickoff agent for an accountant without touching the setting
- **THEN** the instance's first-message approval is on, and the admin page shows it as on

#### Scenario: Admin turns the setting off
- **WHEN** an admin turns first-message approval off on an instance and confirms the modal
- **THEN** the admin page shows it as off, and the next client enrolled by the kickoff starts without a hold

#### Scenario: Existing held client is untouched by the switch
- **WHEN** a client's first message is held and the admin then turns first-message approval off
- **THEN** that client stays paused with its held draft and its Resume button until the accountant resumes it

#### Scenario: Not a manual-kickoff type
- **WHEN** the admin opens the agent page of an agent type that is not manual-kickoff
- **THEN** no first-message approval control is shown, and a request to set it is refused as not applicable
