## MODIFIED Requirements

### Requirement: A closing message follows the goal completion
When the goal completes and the client can receive a free-form WhatsApp message (an open 24h window and a configured sender), the agent SHALL send the client one closing message immediately: it thanks the client by first name and says the accountant will contact them if anything else is needed. The message SHALL be sent at most once per completion, SHALL appear in the client's timeline as a sent outbound message, and SHALL NOT be followed by any further scheduled message. When the client cannot receive a free-form WhatsApp message, no closing message is sent and the goal still completes. When the goal was completed by an admin's silent change of the status (`manual-conversation-status`), no closing message SHALL be sent and the accountant SHALL NOT be notified, whether the 24h window is open or not.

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

#### Scenario: Completed by the admin's silent change
- **WHEN** a full admin sets a client with a settled list to complete by hand, and the client wrote within the last 24 hours
- **THEN** the goal completes, no closing message is sent, and the accountant receives no notification
