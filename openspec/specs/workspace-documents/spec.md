# workspace-documents Specification

## Purpose
What the workspace documents tab shows an accountant about one client: the required-documents checklist, the files received for each item, and the files that matched no item.

## Requirements

### Requirement: One card lists documents and their files
The documents tab SHALL show a single required-documents card. It SHALL NOT show a separate card that lists all received files.

#### Scenario: Documents tab layout
- **WHEN** an accountant opens a client's documents tab
- **THEN** the tab shows the required-documents card and no separate "files received" card

### Requirement: Linked files appear under their checklist item
Every received file that is linked to a checklist item SHALL appear as its own sub-row under that item. Each sub-row SHALL show the file's display name (label when present, otherwise filename), its size and received date, its content-analysis line, and view and download controls.

#### Scenario: Single linked file
- **WHEN** a checklist item has exactly one linked file
- **THEN** the item shows one sub-row with that file's name, size, date, analysis line, and view/download controls

#### Scenario: Several linked files
- **WHEN** a checklist item has more than one linked file (for example two uploads of the same document, or several employers' 106 forms)
- **THEN** the item shows one sub-row per file, oldest first, and every file has its own view/download controls

### Requirement: Content-analysis line per file
Each file sub-row SHALL show the result of the content analysis. When analysis is done, the line SHALL state the identified document kind and, when known, the tax year and subject name. When analysis is not done, the line SHALL show a status badge: pending, failed, or unsupported. A file the platform fetched itself (analysis status "not needed") SHALL show a neutral "fetched automatically from the site" badge with a tooltip explaining that content analysis does not apply, and SHALL NOT be shown as pending. A file that was split into several documents (analysis status "split") SHALL show a neutral "split into N documents" badge, where N is the number of its child files, with a tooltip explaining that each document inside it is listed as its own file; it SHALL NOT show a verdict line and SHALL NOT be shown as pending. A file blocked by the injection filter SHALL show a "blocked" badge instead of a verdict. A done analysis that suspects prompt injection SHALL add a "suspicious content" badge, and one that found the file not legible SHALL add a "not legible" badge.

#### Scenario: Analysis done
- **WHEN** a file's analysis finished and identified a bank balance for tax year 2025 for "Israel Kariti"
- **THEN** its sub-row shows a line naming the document kind, the tax year, and the subject name

#### Scenario: Analysis pending
- **WHEN** a file was received but its analysis has not finished
- **THEN** its sub-row shows a "not yet analyzed" badge and no verdict line

#### Scenario: Fetched file
- **WHEN** a file was fetched by the platform from an external site (status "not needed")
- **THEN** its sub-row shows a "fetched automatically from the site" badge with a tooltip, and not the "not yet analyzed" badge

#### Scenario: Split file
- **WHEN** a file was split into three child files (status "split")
- **THEN** its entry shows a "split into 3 documents" badge with a tooltip, no verdict line, and not the "not yet analyzed" badge

#### Scenario: Blocked file
- **WHEN** the injection filter blocked a file
- **THEN** its sub-row shows a "blocked" badge with an explanatory tooltip and no verdict line

#### Scenario: Suspicious content
- **WHEN** a file's analysis finished and flagged suspected prompt injection
- **THEN** its sub-row shows the verdict line together with a "suspicious content" badge

### Requirement: Unmatched files group
Files linked to no checklist item SHALL appear in a group titled "קבצים ללא שיוך", the last tab of the required-documents card. The card SHALL NOT show the title "קבצים ללא התאמה למסמך נדרש". Each entry SHALL show the same file detail and controls as a linked-file sub-row. The group SHALL be shown only when at least one such file exists, and its title SHALL include the count.

#### Scenario: A file matched nothing
- **WHEN** a client sent a file whose analysis matched no required document
- **THEN** the card shows the "קבצים ללא שיוך" group with that file, its analysis line, and view/download controls

#### Scenario: All files matched
- **WHEN** every received file is linked to a checklist item
- **THEN** the unmatched group is not shown

#### Scenario: File later linked
- **WHEN** an unmatched file becomes linked to a checklist item and the tab is refreshed
- **THEN** the file moves from the unmatched group to a sub-row under that item

### Requirement: Progress count unchanged
The card's header progress badge SHALL keep counting checklist items (approved out of in-goal items), not files. Unmatched files SHALL NOT change the count.

#### Scenario: Unmatched file does not affect progress
- **WHEN** a client has five of six items approved and one unmatched file
- **THEN** the header badge still reads five of six

### Requirement: Every checklist row shows its status
Each row of the capital-declaration documents list SHALL show a status badge that names the row's current status, for every status: unresolved, pending, claimed, collected, approved, stated, not required and retired. The badge SHALL be the only element on the row that uses status wording. A stated row SHALL sit among the settled rows and SHALL show, under the badge, a clickable note quoting the client's words (the `chat-stated-cost` capability).

#### Scenario: Pending row
- **WHEN** a checklist item is pending
- **THEN** its row shows a badge saying the document is awaited from the client

#### Scenario: Unresolved row
- **WHEN** a checklist item is unresolved
- **THEN** its row shows a badge saying the item is still being clarified with the client

#### Scenario: Not-required row
- **WHEN** a checklist item is not required
- **THEN** its row shows a "not required" badge, and no button on the row carries that wording

#### Scenario: Collected row with stalled verification
- **WHEN** a checklist item is collected and its verification stalled or is unavailable
- **THEN** its badge says verification failed, styled as a danger badge

#### Scenario: Stated row
- **WHEN** a vehicle cost declaration was stated in the chat
- **THEN** its row shows a badge saying stated in chat, sits among the settled rows, and a note under it quotes the client's message

### Requirement: Row actions live in one actions menu
Each row of the capital-declaration documents list SHALL offer its actions through a single actions-menu button at the end of the row. The row SHALL NOT show inline action buttons or a standalone remove button. Every action label in the menu SHALL be a verb phrase that describes what the action does, never a bare status name.

#### Scenario: Row at rest
- **WHEN** an accountant views a checklist row without opening its menu
- **THEN** the row shows the document name, description, status badge and one actions-menu button, and no other action control

#### Scenario: Opening the menu
- **WHEN** the accountant activates the actions-menu button
- **THEN** a menu opens next to the button listing the actions available for that row's status, with the remove action last and visually marked as destructive

#### Scenario: Choosing an action
- **WHEN** the accountant chooses an action from the menu
- **THEN** the menu closes, the action runs, and the list refreshes with the row in its new group

#### Scenario: Action in progress
- **WHEN** an action on the card is still running
- **THEN** the actions-menu buttons are disabled until it finishes

### Requirement: Actions offered per status
The actions menu SHALL offer exactly these actions per row status, each with the same effect it has today: unresolved — mark as required, mark as not required, remove; pending — mark as not required, remove; claimed — confirm receipt, remove; collected — approve manually, remove; approved, stated, not required or retired — return to required, remove.

#### Scenario: Pending row menu
- **WHEN** the accountant opens the menu of a pending row
- **THEN** it lists "mark as not required" and "remove", and nothing else

#### Scenario: Unresolved row menu
- **WHEN** the accountant opens the menu of an unresolved row
- **THEN** it lists "mark as required", "mark as not required" and "remove"

#### Scenario: Not-required row menu
- **WHEN** the accountant opens the menu of a not-required row and chooses "return to required"
- **THEN** the row moves to the pending group

#### Scenario: Stated row menu
- **WHEN** the accountant opens the menu of a stated row
- **THEN** it lists "return to required" and "remove", and choosing "return to required" moves the row to the pending group

#### Scenario: Remove
- **WHEN** the accountant chooses "remove" from any row's menu
- **THEN** the checklist item is deleted, as the "×" button did before

### Requirement: The actions menu is an in-app, keyboard-operable popover
The actions menu SHALL be drawn by the app in the app's theme and SHALL NOT use a browser dialog or native popup. It SHALL close on Escape, on a click outside it, and when focus leaves it. It SHALL be operable by keyboard alone, and it SHALL stay fully inside the viewport in the right-to-left layout, including for rows at the bottom of the screen and inside the monday custom object.

#### Scenario: Escape closes
- **WHEN** the menu is open and the accountant presses Escape
- **THEN** the menu closes, no action runs, and focus returns to the actions-menu button

#### Scenario: Click outside closes
- **WHEN** the menu is open and the accountant clicks anywhere outside it
- **THEN** the menu closes and no action runs

#### Scenario: Keyboard use
- **WHEN** the accountant focuses the actions-menu button and presses Enter, moves with the arrow keys and presses Enter on an item
- **THEN** the menu opens, focus moves between items, and the chosen action runs

#### Scenario: Row near the bottom edge
- **WHEN** the accountant opens the menu of a row that has no room below it
- **THEN** the menu opens upward and is fully visible

#### Scenario: Only one menu open
- **WHEN** one row's menu is open and the accountant opens another row's menu
- **THEN** the first menu closes

### Requirement: The original of a split file stays visible
The parent of a split file SHALL appear in the "קבצים ללא שיוך" group with the same view and download controls as any file, so the accountant can open the original file as the client sent it. It SHALL be counted in that group's title. It SHALL never appear as a sub-row under a checklist item.

#### Scenario: Parent in the unmatched group
- **WHEN** a client sent "scan.pdf" and it was split into two child files that both matched checklist items
- **THEN** the two children appear under their checklist items, and "scan.pdf" appears in the unmatched group with its "split into 2 documents" badge and view/download controls

#### Scenario: Progress not affected
- **WHEN** a client has five of six items approved and the only unmatched file is the parent of a split
- **THEN** the header badge still reads five of six

### Requirement: A child file shows where it came from
Each child file of a split SHALL show, wherever the file is listed (under a checklist item or in the unmatched group), a small note with its page range and the display name of its parent file, for example "pages 3-5 of scan.pdf". The rest of the entry (name, size, date, content-analysis line, view and download controls) SHALL be the same as for any file. View and download on a child SHALL open the child file, which holds only its own pages.

#### Scenario: Child under a checklist item
- **WHEN** a child file holding pages 3-5 of "scan.pdf" is linked to the bank balance item
- **THEN** its sub-row under that item shows the note "pages 3-5 of scan.pdf" next to its usual details

#### Scenario: Child that matched nothing
- **WHEN** a child file holding page 6 of "scan.pdf" matched no checklist item
- **THEN** it appears in the unmatched group with its content-analysis line and the note "page 6 of scan.pdf"

#### Scenario: Viewing a child
- **WHEN** the accountant clicks view on a child holding pages 3-5
- **THEN** a three-page PDF opens, not the whole original file

### Requirement: Not-required rows are split by their source
The capital-declaration documents card SHALL NOT show a "not required" row in any tab, whatever settled it: the intake questionnaire (the client answered the question or left it empty), the client's words in the conversation, or a mark by hand. The tabs "לא נדרשים — לפי השאלון", "לא נדרשים — לפי השיחה" and "לא נדרשים — סומנו ידנית" SHALL NOT exist. A row that is marked "not required" from its actions menu SHALL leave the card when the list refreshes. Because no "not required" row is shown, the card SHALL offer no control that returns such a row to required. A file linked to a "not required" row SHALL NOT be shown on the card, under any tab, and SHALL stay in the "download all" zip. The stored status and the stored source of every "not required" decision SHALL be unchanged. The progress count SHALL be unchanged: "not required" rows of every source stay outside the goal.

#### Scenario: Settled by a written answer on the questionnaire
- **WHEN** the intake questionnaire check settled "אישור יתרה — קרן השתלמות" as not required from the client's answer "אין לי קרן השתלמות"
- **THEN** the row is not shown on the documents card and no "לא נדרשים — לפי השאלון" tab exists

#### Scenario: Settled by an empty question on the questionnaire
- **WHEN** the intake questionnaire check settled a row as not required because the client left its question empty
- **THEN** the row is not shown on the documents card

#### Scenario: One source only
- **WHEN** every "not required" row of a client came from the questionnaire
- **THEN** the card shows no "not required" tab at all

#### Scenario: Settled in the conversation
- **WHEN** the planner settled a row as not required from the client's WhatsApp message "אין לי רכב"
- **THEN** the row is not shown on the documents card and no "לא נדרשים — לפי השיחה" tab exists

#### Scenario: Marked by hand
- **WHEN** the accountant chose "mark as not required" on the pending row "נסח טאבו — הדירה בהר חומה"
- **THEN** the row leaves the "נדרשים" tab, is shown in no other tab, and the card has no "לא נדרשים — סומנו ידנית" tab

#### Scenario: All three on one client
- **WHEN** a client has 10 rows settled by the questionnaire, 1 by the conversation and 1 by hand
- **THEN** the card shows no "not required" tab and none of the 12 rows

#### Scenario: Row marked by hand before this change
- **WHEN** the card of a client that holds two rows marked by hand before this change is opened
- **THEN** the two rows are not shown and the card has no "לא נדרשים — סומנו ידנית" tab

#### Scenario: File linked to a hand-marked row
- **WHEN** a row that holds the linked file "tabu.pdf" is marked "not required" by hand
- **THEN** the card shows neither the row nor "tabu.pdf", the file is not listed under "קבצים ללא שיוך", and the "download all" zip still holds "tabu.pdf"

#### Scenario: Progress count
- **WHEN** a client has 18 of 22 in-goal rows done and 11 hidden "not required" rows
- **THEN** the header badge still reads 18 / 22

#### Scenario: Progress count after a mark by hand
- **WHEN** a client has 9 of 12 in-goal rows done and the accountant marks one pending row "not required"
- **THEN** the header badge reads 9 / 11

### Requirement: A manual not-required mark carries no client quote
When the accountant marks a row "not required" by hand, the system SHALL drop any client quote stored on the row, so the row is counted as marked by hand in the admin documents and cost screens. The dropped quote SHALL remain in the audit trail of the earlier event that stored it.

#### Scenario: Row created by the planner, then marked by hand
- **WHEN** the planner created a pending row from the client's message "יש לי פנסיה במנורה" and the accountant then marks that row not required
- **THEN** the stored row holds no quote, is counted as marked by hand, and is not shown on the documents card

#### Scenario: Row seeded by the catalog, then marked by hand
- **WHEN** the accountant marks a catalog-seeded unresolved row not required
- **THEN** the stored row holds no quote, is counted as marked by hand, and is not shown on the documents card

### Requirement: Retired rows are split by what replaced them
The capital-declaration documents card SHALL NOT show retired rows — rows replaced by other documents or by the client's own declaration — in any tab. The tabs "הוחלפו במסמכים אחרים" and "הוחלפו בהצהרת הלקוח" SHALL NOT exist. The system SHALL keep recording on the row what replaced it, and the conversation trace SHALL keep naming it. The progress count SHALL be unchanged: retired rows of both kinds stay outside the goal.

#### Scenario: Contract replaced by a written cost declaration
- **WHEN** the planner retired "חוזה רכישה — בית בקיבוץ שדה נחום" in the same answer that added the item "הצהרת עלות — בית בקיבוץ שדה נחום"
- **THEN** the contract row is not shown on the documents card, and the declaration item is shown in its own status tab

#### Scenario: Licence replaced by the client's vehicle declaration
- **WHEN** the planner retired "העתק רישיון רכב — מאזדה 3" in the same answer that stated facts on the vehicle's existing "הצהרת הלקוח על הרכב" item
- **THEN** the licence row is not shown on the documents card, and the declaration row appears under "הוצהרו בצ'אט"

#### Scenario: Contract replaced by assessment and Tabu
- **WHEN** the planner retired a purchase contract in the same answer that added a purchase-tax assessment item and a Tabu extract item and no declaration item
- **THEN** the contract row is not shown on the documents card, and the assessment and Tabu rows appear under "נדרשים"

#### Scenario: Appendix retired by a proven private seller
- **WHEN** the planner retired a payments appendix citing an approved contract file (no declaration involved)
- **THEN** the appendix row is not shown on the documents card

#### Scenario: Both kinds on one client
- **WHEN** a client has one row replaced by other documents and one row replaced by a declaration
- **THEN** neither row is shown and the card has no "הוחלפו" tab

#### Scenario: Row retired before this change
- **WHEN** a row was retired before the system recorded what replaced it
- **THEN** it is not shown on the documents card

### Requirement: The system records what replaced a retired row
When the planner's answer retires a row, the system SHALL record on that row whether it was replaced by the client's declaration or by other documents. The planner SHALL NOT be asked to say which; the system SHALL derive it from the same answer: the row counts as replaced by the client's declaration when that answer gives the client a declaration-paper item of the retired row's document type — an instance added with a statable paper, or a cost or vehicle statement on an existing item with a statable paper — and as replaced by other documents otherwise. The retire step in the conversation trace and the audit event of the retirement SHALL name what replaced the row.

#### Scenario: Declaration added in the same answer
- **WHEN** an answer retires a vehicle licence item and adds a `vehicle_declaration` instance for the same vehicle
- **THEN** the licence row is recorded as replaced by the client's declaration, and the retire step's detail says so

#### Scenario: Declaration stated on an existing item
- **WHEN** an answer retires a vehicle receipt item and states a cost on the vehicle's existing `vehicle_declaration` item
- **THEN** the receipt row is recorded as replaced by the client's declaration

#### Scenario: Only documents in the same answer
- **WHEN** an answer retires a property contract item and adds assessment and Tabu items
- **THEN** the contract row is recorded as replaced by other documents

#### Scenario: Declaration of another type in the same answer
- **WHEN** an answer retires a property contract item and, for an unrelated vehicle, states facts on a vehicle declaration
- **THEN** the contract row is recorded as replaced by other documents, because the declaration is not of the contract's type

#### Scenario: Accountant reopens the row
- **WHEN** the accountant returns a retired row to required and the planner later retires it again
- **THEN** the recorded replacement is the one derived from the later answer

### Requirement: The documents card is titled "מסמכים"
The title of the documents card SHALL be "מסמכים". The card SHALL NOT show the title "מסמכים נדרשים".

#### Scenario: Card title
- **WHEN** an accountant opens a client's documents tab
- **THEN** the card header shows the title "מסמכים"

### Requirement: Download all files as one zip
The header of the documents card SHALL show a "הורד הכל" button when the client has at least one file to download. Activating the button SHALL download one zip file that holds the client's received files. The button SHALL be available to every user who can see the documents tab, including a read-only viewer, because the single-file download is available to the same users. The button SHALL NOT open a browser dialog of the app's own making; the browser's normal file download is the only feedback needed. The zip file SHALL be named "<client name> - מסמכים.zip".

#### Scenario: Client with files
- **WHEN** a client has four received files and the accountant clicks "הורד הכל"
- **THEN** the browser downloads one zip file named after the client, and the zip holds the four files

#### Scenario: Client with no files
- **WHEN** a client has no received file
- **THEN** the card header shows no "הורד הכל" button

#### Scenario: Read-only viewer
- **WHEN** a user who sees the documents tab in read-only mode opens a client with files
- **THEN** the "הורד הכל" button is shown and works

#### Scenario: Client of another agent instance
- **WHEN** a user requests the zip of a client they are not allowed to read
- **THEN** the request is refused the same way a single-file download is refused, and no zip is sent

### Requirement: Content of the zip
The zip SHALL hold every file the documents tab lists for the client, each file once, in its original bytes. The original of a split file SHALL be left out, because each of its documents is already in the zip as a child file. A file linked to a checklist item SHALL sit at the top level of the zip. A file linked to no checklist item SHALL sit in a folder named "קבצים שלא שויכו". Each file SHALL have the same name its own download button gives it. When two files in the same folder have the same name, the later one SHALL get a numbered suffix before its extension so no file overwrites another. Hebrew file and folder names SHALL be readable after the zip is opened on Windows and on macOS.

#### Scenario: Linked and unmatched files
- **WHEN** a client has two files linked to checklist items and one file that matched no item
- **THEN** the zip holds the two linked files at the top level and the third file inside the folder "קבצים שלא שויכו"

#### Scenario: Split file
- **WHEN** a client sent "scan.pdf" and it was split into two child files
- **THEN** the zip holds the two child files, each under the name its download button gives it, and does not hold "scan.pdf"

#### Scenario: Two files with the same name
- **WHEN** two linked files both download under the name "bank.pdf"
- **THEN** the zip holds "bank.pdf" and "bank (2).pdf"

#### Scenario: Spreadsheet file
- **WHEN** one of the client's files is an xlsx workbook
- **THEN** the zip holds the original workbook, not its text rendering

#### Scenario: Only the original of a split is unmatched
- **WHEN** every file of the client is linked to an item except the original of a split file
- **THEN** the zip has no "קבצים שלא שויכו" folder

### Requirement: A file that cannot be read does not fail the zip
When the stored bytes of a file cannot be read while the zip is built, the system SHALL leave that file out, SHALL still deliver the other files, and SHALL add a text file named "קבצים חסרים.txt" at the top level of the zip that lists the name of every file left out.

#### Scenario: One file is missing from storage
- **WHEN** a client has three files and the stored bytes of one of them cannot be read
- **THEN** the zip holds the other two files and "קבצים חסרים.txt" naming the third

#### Scenario: All files readable
- **WHEN** every file of the client is read successfully
- **THEN** the zip holds no "קבצים חסרים.txt"

### Requirement: The collected tab is the first tab
The capital-declaration documents card SHALL show the "נאספו" tab (approved rows) as the first status tab — the rightmost one in the right-to-left layout — whenever it has at least one row. The other tabs SHALL follow in this order: "בבירור מול הלקוח", "נדרשים", "סופקו ישירות למשרד", "התקבלו — באימות", "הוצהרו בצ'אט", "קבצים ללא שיוך". No tab for "not required" rows SHALL be in the row of tabs. When the accountant has not chosen a tab, the first shown tab SHALL be the one in view.

#### Scenario: Collected and required rows
- **WHEN** a client has 17 approved rows and 3 pending rows
- **THEN** the first tab is "נאספו" with count 17, the next is "נדרשים" with count 3, and the card opens on "נאספו"

#### Scenario: No collected row yet
- **WHEN** a client has 3 pending rows and no approved row
- **THEN** no "נאספו" tab is shown and the card opens on "נדרשים"

#### Scenario: Accountant chose another tab
- **WHEN** the accountant clicks "נדרשים" and the list then refreshes
- **THEN** "נדרשים" stays in view and "נאספו" stays first in the row of tabs

### Requirement: The claimed tab is named "סופקו ישירות למשרד"
The status tab that lists claimed rows (documents the client says the office already has) SHALL be titled "סופקו ישירות למשרד". The card SHALL NOT show the title "סופקו כבר — ממתינים לאישורך". The row badge and the row actions (confirm receipt, remove) SHALL be unchanged.

#### Scenario: One claimed row
- **WHEN** a client has one claimed row
- **THEN** the card shows the tab "סופקו ישירות למשרד" with count 1, and the row's menu still offers "confirm receipt" and "remove"

### Requirement: Each file has a "show in conversation" control
Every file entry on the documents card (a sub-row under a checklist item, and an entry of the "קבצים ללא שיוך" group) SHALL show a third icon control beside the view and download controls. Its tooltip and accessible name SHALL be "הצגה בשיחה". The control SHALL be shown only for a file that belongs to a message of the conversation; a file with no message SHALL show the view and download controls alone. The control SHALL be available to every user who can see the documents tab, including a read-only viewer and an admin viewing a deleted client, because it changes no data. The control SHALL be reachable and operable with the keyboard and SHALL NOT open a browser dialog.

#### Scenario: File the client sent
- **WHEN** an accountant opens the documents tab of a client who sent "whatsapp-media-20261201-175922.pdf"
- **THEN** the file's entry shows three icon controls: view, download and "הצגה בשיחה"

#### Scenario: Read-only viewer
- **WHEN** a staff viewer opens the documents tab in read-only mode
- **THEN** every file entry shows the "הצגה בשיחה" control and it works

#### Scenario: File with no message
- **WHEN** a file is stored with no message of the conversation
- **THEN** its entry shows the view and download controls and no "הצגה בשיחה" control

#### Scenario: Unmatched file
- **WHEN** a file matched no checklist item and sits in the "קבצים ללא שיוך" group
- **THEN** its entry shows the "הצגה בשיחה" control, the same as a linked file

### Requirement: The control opens the conversation at the place the file was created
Activating "הצגה בשיחה" SHALL open the conversation tab, SHALL scroll the timeline so the file's place of origin is in the middle of the view, and SHALL highlight that place for about two seconds. The timeline SHALL keep that place in view while the panel settles (trace rows loading, previews decoding) and SHALL NOT jump to the latest message during that time. The place of origin SHALL be:

- for a file the client sent: the file's chip on the client's message that carried it;
- for a file the platform downloaded from a website: the file's chip on the agent's message that delivered the download;
- for a document cut out of a larger file: the document's own chip under the `validate_file_split` step row when that row is shown to the viewer; otherwise the chip of the original file on the client's message that carried it;
- for a file whose chip the timeline does not show (a small image that is not listed on its message): the message bubble itself.

When the conversation does not hold the file's message, the conversation tab SHALL still open, at its usual position, and nothing SHALL be highlighted.

#### Scenario: File the client sent
- **WHEN** the accountant activates "הצגה בשיחה" on a bank balance PDF the client sent three weeks ago
- **THEN** the conversation tab opens scrolled to the client's message of that day, and the chip of that PDF is highlighted for about two seconds

#### Scenario: Message with several files
- **WHEN** the client sent four files in one message and the accountant activates the control on the third file
- **THEN** the chip of the third file is the one highlighted, not the whole message

#### Scenario: File downloaded from a website
- **WHEN** the accountant activates the control on "אישור מס פנסיה לשנת 2025 — הפניקס", which the platform downloaded from the Phoenix site
- **THEN** the conversation tab opens scrolled to the agent's message that delivered the downloaded documents, and the chip of that file is highlighted

#### Scenario: Split child, viewer without the code steps
- **WHEN** an accountant activates the control on a document that holds pages 3-5 of "scan.pdf"
- **THEN** the conversation tab opens scrolled to the client's message that carried "scan.pdf", and the chip of "scan.pdf" is highlighted

#### Scenario: Split child, admin with the code-steps toggle on
- **WHEN** an admin with the code-steps toggle on activates the control on a document that holds pages 3-5 of "scan.pdf"
- **THEN** the conversation tab opens scrolled to the `validate_file_split` row of "scan.pdf", and the chip of the pages 3-5 document under that row is highlighted

#### Scenario: Original of a split file
- **WHEN** the accountant activates the control on "scan.pdf" itself in the "קבצים ללא שיוך" group
- **THEN** the conversation tab opens scrolled to the client's message that carried it, and the chip of "scan.pdf" is highlighted

#### Scenario: File with no chip in the timeline
- **WHEN** the accountant activates the control on a small image that the timeline does not list on its message
- **THEN** the conversation tab opens scrolled to that message, and the message bubble is highlighted

#### Scenario: New message arrives right after the jump
- **WHEN** the accountant activates the control and a new message arrives one second later
- **THEN** the view stays on the highlighted file and does not move to the new message

#### Scenario: Back to the documents tab
- **WHEN** the accountant returns to the documents tab after a jump
- **THEN** the documents card shows the same status tab as before the jump

### Requirement: The documents tab offers no way to add an item by hand
The documents card SHALL NOT show a form, a field or a button that adds an item to the client's list. The card SHALL end with the list of items and files. This holds for the accountant, for an admin viewing as the accountant, for a staff viewer and for the workspace inside monday. The server SHALL NOT accept a request that adds one item to the list of an existing client: such a request SHALL be answered as an unknown route and SHALL leave the list unchanged. The other ways an item is created are not affected: the catalog items a new client starts with, the documents named when a client is added, the items the questionnaire, the planner and a client import create, and the split of an item per company or per employer. The actions of an existing row (requirement "Actions offered per status") are not affected. An item that has no catalog type, created before this change or in one of those other ways, SHALL keep being shown and handled as before.

#### Scenario: Accountant opens the documents tab
- **WHEN** an accountant opens the documents tab of a client
- **THEN** the card shows the list of items and files, and below the list there is no name field, no description field and no "הוספת מסמך" button

#### Scenario: Client with an empty list
- **WHEN** the documents tab of a client with no items is opened
- **THEN** the card shows its "no documents" text and no control to add an item

#### Scenario: Request to add an item
- **WHEN** a request to add an item named "טופס 106" to an existing client's list reaches the server under the accountant's session
- **THEN** the server answers that the route does not exist, and the client's list holds the same items as before

#### Scenario: Row actions still work
- **WHEN** the accountant opens the actions menu of a pending row and chooses "mark as not required"
- **THEN** the row becomes "not required" and leaves the card

#### Scenario: Item without a catalog type
- **WHEN** the documents tab of a client that already holds an item with no catalog type is opened
- **THEN** the item is listed with its name, its status and its actions menu, as before this change

#### Scenario: Documents named when a client is added
- **WHEN** an accountant opens the "add client" modal
- **THEN** the modal still offers its own list of documents to collect, with its name field and its "הוספת מסמך" button
