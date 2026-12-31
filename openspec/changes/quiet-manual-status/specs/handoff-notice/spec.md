## MODIFIED Requirements

### Requirement: The notice is skipped when the stop no longer holds
The notice SHALL be sent only to a client that, at send time, is still paused and still marked stopped by the collection window. A client the accountant resumed, a client that got a new due date, a client whose goal is complete, a deleted client, and a client handed off because the client declined SHALL NOT receive the notice. A client whose stop was set by an admin's silent change of the status (`manual-conversation-status`) SHALL NOT receive the notice, on any day, for as long as that change stands. While the platform kill switch is on, or while an admin has paused the agent's communications for the client, the notice SHALL NOT be sent, and SHALL be sent on a later business morning once the block is lifted, within the 7 days.

#### Scenario: Accountant resumes before the morning
- **WHEN** a client is stopped on Friday at 00:10 and the accountant resumes the client on Saturday evening
- **THEN** no notice is sent on Sunday

#### Scenario: New due date before the morning
- **WHEN** the accountant gives a stopped client a new due date two weeks ahead before the notice is sent
- **THEN** no notice is sent now, and a notice is sent after the stop that follows the new date

#### Scenario: Declined client
- **WHEN** a client declined the WhatsApp collection and is handed off for that reason
- **THEN** the client receives no handoff notice

#### Scenario: Admin pause
- **WHEN** an admin paused communications on Wednesday and lifts the pause on Thursday afternoon, for a client stopped on Wednesday at 00:10
- **THEN** no notice is sent on Wednesday or Thursday, and the client receives it on Sunday at 09:00

#### Scenario: Stop set by hand
- **WHEN** a full admin sets a client to window ended by hand on Tuesday afternoon
- **THEN** the client receives no handoff notice on Wednesday at 09:00, and none on a later morning

#### Scenario: Stop set by hand, then a real stop
- **WHEN** a client that was set to window ended by hand gets a new due date, and the overdue scan stops it after that date
- **THEN** the client receives the handoff notice on the next business morning, as any stopped client
