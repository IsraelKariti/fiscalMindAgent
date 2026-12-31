## ADDED Requirements

### Requirement: Blocks are always shown with the trace rows
The timeline of an admin SHALL always show its trace rows in their blocks: the file blocks of this capability, and the message blocks, the run blocks and the held adapter steps of the capability `conversation-step-blocks`. There SHALL be no control that turns the blocks off, and no flat time-ordered list of trace rows. A stored position of the earlier "מקובץ" (or "לפי קובץ") checkbox SHALL be ignored.

Where a requirement of this capability or of `conversation-step-blocks` says "while the grouped toggle is on", the condition SHALL always hold. Where one says "with the grouped toggle off", the state no longer exists.

Blocks SHALL NOT change which rows are shown, only where they are shown: the view picker of the capability `conversation-trace` alone decides which rows are shown. A row that belongs to no block SHALL show in the main list at its time, as today.

#### Scenario: Code stages chosen
- **WHEN** an admin chooses "שלבי קוד" in the view picker
- **THEN** the rows of each received file are in that file's block, and the toolbar shows no "מקובץ" checkbox

#### Scenario: Earlier choice ignored
- **WHEN** an admin turned the "מקובץ" checkbox off before this change, and opens the trace after it with "שלבי קוד" chosen
- **THEN** the rows of each file are in blocks

#### Scenario: None chosen
- **WHEN** the view picker is on "ללא"
- **THEN** no trace row shows, so no block shows

#### Scenario: Row with no block
- **WHEN** a code step recorded no file, no client message and no planner run
- **THEN** it shows in the main list at its time

## MODIFIED Requirements

### Requirement: File blocks are shown to admins only
File blocks SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab. An accountant's session, and a staff member's session of an accountant, SHALL never see a file block, and SHALL receive no new data because of this capability.

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no file block is shown, and the conversation looks as it does today

## REMOVED Requirements

### Requirement: A grouped toggle turns the blocks on and off
**Reason**: The admin always reads the trace rows in their blocks, so the "מקובץ" checkbox is not needed.
**Migration**: None for the viewer: the blocks are always on. The flat time-ordered list of trace rows is gone. See "Blocks are always shown with the trace rows".
