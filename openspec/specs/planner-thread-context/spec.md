# planner-thread-context Specification

## Purpose

Defines what the planner LLM is told about the agent's own messages when it decides the next action: delivered messages appear in the message thread, and drafts that were never delivered appear in a separate, clearly labelled block.

## Requirements

### Requirement: Unsent drafts are never treated as delivered in code rules
Code rules that depend on what was delivered — evidence quotes from client messages, the WhatsApp 24h window, and document-fetch readiness — SHALL ignore unsent drafts.

#### Scenario: Window with an unsent draft
- **WHEN** the client's last message is older than 24 hours and a free-form reply written one hour ago is still an unsent draft
- **THEN** the WhatsApp window is treated as closed and only a template may be sent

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
