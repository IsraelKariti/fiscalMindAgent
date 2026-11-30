## MODIFIED Requirements

### Requirement: Work in flight on a deleted client stops
Any work that re-reads its client after the client was deleted (a planner run, a scheduled send, a re-plan, a document fetch, the send resync at boot, the closing message) SHALL find no live client and SHALL end without sending, writing documents, or recording a message on the deleted record. An error log line is acceptable; a message to the client is not.

#### Scenario: Planner finishes after delete
- **WHEN** a planner run is in progress for a client and the accountant deletes the client before the run writes its reply
- **THEN** no reply is sent and no reply is stored on the deleted record

#### Scenario: Boot resync
- **WHEN** the service restarts with a scheduled-send row that belongs to a deleted client
- **THEN** the send is not re-queued
