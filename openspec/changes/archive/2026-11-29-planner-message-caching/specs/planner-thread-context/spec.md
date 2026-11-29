## MODIFIED Requirements

### Requirement: Planner sees its own unsent drafts in a separate block
When the planner prompt is built, the system SHALL include a block listing the agent's unsent outbound drafts for that client — drafts that were replaced by a newer plan before sending, and drafts held for admin review. Each entry SHALL show the draft's creation time, its channel, and its body. The block SHALL be separate from the message thread, and the message thread SHALL keep containing only delivered messages (sent outbound and received inbound). The message thread is shown as two sections — the old conversation and the new client messages (see `planner-prompt-caching`) — and neither SHALL contain an unsent draft. The block SHALL sit in the per-run part of the input, between those two sections.

#### Scenario: Burst of client messages
- **WHEN** a client sends three messages in a row, and each of the first two replaced the agent's scheduled reply before it was sent
- **THEN** the prompt for the third message lists the two replaced drafts in the unsent-drafts block, in chronological order, and the new-messages section shows the three client messages with no agent reply between them

#### Scenario: Draft held for review
- **WHEN** the agent's latest draft is held awaiting admin review and a new client message triggers a plan
- **THEN** the held draft appears in the unsent-drafts block

#### Scenario: No unsent drafts
- **WHEN** the client has no unsent outbound drafts in scope
- **THEN** the prompt contains no unsent-drafts block at all
