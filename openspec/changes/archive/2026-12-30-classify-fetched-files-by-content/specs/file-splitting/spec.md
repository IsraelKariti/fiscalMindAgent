## MODIFIED Requirements

### Requirement: The files cut from a downloaded file are shown on the step that cut them
The child files that code cut from a downloaded file SHALL be shown on the admin trace row of the step that decided the cut (`classify_fetched_file` of the downloaded file; `document_fetch.file_split` for a download made before that step existed), as attachment chips in page order beneath the step's usual content, with the same labels and the same behavior as the chips of the split step of a file a client sent: opening a chip opens the child file, and the row still opens the step detail when clicked outside the chips. A step whose file was not cut SHALL show no chips, and so SHALL the `classify_fetched_file` step of a child file.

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

#### Scenario: An older download
- **WHEN** an admin opens the conversation of a download that was cut before this change
- **THEN** its `document_fetch.file_split` step still shows the chips of its children
