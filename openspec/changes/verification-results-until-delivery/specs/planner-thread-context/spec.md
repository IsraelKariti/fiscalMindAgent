## REMOVED Requirements

### Requirement: Planner sees its own unsent drafts in a separate block
**Reason**: The planner no longer reads replies it wrote and never sent. The one thing such a reply could tell it and nothing else could — a file check result the client has not heard — now stays in the FILE CONTENT VERIFICATION RESULTS section until a message is delivered (see `verification-reply`).
**Migration**: None for stored data. The rule that the thread holds only delivered messages moves to the new requirement "The message thread holds only delivered messages".

### Requirement: Unsent drafts are labelled as never delivered
**Reason**: The block it describes is removed.
**Migration**: The system instructions say that a reply that was not delivered is not shown and that the client never read it (section `message_thread`).

### Requirement: The unsent-drafts block is bounded
**Reason**: The block it bounds is removed.
**Migration**: None.

## ADDED Requirements

### Requirement: The message thread holds only delivered messages
The message thread of the planner's input SHALL contain only delivered messages: outbound messages that were sent and inbound messages that were received. It is shown as two sections — the old conversation and the new client messages (see `planner-prompt-caching`) — and neither SHALL contain a reply of the agent that was not delivered. No other section of the input SHALL show the text of such a reply. The planner's instructions SHALL say that the thread shows delivered messages only, that several client messages in a row with no reply between them are normal, and that every new fact of the client's last message must be handled in the current run.

#### Scenario: Burst of client messages
- **WHEN** a client sends three messages in a row, and each of the first two replaced the agent's scheduled reply before it was sent
- **THEN** the input for the third message shows the three client messages with no agent reply between them, and no section shows the two replaced replies

#### Scenario: Reply held for review
- **WHEN** the agent's latest reply is held for the admin's review and a new client message starts a planner run
- **THEN** the input of that run does not show the held reply

#### Scenario: The trace still shows a replaced reply
- **WHEN** an admin opens the conversation trace of a client whose reply was replaced before it was sent
- **THEN** the replaced reply is shown on the trace as discarded, as before this change
