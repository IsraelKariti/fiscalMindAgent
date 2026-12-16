## MODIFIED Requirements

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
