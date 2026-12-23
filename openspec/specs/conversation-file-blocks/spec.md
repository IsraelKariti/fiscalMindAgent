# conversation-file-blocks Specification

## Purpose
How the admin trace of a client's conversation groups the LLM calls and the code steps of each received file into one block per file, with the parts cut out of a file nested inside the original's block, so that the work on one file can be read on its own when several files are processed at the same time. A row joins a block only by the file it recorded; nothing is guessed from the time of a row.

## Requirements

### Requirement: A trace row belongs to at most one received file
A trace row of the conversation timeline (an LLM call row or a code step row) SHALL belong to a received file when the row recorded that file:
- an LLM call row belongs to the file the call recorded that it read;
- a code step row belongs to the file that is its recorded target;
- a code step row whose recorded target is a document list item belongs to the one received file its recorded details name (today: `verify_extraction`, `document.verified`, `document.verification_failed` after a failed check, `client.spouse_inferred`).

One kind of row is an exception: a tool-call step (a step named after a planner tool, for example `tie_file`) that recorded a planner run SHALL belong to no file. It belongs to its run (capability `conversation-step-blocks`). A tool-call step that recorded no run, as every such step recorded before runs were recorded, SHALL belong to its file as above.

A row SHALL belong to a file only when that file is one of the client's files that the timeline knows. A row that recorded no file, or a file the timeline does not know, SHALL belong to no file. A message bubble and a discarded draft SHALL belong to no file. The timeline SHALL never guess the file of a row from its time or from the rows around it.

#### Scenario: Per-file call
- **WHEN** a `File Classification` call recorded the file "harel.pdf"
- **THEN** its row belongs to "harel.pdf"

#### Scenario: Step with a file target
- **WHEN** a `validate_classification` step has the file "harel.pdf" as its target
- **THEN** its row belongs to "harel.pdf"

#### Scenario: Tool-call step of a run
- **WHEN** a `tie_file` step has the file "harel.pdf" as its target and recorded its planner run
- **THEN** its row belongs to no file

#### Scenario: Old tool-call step
- **WHEN** a `tie_file` step has the file "harel.pdf" as its target and was recorded before steps recorded their run
- **THEN** its row belongs to "harel.pdf"

#### Scenario: Verification step
- **WHEN** a `verify_extraction` step has a document list item as its target and its details name the file "harel.pdf"
- **THEN** its row belongs to "harel.pdf"

#### Scenario: Row about no file
- **WHEN** the trace shows a `Planner` call, a `validate_message` step and a `document.collected` step
- **THEN** none of them belongs to a file

#### Scenario: Old row without a file
- **WHEN** a `translate_request` step was recorded before the adapter steps recorded a file, and it sits in time between the rows of "harel.pdf"
- **THEN** it belongs to no file

#### Scenario: File that is gone
- **WHEN** a call recorded a file that is no longer among the client's files
- **THEN** its row belongs to no file

### Requirement: The rows of a file are shown in the file's block
While the **grouped** toggle is on, the timeline SHALL show every trace row that belongs to a file inside that file's block, and SHALL NOT show that row in the main list. A file block is one bordered card, visually separate from the rows around it. Inside a block the rows SHALL be in time order, by the same ordering rule as the main list, and each row SHALL look and behave exactly as it does in the main list: the same chip or step row, the same modal on click, the same cost pill, the same warning and error styles, the same chips of cut-out files under a `validate_file_split` row. The adapter steps of a call of the block are held under the call's row, as the capability `conversation-step-blocks` says.

A block SHALL hold only the rows the trace toggles show. With the **LLM calls** toggle off, a block holds no call rows; with the **code steps** toggle off, it holds no step rows. A file whose rows are all hidden by the toggles SHALL have no block, except as the next requirement says for a split file.

The block of a file SHALL sit in the main list at the place of the earliest row shown in it, or in a block inside it. A row that belongs to no file SHALL NOT be in a file block; where it shows is set by the capability `conversation-step-blocks`. Message bubbles, their attachment chips, the message count and the "copy conversation" text SHALL NOT change.

