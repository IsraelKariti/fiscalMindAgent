## MODIFIED Requirements

### Requirement: Fetched files are exempt from content analysis
A file the platform fetches from an external site on the client's behalf SHALL be stored with the analysis status "not needed" from the moment it is saved. It SHALL never be visible with the status "pending". Such a file SHALL NOT be quarantined and SHALL NOT count as client-supplied evidence for any planner-proposed state change. The agent's transcript view of the file SHALL state that content analysis does not apply because the platform fetched the file itself and linked it to its document.

One exception: the original of a fetched file that code cut into one file per fund SHALL be stored with the analysis status "split" from the moment it is saved, and every file cut from it SHALL be stored with the status "not needed". The agent's transcript view of such an original SHALL state that the platform split it into separate files and that it is never matched to a document.

#### Scenario: Delivery of a fetched document
- **WHEN** a fetch session delivers one or more documents for a client
- **THEN** every saved file carries analysis status "not needed" and is linked to its target document as today

#### Scenario: Agent reads a fetched file
- **WHEN** the agent prompt lists a file with status "not needed"
- **THEN** the file's analysis line says content analysis is not applicable because the platform fetched the file and linked it, not that analysis is unavailable or pending

#### Scenario: Existing fetched files
- **WHEN** the backfill migration runs against a database holding fetched files still marked "pending"
- **THEN** those files are updated to "not needed" and files from other sources are left unchanged

#### Scenario: A fetched file that code cut
- **WHEN** a fetch session delivers a file that code cut into three files
- **THEN** the original carries the status "split" and is linked to no document, and each of the three files cut from it carries the status "not needed"

## ADDED Requirements

### Requirement: A downloaded file cut by code keeps its original and gives one file per part
Where a site's own specification says that code cuts a downloaded file into parts (Altshuler Shaham), the cut SHALL be decided by code alone, from the text of the file, with no model call. The original file SHALL be stored unchanged. The original SHALL NOT be attached to a list item, SHALL NOT count as evidence for collecting a document, SHALL NOT be sent to the file check, and SHALL NOT be attached by a planner action. The agent SHALL see the original marked as split into separate files.

Each part SHALL be stored as a file of the same client and of the same delivery message as the original. It SHALL hold exactly the pages of its part, in the order of the original, and SHALL record its original and its pages. A part SHALL be treated like any downloaded file: attached to a list item by the site's rule, and sent to the file check on its own.

Delivering the same session again SHALL NOT create a second copy of the original or of any part. When the cut or the storing of a part fails, no part of that file SHALL stay stored, and the whole file SHALL be delivered uncut, as a file of the site was delivered before the site cut files.

#### Scenario: A file cut into three parts
- **WHEN** code cuts a downloaded seven-page file into three parts
- **THEN** four files are stored for the delivery: the original, linked to no item, and three files that each hold the pages of one part and point to the original

#### Scenario: The file check reads one part
- **WHEN** the provident fund part of a cut file is attached to the client's provident fund item
- **THEN** the file check of that item reads the two pages of the provident fund part only, not the pages of the other funds

#### Scenario: The planner tries to attach the original
- **WHEN** the planner's answer attaches the original of a cut file to a list item
- **THEN** the attach is refused, the original stays unlinked, and the item is not collected because of it

#### Scenario: The same session is delivered twice
- **WHEN** the delivery of a session runs a second time after it stored the original and three parts
- **THEN** no additional file is stored

#### Scenario: The cut fails
- **WHEN** the PDF library fails while it builds the second of three parts
- **THEN** no part of that file stays stored, the file is delivered whole, and the delivery completes
