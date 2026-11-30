## ADDED Requirements

### Requirement: The goal completes when the list is settled
The goal SHALL complete as soon as every item of the client's list is settled (approved, stated, not required or retired), with no confirmation from the client. The agent SHALL NOT send a summary of the list and SHALL NOT ask the client to confirm that the list is complete or that they have no other assets or liabilities. The planner run that finds the list settled SHALL end by completing the goal, except when the agent still has an open question to the client about a received file that matches no item of the list; that question SHALL be asked or answered first, and the goal SHALL complete in the first later run that finds the list settled with no such open question. A client whose list was already settled before this change and whose goal is still pending SHALL complete the same way, at their next planner run or at the accountant's next manual change of the list.

#### Scenario: Last document approved
- **WHEN** the verification approves the client's last pending document and no question about an unlisted file is open
- **THEN** the planner run that follows completes the goal, no summary is sent, and the client is not asked to confirm anything

#### Scenario: Last item closed by the client's words
- **WHEN** the client writes that they do not have the last pending item and the agent marks it not required
- **THEN** the same run completes the goal without a summary message

#### Scenario: Unlisted file still in question
- **WHEN** every item of the list is settled and the client sent a study-fund report that matches no item, which the agent has not asked about yet
- **THEN** the agent asks the client about that file, and the goal does not complete in that run

#### Scenario: Unlisted file answered with a new item
- **WHEN** the client answers that the unlisted study fund is theirs
- **THEN** an item is added for it, the list is settled again once that item is settled, and the goal completes then

#### Scenario: Client settled before this change
- **WHEN** a client's list was fully settled while the confirmation was still required, the client never confirmed, and a planner run starts after this change
- **THEN** that run completes the goal without asking for a confirmation

#### Scenario: Accountant settles the last item
- **WHEN** the accountant marks the last pending item as approved or not required from the workspace
- **THEN** the goal completes at once, with no confirmation from the client

#### Scenario: Status dot after completion
- **WHEN** the goal completes because the list is settled
- **THEN** the client's status dot is green in the sidebar and in the overview list

### Requirement: A closing message follows the goal completion
When the goal completes and the client can receive a free-form WhatsApp message (an open 24h window and a configured sender), the agent SHALL send the client one closing message immediately: it thanks the client by first name and says the accountant will contact them if anything else is needed. The message SHALL be sent at most once per completion, SHALL appear in the client's timeline as a sent outbound message, and SHALL NOT be followed by any further scheduled message. When the client cannot receive a free-form WhatsApp message, no closing message is sent and the goal still completes.

#### Scenario: Completion right after the last document
- **WHEN** the client's last document is approved within the 24h window and the goal completes
- **THEN** one closing message is sent at once, the timeline shows it as sent, and no further message is scheduled

#### Scenario: Accountant settles the last item manually inside the window
- **WHEN** the accountant marks the last pending item as approved from the workspace, and the client wrote within the last 24 hours
- **THEN** the goal completes and the same closing message is sent once

#### Scenario: Accountant settles the last item manually outside the window
- **WHEN** the accountant marks the last pending item as approved from the workspace, and the client's last message is older than 24 hours
- **THEN** the goal completes, no closing message is sent, and no template is sent in its place

#### Scenario: Sending the closing message fails
- **WHEN** the WhatsApp provider rejects the closing message
- **THEN** the goal still completes, the accountant notification is still sent, and the failure is logged without retrying the client message

## REMOVED Requirements

### Requirement: The closing summary asks only for the completeness confirmation
**Reason**: The owner decided that no confirmation is needed once every document of the list is retrieved. Clients stopped answering before the summary and stayed "in progress" for weeks with a full list.
**Migration**: None for clients. A summary that was already sent and never answered is ignored; the goal completes at the client's next planner run or the accountant's next manual change.

### Requirement: The confirmation completes the goal
**Reason**: Replaced by "The goal completes when the list is settled".
**Migration**: The stored confirmation fields of existing clients (`attestation_request_email_id`, `attestation_confirmed_at`, `attestation_evidence`) are no longer read or written; they stay in old rows untouched.

### Requirement: A closing message follows the completion
**Reason**: Its scenarios named the client's confirmation, which no longer exists. The rule continues unchanged under "A closing message follows the goal completion".
**Migration**: None. The closing message is sent in the same cases as before.
