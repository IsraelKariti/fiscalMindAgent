## ADDED Requirements

### Requirement: A child file may hold pages that are not one run
A child file SHALL be able to hold pages of its original that are not one run of consecutive pages (for example pages 1, 2 and 5). Such a child SHALL record the full list of its pages, in the order of the original, next to its first and last page. Wherever a child's pages are shown or named — the attachment label, the documents list, the download file name, and the line the planner sees — a child with a page list SHALL show the list as runs, for example "pages 1-2, 5", and SHALL NOT show only its first and last page. A child whose pages are one run SHALL be recorded and shown as before.

Only a cut made by code SHALL produce such a child. The page ranges the split step's model proposes SHALL stay consecutive, and the split gate SHALL check them as before.

#### Scenario: A child with pages 1, 2 and 5
- **WHEN** code cuts a seven-page original "report.pdf" and one part holds pages 1, 2 and 5
- **THEN** the child holds these three pages in this order, records the page list, and its attachment label reads "report.pdf · pages 1-2, 5"

#### Scenario: A child with one run of pages
- **WHEN** a part holds pages 3 and 4
- **THEN** the child records its first page 3 and its last page 4 with no page list, and its label reads "report.pdf · pages 3-4"

#### Scenario: The planner's view
- **WHEN** the planner cycle runs after a file was cut and one child holds pages 1, 2 and 5
- **THEN** the child's line names pages 1-2, 5 of its original

#### Scenario: A file a client sent
- **WHEN** the split step's model answers pages 1-2 and page 5 for a five-page PDF a client sent
- **THEN** the gate rejects the answer because pages 3 and 4 belong to no range, as before

### Requirement: The files cut from a downloaded file are shown on the step that cut them
The child files that code cut from a downloaded file SHALL be shown on the admin trace row of the step that cut it (`document_fetch.file_split`), as attachment chips in page order beneath the step's usual content, with the same labels and the same behavior as the chips of the split step of a file a client sent: opening a chip opens the child file, and the row still opens the step detail when clicked outside the chips. A step whose file was not cut SHALL show no chips.

The delivery message in the conversation SHALL show the downloaded files as the site gave them and SHALL NOT show a child cut from them. The "copy conversation" text SHALL list only the downloaded files under that message. An accountant's session SHALL NOT receive or show the chips, and SHALL see the child files only in the documents list.

#### Scenario: A cut download in the conversation
- **WHEN** a delivery message carried two downloaded files and code cut one of them into three children
- **THEN** the message shows two attachments, and the step row of the cut file, when the admin's code-steps toggle is on, shows three chips

#### Scenario: Opening a child from the step row
- **WHEN** the admin clicks the chip of the child with pages 3 and 6
- **THEN** the file view opens on the child file that holds these two pages only, and the step detail does not open

#### Scenario: A download that was not cut
- **WHEN** a downloaded file holds one fund and was not cut
- **THEN** its step row shows no chips

#### Scenario: Accountant's view
- **WHEN** an accountant opens the conversation of a client whose downloaded file was cut into three children
- **THEN** the delivery message shows only the downloaded files, no trace rows are shown, and the three children are listed only on the Documents tab