#### Scenario: Two files processed at the same time
- **WHEN** a client sends "leumi.pdf" and "harel.pdf" in one turn, their rows are recorded mixed in time, and the admin has the LLM calls, code steps and grouped toggles on
- **THEN** the timeline shows the client's message, then one block "leumi.pdf" with all rows of that file, then one block "harel.pdf" with all rows of that file, and no row of either file outside its block

#### Scenario: A file sent while another is still processed
- **WHEN** the client sends "clal.pdf" while "harel.pdf" is still being checked, and rows of "harel.pdf" are recorded after the first rows of "clal.pdf"
- **THEN** the late rows of "harel.pdf" are inside the "harel.pdf" block, and the "clal.pdf" block sits below its own message

#### Scenario: Rows from a later run
- **WHEN** the planner ties "harel.pdf" to a list item in a run two minutes after the file was classified, and the file's content is then read and checked
- **THEN** the `File Content Extraction` call and the `verify_extraction` row are inside the "harel.pdf" block, after the classification rows, and the `tie_file` row is inside the block of its run

#### Scenario: Rows about no file stay
- **WHEN** the same turn recorded a `Planner` call and a `validate_message` step
- **THEN** both stay outside every file block; they show in the block of their run

#### Scenario: Only code steps shown
- **WHEN** the code steps toggle is on and the LLM calls toggle is off
- **THEN** each file block holds the step rows of its file and no call row

#### Scenario: Nothing to show
- **WHEN** the LLM calls and code steps toggles are both off
- **THEN** the timeline shows no file block

### Requirement: A part cut out of a file has its own block inside the original's block
A file that was cut out of a larger file SHALL have its own block, and that block SHALL sit inside the block of the original file, at the place of the part's earliest shown row among the original's rows. The original's block SHALL hold directly only the rows that belong to the original itself (for example its screen rows, the `File Splitting` call and the `validate_file_split` row). The block of a part SHALL hold only the rows of that part.

The block of a part SHALL look different from the block of an original file, by more than its position: its own colour, its own border style and its own icon on the top line. A reader SHALL be able to tell a part's block from an original's block without reading the labels. The chips of the parts under the `validate_file_split` row SHALL use the same colour as the parts' blocks.

When a part has a shown row and the original has none, the original's block SHALL still be shown, holding the part's block.

#### Scenario: Split into three parts
- **WHEN** "scan.pdf" was split into three parts, each part was classified, and one part was tied, read and checked
- **THEN** the timeline shows one block "scan.pdf" that holds the screen rows, the `File Splitting` call and the `validate_file_split` row with its three chips, and then three blocks, one per part, each with the classification rows of that part; the tied part's block also holds its `File Content Extraction` and `verify_extraction` rows, and the `tie_file` row is in the block of its run

#### Scenario: Classification rows of the parts do not mix
- **WHEN** the three parts were classified one after another
- **THEN** each `File Classification` call and its `validate_classification` row are in the block of their own part, and none is directly in the original's block

#### Scenario: A part looks different from the original
- **WHEN** the admin looks at the block of "scan.pdf" with its three parts
- **THEN** the original's block and the parts' blocks differ in colour, border style and icon, and the three chips under the `validate_file_split` row have the colour of the parts' blocks

#### Scenario: Original with no shown row
- **WHEN** the LLM calls toggle is on, the code steps toggle is off, and a failed `File Splitting` call left the original with no shown row while a part has a `File Classification` call
- **THEN** the original's block is shown and holds the part's block

