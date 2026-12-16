## MODIFIED Requirements

### Requirement: Every outbound draft records what started its planning cycle
Every planning cycle SHALL carry a trigger, and the draft the cycle schedules SHALL record it. The triggers SHALL be: `client_message` (the client's turn settled: a message or files arrived), `agent_message_sent` (the agent's own scheduled message went out and the next one is planned), `file_verification` (a verification batch finished), `document_fetch` (a tax-authority fetch delivered or ended), `kickoff` (the client's first message), `team_answer` (the client's team answered a question), `admin_redraft`, `review_regenerate`, `admin_unpause` (the admin brake was released), `resume` (the accountant resumed the client and the agent redrafted), `goal_reopened`, `channel_changed` (the client's WhatsApp availability changed). A reminder (capability `weekly-reminder`), weekly or created by the agent, is written by code and belongs to no planning cycle: it SHALL record the trigger `weekly_reminder`, and the analytics SHALL NOT count it, sent or not.

#### Scenario: Draft after a client reply
- **WHEN** a client's message settles and the agent drafts the reply
- **THEN** that draft records the trigger `client_message`

#### Scenario: Draft after the agent's own send
- **WHEN** a scheduled message is sent and the agent plans the next follow-up
- **THEN** that draft records the trigger `agent_message_sent`

#### Scenario: First message
- **WHEN** the kickoff drafts the first message
- **THEN** that draft records the trigger `kickoff`

#### Scenario: Weekly reminder
- **WHEN** an annual report client received four weekly reminders and cancelled a fifth by writing
- **THEN** none of the five appears in the analytics figures
