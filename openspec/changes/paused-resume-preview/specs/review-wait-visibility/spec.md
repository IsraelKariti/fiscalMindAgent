## MODIFIED Requirements

### Requirement: The timeline shows that the message waits for the admin
When the next scheduled message awaits admin approval, the scheduled bubble SHALL carry an "awaiting admin approval" (ממתינה לאישור מנהל) badge for every viewer, accountant and admin alike. When the worker already held the message, the note under the bubble SHALL say in Hebrew that the planned time passed and the message waits for the admin's approval, instead of showing only a time. While the client is paused the timeline shows no scheduled bubble (capability `conversation-pause`), so the badge SHALL be shown in the modal that Resume opens, beside the text of the message.

#### Scenario: Accountant sees a pending draft
- **WHEN** an accountant opens a client whose scheduled message awaits approval and whose planned time is still ahead
- **THEN** the bubble shows the planned time and the awaiting-approval badge, and no approve control

#### Scenario: Accountant sees a held draft
- **WHEN** the planned time passed and the worker held the message
- **THEN** the bubble shows the awaiting-approval badge and the note says the time passed and the message waits for the admin's approval

#### Scenario: Admin sees the same bubble
- **WHEN** an admin viewing as the accountant opens the same client
- **THEN** the bubble shows the same badge and note, plus the approve control as today

#### Scenario: Paused client with a pending draft
- **WHEN** the accountant paused the client while its draft awaited approval
- **THEN** the timeline shows the paused line without the badge, and the modal that Resume opens shows the message with the awaiting-approval badge

### Requirement: A held message offers no pause control
When the worker already held the next scheduled message (its planned time arrived without the admin's approval), the scheduled bubble SHALL NOT offer the pause control. The regenerate control SHALL stay. A scheduled message whose planned time is still ahead SHALL keep the pause control, whether or not it awaits approval.

#### Scenario: Held message
- **WHEN** the planned time passed and the worker held the message
- **THEN** the bubble shows the awaiting-approval badge, the held note and the regenerate control, and no pause control

#### Scenario: Pending message, time ahead
- **WHEN** the message awaits approval and its planned time is one hour ahead
- **THEN** the bubble shows the pause control as today

#### Scenario: Client paused before the hold
- **WHEN** the accountant paused the client while the message awaited approval, and the planned time then passed
- **THEN** the timeline shows the paused line with the resume control, as for any paused client; nothing in this requirement changes the paused line