### Requirement: The top of a block names the file and opens and closes the block
The top line of a block SHALL show the file's label as the timeline labels the same file's attachment chip (display name, else original name; for a cut-out part the original's label and the page range), and the time of the earliest row shown in the block. The label SHALL keep its own text direction, so a Hebrew name reads right to left.

The top line SHALL show a warning mark when a row shown in the block, or in a block inside it, is a failed check (a result of false), a step of warning or critical severity, or a failed LLM call. A block with no such row SHALL show no mark.

A click on the top line SHALL close an open block and open a closed one. There SHALL be no separate expand button. A closed block SHALL show only its top line. Every block SHALL be open when the conversation is opened. The top line SHALL be operable with the keyboard and SHALL tell assistive technology whether the block is open.

The top line SHALL also carry a control that opens the file in the file viewer the attachment chips use. Using that control SHALL NOT close or open the block.

#### Scenario: Label of a part
- **WHEN** a part cut from "scan.pdf", pages 4-5, has the display name "אישור יתרות - בנק לאומי"
- **THEN** the top line of its block reads the display name, then "scan.pdf", then the page range, like the part's attachment chip

#### Scenario: Failed check
- **WHEN** the `verify_extraction` row of a part has the result false
- **THEN** the top line of the part's block and the top line of the original's block both show the warning mark

#### Scenario: Clean file
- **WHEN** every row of a file passed
- **THEN** the top line of its block shows no warning mark

#### Scenario: Close and open
- **WHEN** the admin clicks the top line of an open block, and then clicks it again
- **THEN** the block first shows only its top line, and then shows its rows again

#### Scenario: Open the file
- **WHEN** the admin uses the open-file control on the top line of a block
- **THEN** the file viewer opens on that file and the block stays as it was

#### Scenario: Keyboard
- **WHEN** the admin moves focus to the top line of a block and presses Enter
- **THEN** the block closes or opens

### Requirement: A grouped toggle turns the blocks on and off
The trace toolbar of the workspace conversation tab SHALL show one toggle labelled "מקובץ", beside the other trace toggles, while the **LLM calls** toggle or the **code steps** toggle is on. It is the one toggle of every kind of block: the file blocks of this capability, and the message blocks, the run blocks and the held adapter steps of the capability `conversation-step-blocks`. It SHALL be on the first time an admin opens the trace in a browser, and its last position SHALL be remembered per browser, as the other trace toggles are. A browser that stored a position for the earlier "לפי קובץ" toggle SHALL keep that position for this toggle.

With the toggle off, the timeline SHALL show no block of any kind and every trace row SHALL show in the main list in time order, exactly as before blocks existed. The toggle SHALL NOT change which rows are shown, only where they are shown.

#### Scenario: First time on
- **WHEN** an admin opens the trace in a browser that never stored a grouped choice, with the code steps toggle on
- **THEN** the grouped toggle is shown and is on, and the rows of each file are in blocks

#### Scenario: Turned off
- **WHEN** the admin turns the grouped toggle off
- **THEN** every trace row shows in the main list in time order, and no block is shown

#### Scenario: Remembered position
- **WHEN** the admin turns the grouped toggle off, reloads the page and reopens a client's conversation tab
- **THEN** the grouped toggle is still off

#### Scenario: Earlier choice kept
- **WHEN** an admin turned the "לפי קובץ" toggle off before this change, and opens the trace after it
- **THEN** the grouped toggle is off

#### Scenario: Only planner calls shown
- **WHEN** the planner calls toggle is on and the LLM calls and code steps toggles are off
- **THEN** the grouped toggle is not shown

### Requirement: A jump to a file opens the blocks that hide it
When "show in conversation" targets a file whose place in the timeline is inside a closed block (the chip of a cut-out part under the `validate_file_split` row), the timeline SHALL open that block, and every closed block around it, before it scrolls to the place and highlights it.

#### Scenario: Part inside a closed block
- **WHEN** the admin closed the block of "scan.pdf" and then activates "הצגה בשיחה" on a part cut from it
- **THEN** the "scan.pdf" block opens, the timeline scrolls to the part's chip under the `validate_file_split` row, and the chip is highlighted for about two seconds

### Requirement: File blocks are shown to admins only
File blocks and the grouped toggle SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab. An accountant's session, and a staff member's session of an accountant, SHALL never see a file block or the toggle, and SHALL receive no new data because of this capability.

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no file block and no grouped toggle are shown, and the conversation looks as it does today
