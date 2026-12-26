## MODIFIED Requirements

### Requirement: A viewer cannot change anything
Apart from the conversation-flow actions (pause, resume, send now, retry send, retry or regenerate a draft), the server SHALL refuse every request from a viewer that would change data: adding, editing or deleting a client, changing a client's WhatsApp setting or due date, acting on a document row, approving a draft under admin review, changing settings or connections, and managing the staff list. The refusal SHALL be an "access is read-only" error that changes nothing. The workspace SHALL NOT show a viewer any of those controls; where the accountant sees such a control, the viewer sees nothing in its place.

#### Scenario: Delete request from a viewer
- **WHEN** a request to delete a client arrives under a viewer's session
- **THEN** the request is refused as read-only and the client is unchanged

#### Scenario: Document action from a viewer
- **WHEN** a request to approve, remove or mark a document row arrives under a viewer's session
- **THEN** the request is refused as read-only and the row is unchanged

#### Scenario: Edit request from a viewer
- **WHEN** a request to edit a client's details, WhatsApp setting or due date arrives under a viewer's session
- **THEN** the request is refused as read-only and the client is unchanged

#### Scenario: Client screen for a viewer
- **WHEN** a viewer opens a client
- **THEN** there is no edit or delete control, no WhatsApp toggle, no due-date edit, no approve-draft control, and the document rows show no actions menu, while the pause, resume, send now, retry and regenerate controls appear where the accountant would see them

#### Scenario: Sidebar for a viewer
- **WHEN** a viewer looks at the client list
- **THEN** there is no add-client control
