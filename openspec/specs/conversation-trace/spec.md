# conversation-trace Specification

## Purpose

The admin-only conversation trace: the code-step rows and LLM call rows woven into a client's timeline (workspace conversation tab under impersonation, and the admin conversation viewer) and what an admin can open from them.

## Requirements

### Requirement: Code gate rows open a checks modal
In both trace surfaces, every code-step row SHALL be clickable (mouse and keyboard) and SHALL open an in-app modal. Browser-native dialogs (alert, confirm, prompt) MUST NOT be used. The modal SHALL show: the step's human label and its technical action key, the time of the step, the overall result badge when the row has one (same wording and colors as the row), and the general reason when the step carries one (the row's existing `reason`).

Beneath that, the modal SHALL show a "what this step did" section: the step's recorded detail rendered as labelled plain-language rows, never only as raw JSON. Document rows SHALL be shown by document name (the recorded name, or the id when the row was written before names were recorded), instance additions by the anchor document and the instance names, retirements and resolutions by document name plus the evidence quote, collections by the names marked collected and claimed and the file-to-document pairs, message steps by channel, message kind and scheduled time, and review steps by channel and scheduled time. Fields the renderer does not know SHALL still be listed generically (key and value) so nothing recorded is hidden. The client's own name, which every row repeats, is omitted. Text values SHALL render in their own writing direction.

When the step's detail carries a `checks` list, the modal SHALL additionally show the ordered list of checks. Each check SHALL show its human label (falling back to the technical key when no label exists), a check mark when it passed, an X when it failed, and a neutral glyph (a dash) when it was skipped (`passed: null`). A skipped check SHALL show the word "לא נבדק" in place of the pass/fail wording and, beneath it, the skip reason recorded in its note, in a muted style that is clearly not a failure. Beneath every check that carries an observed value, pass or fail, the modal SHALL show that value, and the expected value next to it when the check has one; a failed check SHALL also show its note. The section heading SHALL state how many checks ran and how many were skipped when at least one was skipped (for example "5 נבדקו · 5 לא נבדקו"). A row recorded before skipped entries were kept SHALL render as before, with only the checks it carries. A row recorded before the generic amounts check was removed SHALL still show its `amounts` entry with its human label.

The raw detail JSON SHALL remain available in a collapsed section. The modal SHALL close from the backdrop and the Escape key; it SHALL NOT have a close button. The copy buttons (see the copy requirements) SHALL sit at the top of the modal, beside the title, never at the bottom. On open, keyboard focus SHALL move into the modal so Escape and Tab work at once. The modal is read-only.

#### Scenario: Failed extraction verification
- **WHEN** an impersonating admin clicks the `verify_extraction` row that shows `result: false`
- **THEN** a modal opens listing every check of the document type in order (for example `legible` ✓, `expected_type` ✓, `as_of_date` ✗), each ran check with the value it inspected (the as-of date read, the typed values by their Hebrew labels, the subject name), the expected value where there is one, and, under the failed check, the note naming the exact problem (for example "השדה "יתרת פיקדונות וחסכונות" שלילי (-5)")

#### Scenario: Skipped checks in an extraction verification
- **WHEN** the admin clicks a `verify_extraction` row for a bank balance document whose owner prints no id number
- **THEN** the modal lists ten checks; `id_checksum`, `id_matches_client`, `client_id_on_file`, `spouse_adopted` and `co_owners` show a dash glyph, the word "לא נבדק" and a muted reason such as "במסמך לא מודפס מספר תעודת זהות של בעלים"; the section heading says five checks ran and five were skipped; the result badge reflects only the five that ran

#### Scenario: Passed gate
- **WHEN** the admin clicks a gate row that shows `result: true`
- **THEN** the modal lists every ran check with a check mark, its observed (and expected) value, and no failure notes; skipped checks, if any, show the dash glyph and their skip reason

#### Scenario: Old row without skipped entries
- **WHEN** the admin clicks a `verify_extraction` row recorded before skipped checks were kept
- **THEN** the modal lists only the checks the row carries, with check marks and X marks as before, and no skipped count in the heading

#### Scenario: Old row with an amounts entry
- **WHEN** the admin clicks a `verify_extraction` row recorded before the generic amounts check was removed
- **THEN** the modal lists its `amounts` entry with its label, observed amounts and note as recorded, between `as_of_date` and `type_fields`

#### Scenario: Apply additions
- **WHEN** the admin clicks an `apply_additions` row
- **THEN** the modal shows, for each addition, the anchor document's name and the names of the instances added under it, and no checks section

#### Scenario: Apply retirements
- **WHEN** the admin clicks an `apply_retirements` row
- **THEN** the modal shows, for each retired document, its name and the evidence quote the planner cited, and no checks section

#### Scenario: Old apply row without names
- **WHEN** the admin clicks an `apply_retirements` row recorded before document names were kept in the step detail
- **THEN** the modal opens and lists each retired document by its id

#### Scenario: Review pending
- **WHEN** the admin clicks a `review.message_pending` row
- **THEN** the modal shows the channel and the time the draft was scheduled to go out

#### Scenario: Keyboard
- **WHEN** the admin focuses any step row with the keyboard and presses Enter or Space
- **THEN** the modal opens; pressing Escape closes it

#### Scenario: No close button
- **WHEN** the admin opens any step
- **THEN** the modal shows no close button, the copy buttons are at the top beside the title, and a click on the backdrop closes the modal

### Requirement: Visibility unchanged
The checks modal SHALL be available only where the trace itself is available today: to an admin viewing the trace (impersonation in the workspace, or the admin viewer). An accountant's session SHALL never receive check lists or see the modal.

#### Scenario: Accountant
- **WHEN** an accountant opens their own client's conversation tab
- **THEN** no trace rows, and therefore no gate modal, are shown

### Requirement: Apply steps record what they changed by name
The planner's tool-call steps SHALL record, in their audit detail, a human-readable name for every document and file they touched, alongside the id: `set_required` (document name, verdict, quote or the self-evident file that settled it, and the instance names for a required resolution), `add_instance` (anchor document name, the created rows' names, the files assigned to them), `retire_document` (document name and evidence quote), `state_cost` (document name, amount, currency and evidence quote — the `chat-stated-cost` capability), `state_vehicle` (document name and the stated facts), `tie_file` (file name and document name, the split it caused with the renamed item's old and new name and every created item with its name, file and employer, or the refusal reason), `mark_collected` (document name and whether it became collected or claimed or stayed pending), and the `document.collected` row (document names). Rows written before this change are not rewritten.

#### Scenario: Retirement recorded with its name
- **WHEN** the planner retires the document "אישור יתרות — בנק הפועלים" with an evidence quote
- **THEN** the `retire_document` step lists that document with its id, its name and the quote

#### Scenario: Stated cost recorded with its name
- **WHEN** the planner states 85000 ILS on the document "הצהרת עלות — מאזדה 3" with the quote "אין לי את הקבלה, שילמתי 85,000 ש"ח"
- **THEN** the `state_cost` step lists that document with its id, its name, 85000, ILS and the quote, and the step modal shows these lines

#### Scenario: Collection recorded with names
- **WHEN** the planner marks two documents collected and ties one received file to one of them
- **THEN** each `mark_collected` step names its document and its outcome, and the `tie_file` step shows the file name with the document name

#### Scenario: Company split recorded
- **WHEN** the planner ties Harel and Clal files to the item "ביטוח מנהלים ניב" and code splits it by company
- **THEN** the Harel `tie_file` step lists the rename "ביטוח מנהלים ניב" → "ביטוח מנהלים ניב — הראל", the Clal `tie_file` step lists the created item "ביטוח מנהלים ניב — כלל" with the Clal file's name, and each step names the item its file ended under; the step modal shows these lines

### Requirement: Every step run has its own link
Every code-step run shown in the trace (gate rows and all other step rows) SHALL have a stable link of the form `<site origin>/#/steps/<step id>`, where the step id is the id of the step's audit row. The link SHALL NOT depend on the client, the agent, or the accountant, and SHALL keep working for as long as the audit row exists.

Opening a step link as an admin, whether impersonating or not, SHALL show that step in the step detail modal with the same content as opening it from the trace (label, action key, time, result badge, reason, "what this step did", checks list, raw JSON). Closing the modal SHALL leave the admin on a normal page of the app (the admin overview when not impersonating, the workspace when impersonating), not on a blank page. A link whose id is malformed or matches no step SHALL show an in-app "step not found" message, never a browser-native dialog and never a broken page.

The link adds no new audience: a signed-in user who is not an admin SHALL NOT receive the step's data, and the server SHALL answer a non-admin request for a single step with the same refusal as the other admin endpoints.

#### Scenario: Open a failed gate run from its link
- **WHEN** an admin pastes `https://<site>/#/steps/<id>` of a failed `validate_file_match` run into the browser
- **THEN** the step detail modal opens on that run, showing the failed `issuer_matches_item` check with its observed value, expected value and note

#### Scenario: Open a link while impersonating
- **WHEN** an admin who is impersonating an accountant opens a step link
- **THEN** the modal shows that step, and after closing it the admin is in that accountant's workspace

#### Scenario: Unknown step
- **WHEN** an admin opens a step link whose id matches no audit row
- **THEN** an in-app message says the step was not found, with a way back to the app

#### Scenario: Accountant opens a step link
- **WHEN** a signed-in accountant opens a step link
- **THEN** no step data is shown or sent, and the accountant lands in their own workspace

### Requirement: The step detail modal copies the step's link
The step detail modal SHALL show a "copy link" button at its top, beside the title, on every step, in both trace surfaces and when opened from a step link. Pressing it SHALL copy the step's full link (origin included) to the clipboard and SHALL confirm the copy inside the button (for example a check mark for a moment), without a browser-native dialog. The button SHALL be reachable by keyboard and SHALL carry an accessible name.

#### Scenario: Copy from the workspace trace
- **WHEN** an impersonating admin opens a gate row in the workspace conversation tab and presses "copy link"
- **THEN** the clipboard holds `<site origin>/#/steps/<that step's id>` and the button shows the copied state

#### Scenario: Copy from the admin viewer
- **WHEN** an admin opens an `apply_additions` row in the admin conversation viewer and presses "copy link"
- **THEN** the clipboard holds the link of that step, and opening it shows the same step

### Requirement: The step detail modal copies the step's full details as text
Next to "copy link", the step detail modal SHALL show a "copy details" button on every step, in both trace surfaces and when opened from a step link. Pressing it SHALL copy plain text made of the step's full link on the first line, followed by the step's complete recorded data as formatted JSON: id, time, action key, actor type, severity, target type and id, the suspected-injection flag, and the whole detail object (checks with their observed values, expected values and notes included). Nothing the raw JSON section shows SHALL be missing from the copied text. The text SHALL be complete on its own, so a reader with no access to the site or its database (for example Claude, given a step from production) can understand the run from the paste alone.

The button SHALL confirm the copy inside the button, SHALL NOT use a browser-native dialog, SHALL be reachable by keyboard, and SHALL carry an accessible name distinct from "copy link". It adds no new audience: it exists only inside the admin-only modal.

#### Scenario: Copy a failed gate from production
- **WHEN** an admin on the production site opens a failed `validate_file_match` run and presses "copy details"
- **THEN** the clipboard holds the production link of that step on the first line, then JSON that includes the `issuer_matches_item` check with `passed: false`, its observed value, its expected value and its note

#### Scenario: Copied text matches the raw JSON
- **WHEN** an admin presses "copy details" on any step
- **THEN** the detail object in the copied text equals the one shown in the modal's raw JSON section

#### Scenario: Step without checks
- **WHEN** an admin presses "copy details" on an `apply_retirements` row
- **THEN** the clipboard holds the link and the JSON with the retired documents' names and evidence quotes, and no checks list

### Requirement: A file step shows its document beside the details
A code step is about a received file when its recorded target is a received file, or when its recorded target is a document list item and its recorded details name exactly one received file (today: the verification steps `verify_extraction`, `document.verified`, `document.verification_failed` after a failed check, and `client.spouse_inferred`).

When a code step is about a received file and that file still exists, the step detail modal SHALL show the actual document next to the step details, inside the same modal: the details in one pane and the document in the other, both visible at the same time without closing or leaving the modal. Everything the modal shows today (title, copy buttons, action key, time, result badge, reason, "what this step did", checks, raw JSON) SHALL remain, in the details pane. The details pane and the document pane SHALL scroll independently, so a long checks list never pushes the document out of view.

A PDF SHALL be shown with the browser's own PDF viewer (scrolling, zoom and page navigation as the browser provides them). A PNG, JPEG, GIF or WebP image SHALL be shown as a picture fitted to the pane. A spreadsheet file (Excel workbook or CSV) SHALL be shown as the plain-text rendering the model read (see `spreadsheet-files`), in a monospaced, scrollable block that keeps the tab-separated columns and the sheet-name lines; it SHALL be shown as text only, never rendered as HTML. Any other file type SHALL show a plain "preview unavailable" note in the pane and SHALL never be rendered inline.

Above the document the pane SHALL show the file's display name (for a named part of a split PDF: its name plus the stored file name, as the file viewer shows it), a "download" button that saves the file, and an "open full size" button that opens the document alone in a new browser tab. Both buttons SHALL be reachable by keyboard and SHALL carry accessible names. For a spreadsheet, "download" SHALL save the original file (not the rendering) and "open full size" SHALL open the text rendering in a new tab. When the file type cannot be previewed, "download" SHALL still work and "open full size" SHALL NOT be offered.

The document SHALL be requested only when the modal opens on that step. Loading the trace, the conversation or the step list SHALL NOT request any document. While the document's information loads, the details pane SHALL already be shown and the document pane SHALL show a loading note.

On a narrow screen (a phone, or a window too narrow for two readable panes) the document pane SHALL move below the details in the same modal.

The behavior SHALL be the same in the workspace trace under impersonation, in the admin conversation viewer, and when the modal is opened from a step link, including by an admin who is not impersonating anyone. The modal stays read-only, still closes from the backdrop and the Escape key, still has no close button, and still takes keyboard focus on open. Browser-native dialogs MUST NOT be used.

A step that is not about a received file SHALL keep the single-column modal with no document pane. A file step whose file no longer exists SHALL keep the single-column modal and SHALL show a short "document no longer available" note; the rest of the modal SHALL work as before.

#### Scenario: Failed classification check beside its PDF
- **WHEN** an admin opens the `validate_classification` step of the file `whatsapp-media-1-p1-9.pdf`, whose `issuer_matches_item` check failed with "observed: Harel"
- **THEN** the modal shows the checks on one side and the PDF itself on the other, so the admin reads the company name on the page while the failed check is still in view

#### Scenario: Failed extraction check beside its PDF
- **WHEN** an admin opens the `verify_extraction` step of a pension balance list item, whose result is "false" and whose details name the file the extraction read
- **THEN** the modal shows the checks on one side and that file's PDF on the other

#### Scenario: Verified document step
- **WHEN** an admin opens the `document.verified` step of a list item
- **THEN** the modal shows the file the verification approved beside the details

#### Scenario: Image file
- **WHEN** the admin opens a file step whose file is a JPEG photo of a document
- **THEN** the document pane shows the photo fitted to the pane

#### Scenario: Spreadsheet file
- **WHEN** the admin opens the `validate_classification` step of an Excel workbook of loan balances
- **THEN** the document pane shows the sheet as text, one line per row with the cells separated, the "download" button saves the original `.xlsx`, and "open full size" opens that text in a new tab

#### Scenario: File type that cannot be previewed
- **WHEN** the admin opens a file step whose file is a Word document
- **THEN** the document pane shows "preview unavailable", the "download" button saves the file, and there is no "open full size" button

#### Scenario: Step about a split PDF
- **WHEN** the admin opens the `validate_file_split` step of a multi-document PDF
- **THEN** the document pane shows the original PDF that was split

#### Scenario: Step that is not about a file
- **WHEN** the admin opens an `apply_retirements` step
- **THEN** the modal is the single-column modal, with no document pane and no document request

#### Scenario: List-item step that names no file
- **WHEN** the admin opens a `planner.rerun_after_verification` step, whose target is a list item and whose details list documents but name no single file
- **THEN** the modal is the single-column modal, with no document pane and no document request

#### Scenario: File no longer exists
- **WHEN** the admin opens a file step whose file was deleted with its client
- **THEN** the single-column modal opens with all the recorded details and a "document no longer available" note

#### Scenario: Opened from a step link without impersonation
- **WHEN** an admin who is not impersonating anyone pastes the step link of a file step into the browser
- **THEN** the modal opens with the details and the document side by side

#### Scenario: Nothing loads before the modal opens
- **WHEN** an admin opens a client's conversation with forty file steps in its trace
- **THEN** no document is requested until the admin opens one of those steps, and then only that step's document

#### Scenario: Narrow screen
- **WHEN** the admin opens a file step on a phone
- **THEN** the details come first and the document is below them, in the same modal

#### Scenario: Open full size
- **WHEN** the admin presses "open full size" on a PDF
- **THEN** the PDF opens alone in a new browser tab and the modal stays open behind it

### Requirement: A step's document is served to admins only
The server SHALL provide a step's document (its name and type, an inline view, and a download) addressed by the step id alone, so it works wherever the step itself can be opened. These responses SHALL be given only to an admin, with the same refusal for a non-admin as the single-step request. An accountant's session SHALL never receive a document this way.

The server SHALL return the document only when the step is about a received file and that file exists: the step's recorded target is a received file, or the step's recorded target is a document list item and its recorded details name exactly one received file that belongs to the same client as the step. Otherwise it SHALL answer "not found" and SHALL NOT reveal whether the file ever existed beyond that. The inline view SHALL render inline only for PDF, PNG, JPEG, GIF and WebP, and, for a spreadsheet file, SHALL send the file's plain-text rendering as `text/plain` with an inline disposition instead of the file bytes; every other type SHALL be sent as a download, never inline, and responses SHALL forbid content-type sniffing. The download of a spreadsheet SHALL be the original file. The file SHALL be streamed through the server under the admin's session; no public or signed storage link SHALL be issued.

#### Scenario: Admin requests a step's document
- **WHEN** an admin's browser requests the inline view of a `validate_classification` step's file
- **THEN** the server streams the PDF with an inline disposition

#### Scenario: Admin requests a verification step's document
- **WHEN** an admin's browser requests the inline view of a `verify_extraction` step's file
- **THEN** the server streams the file named in the step's details with an inline disposition

#### Scenario: Inline view of a spreadsheet
- **WHEN** an admin's browser requests the inline view of a step whose file is an Excel workbook
- **THEN** the server answers with the workbook's text rendering as `text/plain`, inline, and the download of the same step still returns the `.xlsx` bytes

#### Scenario: Named file belongs to another client
- **WHEN** an admin requests the document of a list-item step whose details name a file of a different client
- **THEN** the server answers "not found" and sends no file data

#### Scenario: Non-admin requests a step's document
- **WHEN** a signed-in accountant requests the document of any step id
- **THEN** the server refuses exactly as it refuses the single-step request, and sends no file data

#### Scenario: Step without a file
- **WHEN** an admin requests the document of an `apply_additions` step
- **THEN** the server answers "not found"

#### Scenario: Unsafe type asked inline
- **WHEN** the inline view is requested for a step whose file is an HTML or SVG file
- **THEN** the server sends it as a download, never inline

### Requirement: Per-file LLM call rows name their file
Every LLM call that reads one received file (today: the file-splitting, file-classification and document-extraction stages, and the injection-detection stage when it screens a file) SHALL record which file it read, as the file's id, alongside the call. An LLM call that reads no single file (for example the message-drafting or questionnaire stages, and the injection-detection stage when it screens the text of a message or of a form) SHALL record no file.

In the trace (the workspace conversation tab under impersonation, with the LLM-calls toggle on), the stage chip of a call that recorded a file SHALL show, after the stage name, the label of that file as the timeline labels the same file's attachment chip: the file's display name when it has one, otherwise its original name, and for a child cut out of a multi-document PDF the original's label followed by the page range (for example "Extract Document · scan.pdf · pages 3-5"). When the recorded file no longer exists in the client's files, the chip SHALL show the file's stored name if the server still has it, otherwise the plain stage name. Clicking the chip SHALL still open the same call detail modal as today.

The call detail modal of such a call SHALL show the same file label beside the stage name, and the admin conversation viewer's call line SHALL show it after the stage key. A call that recorded no file, and every call recorded before this requirement existed, SHALL keep the plain chip, modal header and viewer line, with no empty separator or placeholder.

The file name adds no new audience: it is served only through the admin-only conversation and call endpoints, and an accountant's session SHALL NOT receive it.

#### Scenario: Three files in one turn
- **WHEN** a client sends "leumi.pdf", "harel.pdf" and "clal.pdf" in one WhatsApp turn and the admin views the trace with the LLM-calls toggle on
- **THEN** the trace shows three `File Classification` chips reading "File Classification · leumi.pdf", "File Classification · harel.pdf" and "File Classification · clal.pdf", and each file's `Extract Document` chip names the same file

#### Scenario: Split child
- **WHEN** a five-page "scan.pdf" was cut into two children and the second child (pages 4-5) is classified
- **THEN** that call's chip reads "File Classification · scan.pdf · pages 4-5", the same text as the child's chip under the split step row

#### Scenario: Labelled child
- **WHEN** a split child later receives the display name "אישור יתרות - בנק לאומי" and the admin reopens the trace
- **THEN** the child's `Extract Document` chip reads the display name, then the original's name and page range, like the child's attachment chip

#### Scenario: File screen call
- **WHEN** a client sends "harel.pdf" and the injection-detection stage screens that file
- **THEN** that call's chip reads "Injection Detection · harel.pdf", and the call detail modal shows the file beside the details

#### Scenario: Message screen call
- **WHEN** the injection-detection stage screens the text of a client's WhatsApp message
- **THEN** that call's chip shows only the stage name

#### Scenario: Call without a file
- **WHEN** the admin views a `Planner` chip
- **THEN** the chip shows only the stage name, with no separator after it

#### Scenario: Old call
- **WHEN** the admin views a `File Classification` call recorded before this change
- **THEN** the chip shows only the stage name, and the call detail modal opens as before

#### Scenario: Modal and viewer agree with the chip
- **WHEN** the admin opens the chip "Extract Document · harel.pdf", or reads the same call in the admin conversation viewer
- **THEN** the modal header shows "harel.pdf" beside the stage name, and the viewer's call line shows "harel.pdf" after the stage key

#### Scenario: Accountant
- **WHEN** an accountant opens their own client's conversation tab
- **THEN** no call rows are shown and no file names of calls are sent to the session

### Requirement: An LLM call's modal shows the file it read
When an LLM call recorded the received file it read and that file still exists, the call detail modal (opened from a trace chip, from the admin call browser, or from a call link) SHALL show the actual document next to the call details, inside the same modal, in the same arrangement as the file step modal: the details in one pane and the document in the other, both visible at the same time without closing or leaving the modal. Everything the modal shows today (stage label and key, file label, outcome badge, the when/model/client/attempts/duration fields, token tiles, error, system instruction, history, query, response, schema) SHALL remain, in the details pane. The details pane and the document pane SHALL scroll independently, so a long prompt never pushes the document out of view.

The document pane SHALL show the file as the file step modal shows it: a PDF as a page view the admin can scroll through, an image fitted to the pane, and for any other type a "preview unavailable" note. Above the document the pane SHALL show the file's display name (for a named part of a split PDF: its name plus the stored file name, as the file viewer shows it), a "download" button that saves the file, and an "open full size" button that opens the document alone in a new browser tab. Both buttons SHALL be reachable by keyboard and SHALL carry accessible names. When the file type cannot be previewed, "download" SHALL still work and "open full size" SHALL NOT be offered.

The document SHALL be requested only when the modal opens on that call. Loading the trace, the conversation, the call list or the call's own details SHALL NOT be delayed by the document: while the document's information loads, the details pane SHALL already be shown and the document pane SHALL show a loading note.

On a narrow screen (a phone, or a window too narrow for two readable panes) the document pane SHALL move below the details in the same modal.

A call that recorded no file (for example message drafting, the questionnaire or the planner, and every call recorded before file ids were kept) SHALL keep the single-column modal with no document pane and no document request. A call whose recorded file no longer exists SHALL keep the single-column modal and SHALL show a short "document no longer available" note; the rest of the modal SHALL work as before.

#### Scenario: Extraction call on a PDF
- **WHEN** the admin opens the chip "Extract Document · harel.pdf" in the trace
- **THEN** the modal opens with the call details in one pane and harel.pdf in the other, with "download" and "open full size" above it

#### Scenario: Classification call on a photo
- **WHEN** the admin opens a `File Classification` call whose file is a JPEG photo of a document
- **THEN** the document pane shows the photo fitted to the pane

#### Scenario: Split child
- **WHEN** the admin opens the chip "File Classification · scan.pdf · pages 4-5"
- **THEN** the document pane shows the child file cut out of scan.pdf (pages 4-5 only), named as the child's attachment chip names it

#### Scenario: File that cannot be previewed
- **WHEN** the admin opens a call whose file is a Word document
- **THEN** the document pane shows "preview unavailable", the "download" button saves the file, and there is no "open full size" button

#### Scenario: Call without a file
- **WHEN** the admin opens a `Planner` call, or a `File Classification` call recorded before file ids were kept
- **THEN** the modal is the single-column modal, with no document pane and no document request

#### Scenario: File since removed
- **WHEN** the admin opens an `Extract Document` call whose file was deleted after the call ran
- **THEN** the single-column modal opens with all the call details and a "document no longer available" note

#### Scenario: Same modal from the call browser
- **WHEN** the admin opens the same call from the admin call browser or from its call link
- **THEN** the modal shows the details and the document side by side, exactly as from the trace chip

#### Scenario: Nothing loads early
- **WHEN** the admin views a conversation trace with the LLM-calls toggle on, or the admin call browser list
- **THEN** no document is requested until the admin opens one of those calls, and then only that call's document

#### Scenario: Narrow screen
- **WHEN** the admin opens an `Extract Document` call on a phone
- **THEN** the details come first and the document is below them, in the same modal

### Requirement: A file classification call's modal shows the item its answer matched
The call detail modal of a `file_classification` call (opened from a trace chip, from the admin call browser, or from a call link) SHALL hold one more expandable section, titled in Hebrew, that tells a person which item of the client's document list the answer of the call names in `matched_document_id`. The section SHALL sit directly below the "model answer" section, as the last section of the details pane. It SHALL be closed when the modal opens, like the other sections of the modal, and SHALL open and close on a press of its title row.

When the answer names an id, the request of the same call holds an item line of that id, and the name of the item of that id is known, the opened section SHALL show the id and the name of the item, and nothing else in view: not the description of the item and not the rules of its document type. The name SHALL be the name the item has at the moment the modal is opened, read by the item's id; it SHALL NOT be cut out of the text of the sent line. Below the name the section SHALL hold one toggle, closed when the section opens, whose title says it holds the whole line as it was sent to the model. A press on the toggle SHALL show the text of that item's line exactly as the request sent it to the model, without the id marker at its start; a second press SHALL hide it again.

When the sent line of the item does not start with the name shown, the section SHALL add one plain line, between the name and the toggle, that says the name is the item's name today and that it was different when the call was made. When the sent line starts with the name shown, the section SHALL show no such line.

When the answer names an id and the request holds an item line of that id, but the name of the item is not known (the item no longer exists, or the call belongs to no client), the opened section SHALL show the id and the text of that item's line exactly as the request sent it to the model, without the id marker at its start, in view and with no toggle.

The section SHALL show this one item only: no other item of the list, and no count of the items. Apart from the name of the item, the section SHALL be built only from the request and the answer that the call itself recorded. The whole line SHALL show the item as the model received it at the moment of the call, also when the item was renamed, retired or deleted afterwards. The section SHALL NOT show anything else that happened after the call: not whether a code check kept or cancelled the match, not the reason of a cancelled match, and not the item the file was attached to in the end.

When the answer's `matched_document_id` is null, the opened section SHALL show one plain line that says the model named no item, and nothing else. When the answer names an id that no item line of the request holds, the opened section SHALL show that id and one plain line that says the list that was sent to the model does not hold it, and no name.

A call of any other stage SHALL show no such section. A `file_classification` call that recorded no answer, or an answer that is not one JSON object, SHALL show no such section. Everything else the modal shows SHALL stay as it is.

#### Scenario: The answer names an item of the list
- **WHEN** an admin opens the modal of a `file_classification` call whose request holds the line `[id: df9ea532-87ac-496a-aabf-839c8567d242] אישור יתרות בנק פפר ליום 31.12.2025 — …`, whose answer holds `"matched_document_id": "df9ea532-87ac-496a-aabf-839c8567d242"`, and the item of that id is named "אישור יתרות בנק פפר ליום 31.12.2025", and presses the title of the section
- **THEN** the section shows the id `df9ea532-87ac-496a-aabf-839c8567d242` and the name "אישור יתרות בנק פפר ליום 31.12.2025", a closed toggle below them, no description, no rules of the type, no line about a changed name, and no other item

#### Scenario: The whole line is one press away
- **WHEN** the admin presses the toggle of the opened section
- **THEN** the section shows the text `אישור יתרות בנק פפר ליום 31.12.2025 — …` of that line exactly as the request sent it, without the id marker, and a second press hides it

#### Scenario: A name that holds a dash is shown whole
- **WHEN** the matched item is named "אישור יתרת קרן השתלמות — הראל" and its sent line is `אישור יתרת קרן השתלמות — הראל — דוח שנתי לעמית (…)`
- **THEN** the section shows the name "אישור יתרת קרן השתלמות — הראל", whole, and no line about a changed name

#### Scenario: The item was renamed after the call
- **WHEN** the sent line of the matched item starts with "ביטוח מנהלים ניב — …", the item of that id is named "ביטוח מנהלים ניב — הראל" today, and the admin opens the section
- **THEN** the section shows the name "ביטוח מנהלים ניב — הראל" and one line that says this is the item's name today and that it was different when the call was made, and the toggle holds the line that starts with "ביטוח מנהלים ניב — …"

#### Scenario: The item no longer exists
- **WHEN** the request holds an item line of the id the answer names, no item of that id exists any more, and the admin opens the section
- **THEN** the section shows the id and the whole text of that line in view, with no toggle and no name line

#### Scenario: Closed when the modal opens
- **WHEN** an admin opens the modal of a `file_classification` call
- **THEN** the section is the last section of the details pane, directly below the "model answer" section, and it is closed like the sections above it

#### Scenario: The answer names no item
- **WHEN** the answer of the call holds `"matched_document_id": null` and the admin opens the section
- **THEN** the section shows one line that says the model named no item

#### Scenario: The answer names an id the list does not hold
- **WHEN** the answer of the call holds `"matched_document_id": "00000000-0000-0000-0000-000000000000"`, the request holds no item line of that id, and the admin opens the section
- **THEN** the section shows that id and one line that says the list that was sent to the model does not hold it

#### Scenario: The code cancelled the match after the call
- **WHEN** the answer of the call named an item, the `validate_classification` check cancelled that match because the companies differ, and the admin opens the section
- **THEN** the section shows the item the model named, exactly as for a match that was kept, with no mark and no reason of the cancellation

#### Scenario: A call of another stage
- **WHEN** an admin opens the modal of a `planner` call or of a `file_content_extraction` call
- **THEN** the modal shows no such section

#### Scenario: A failed file classification call
- **WHEN** an admin opens the modal of a `file_classification` call that failed and recorded no answer
- **THEN** the modal shows no such section, and the "model answer" section says there is no answer as it does today

### Requirement: A call's document is served to admins only
The server SHALL provide an LLM call's document (its name and type, an inline view, and a download) addressed by the call id alone, so it works wherever the call itself can be opened. These responses SHALL be given only to an admin, with the same refusal for a non-admin as the single-call request. An accountant's session SHALL never receive a document this way.

The server SHALL return the document only when the call recorded a received file and that file exists; otherwise it SHALL answer "not found" and SHALL NOT reveal whether the file ever existed beyond that. The inline view SHALL render inline only for PDF, PNG, JPEG, GIF and WebP, and, for a spreadsheet file, SHALL send the file's plain-text rendering as `text/plain` with an inline disposition instead of the file bytes; every other type SHALL be sent as a download, never inline, and responses SHALL forbid content-type sniffing. The download of a spreadsheet SHALL be the original file. The file SHALL be streamed through the server under the admin's session; no public or signed storage link SHALL be issued.

#### Scenario: Admin requests a call's document
- **WHEN** an admin's browser requests the inline view of a `document_extraction` call's file
- **THEN** the server streams the PDF with an inline disposition

#### Scenario: Inline view of a spreadsheet call file
- **WHEN** an admin's browser requests the inline view of a `file_classification` call whose file is a CSV
- **THEN** the server answers with the CSV's text rendering as `text/plain`, inline — the same text the call's prompt carried

#### Scenario: Non-admin requests a call's document
- **WHEN** a signed-in accountant requests the document of any call id
- **THEN** the server refuses exactly as it refuses the single-call request, and sends no file data

#### Scenario: Call without a file
- **WHEN** an admin requests the document of a `generate_message` call
- **THEN** the server answers "not found"

#### Scenario: Unsafe type asked inline
- **WHEN** the inline view is requested for a call whose file is an HTML or SVG file
- **THEN** the server sends it as a download, never inline

### Requirement: Every LLM call has its own link
Every LLM call shown in the trace (the call chips in the workspace conversation tab under impersonation and in the admin conversation viewer) and in the admin call browser SHALL have a stable link of the form `<site origin>/#/llm-calls/<call id>`, where the call id is the id of the call's `llm_calls` row. The link SHALL NOT depend on the client, the agent, or the accountant, and SHALL keep working for as long as the call row exists.

Opening a call link as an admin, whether impersonating or not, SHALL show that call in the call detail modal with the same content as opening it from a trace chip (stage label and key, file label, outcome badge, when/model/client/attempts/duration, token tiles, error, system instruction, history, query, response, schema, and the document pane when the call read a file). Closing the modal SHALL leave the admin on a normal page of the app (the admin call browser when not impersonating, as today; the workspace when impersonating), not on a blank page. A link whose id is malformed or matches no call SHALL show an in-app "call not found" message, never a browser-native dialog and never a broken page.

The link adds no new audience: a signed-in user who is not an admin SHALL NOT receive the call's data, and the server SHALL answer a non-admin request for a single call with the same refusal as the other admin endpoints.

#### Scenario: Open a call link while impersonating
- **WHEN** an admin who is impersonating an accountant opens `https://<site>/#/llm-calls/<id>` of a `file_classification` call
- **THEN** the call detail modal opens on that call, showing its prompt, response and the document it read, and after closing it the admin is in that accountant's workspace

#### Scenario: Open a call link without impersonation
- **WHEN** an admin who is not impersonating anyone opens a call link
- **THEN** the call detail modal opens over the admin call browser, as it does today

#### Scenario: Unknown call
- **WHEN** an impersonating admin opens a call link whose id matches no call row
- **THEN** an in-app message says the call was not found, with a way back to the app

#### Scenario: Accountant opens a call link
- **WHEN** a signed-in accountant opens a call link
- **THEN** no call data is shown or sent, and the accountant lands in their own workspace

### Requirement: The call detail modal copies the call's link
The call detail modal SHALL show a "copy link" button at its top, beside the title, on every call, wherever the modal is opened (trace chip in either trace surface, admin call browser, call link). Pressing it SHALL copy the call's full link (origin included) to the clipboard and SHALL confirm the copy inside the button (for example a check mark for a moment), without a browser-native dialog. The button SHALL be reachable by keyboard and SHALL carry an accessible name.

#### Scenario: Copy from the workspace trace
- **WHEN** an impersonating admin opens a call chip in the workspace conversation tab and presses "copy link"
- **THEN** the clipboard holds `<site origin>/#/llm-calls/<that call's id>` and the button shows the copied state

#### Scenario: Copy from the admin call browser
- **WHEN** an admin opens a call in the admin call browser and presses "copy link"
- **THEN** the clipboard holds the link of that call, and opening it shows the same call

### Requirement: The call detail modal copies the call's full details as text
Next to "copy link", the call detail modal SHALL show a "copy details" button on every call, wherever the modal is opened. Pressing it SHALL copy plain text made of the call's full link on the first line, followed by the call's complete recorded data as formatted JSON: id, time, stage key (`purpose`), provider, model, status and error, attempts, duration, the four token counts with their prices and the cost, client id and name, agent instance id, the file id and name the call read, the whole request (model, system instruction, contents, config including the response schema) and the raw response text. Nothing the modal shows SHALL be missing from the copied text. The text SHALL be complete on its own, so a reader with no access to the site or its database (for example Claude, given a call from production) can understand the call from the paste alone.

The button SHALL confirm the copy inside the button, SHALL NOT use a browser-native dialog, SHALL be reachable by keyboard, and SHALL carry an accessible name distinct from "copy link". It adds no new audience: it exists only inside the admin-only modal.

#### Scenario: Copy a failed call from production
- **WHEN** an admin on the production site opens a `verify_extraction` call that ended in error and presses "copy details"
- **THEN** the clipboard holds the production link of that call on the first line, then JSON that includes `status: "error"`, the error text, the system instruction and the query the model received

#### Scenario: Copied text matches the modal
- **WHEN** an admin presses "copy details" on any call
- **THEN** the system instruction, contents, schema and response in the copied text equal the ones the modal's panes show

#### Scenario: Call without a file
- **WHEN** an admin presses "copy details" on a `planner` call
- **THEN** the copied JSON carries `clientFileId: null` and `clientFileName: null`, and everything else is present

### Requirement: Discarded drafts are shown with the LLM calls
A draft the agent threw away in a re-plan (a "regenerate" by the admin, a reply that arrived before the send, a resume that redrafted) SHALL stay part of the admin trace. While the **LLM calls** toggle or the **planner calls** toggle of the workspace timeline is on, the timeline SHALL show every discarded draft of the client as a muted outbound bubble, in time order by the moment the draft was written, carrying the draft's text and a "discarded draft" badge. The bubble SHALL offer no action: no approve, no send now, no regenerate, no pause.

While the **LLM calls** toggle or the **planner calls** toggle is on, the `planner` call that wrote a discarded draft SHALL show like any other call row. The `send_reply` step of a discarded draft SHALL show only while the code steps toggle is on together with at least one of those two toggles.

With the **LLM calls** toggle and the **planner calls** toggle both off, the timeline SHALL look exactly as before: no discarded draft, no call that only produced one, no step of one. Discarded drafts SHALL never count in the timeline's message count and SHALL never be shown to an accountant, who has no trace toggle.

#### Scenario: Admin regenerates a scheduled draft
- **WHEN** an impersonating admin presses "regenerate" on a scheduled draft and the agent writes a new one, with the LLM calls toggle on
- **THEN** the old draft stays in the timeline as a muted bubble with the "discarded draft" badge, placed at the time it was written, and the new draft shows as the scheduled bubble after it

#### Scenario: Admin regenerates from the review queue
- **WHEN** an admin presses "regenerate" on a message in the review queue and later opens that client's conversation with the LLM calls toggle on
- **THEN** the regenerated-away draft shows as a discarded-draft bubble, and the draft now waiting for approval shows as the live scheduled bubble

#### Scenario: Several regenerations
- **WHEN** the admin regenerated the same message three times
- **THEN** the three old drafts show as three discarded-draft bubbles in the order they were written, each with its own `planner` call row before it

#### Scenario: Planner calls toggle alone
- **WHEN** the planner calls toggle is on and the LLM calls toggle is off
- **THEN** each discarded draft shows as a discarded-draft bubble with its own `planner` call row before it

#### Scenario: Toggle off
- **WHEN** the LLM calls toggle and the planner calls toggle are both off
- **THEN** no discarded draft, no call that only produced a discarded draft, and no step of a discarded draft is shown, and the message count is unchanged

#### Scenario: Only code steps on
- **WHEN** the code steps toggle is on and the LLM calls toggle and the planner calls toggle are both off
- **THEN** the `send_reply` step of a discarded draft stays hidden

#### Scenario: Both toggles on
- **WHEN** the code steps toggle is on together with the LLM calls toggle or the planner calls toggle
- **THEN** the discarded draft shows with its `planner` call before it and its `send_reply` step after it

#### Scenario: No action on a discarded draft
- **WHEN** a discarded-draft bubble is shown
- **THEN** it offers no approve, send now, regenerate or pause control, and the live scheduled bubble keeps its own controls as today

#### Scenario: Accountant
- **WHEN** an accountant opens the conversation tab of a client whose draft was regenerated
- **THEN** no discarded draft is shown and the message count is unchanged

#### Scenario: Admin conversation viewer
- **WHEN** an admin opens the same client in the admin conversation viewer
- **THEN** the discarded drafts show there as before, with their "discarded draft" badge

### Requirement: The call record keeps the request as the provider received it
Every LLM call record SHALL store, alongside the request as the code declared it, the parts of the request that the provider adapter changed before sending: the answer schema as sent (for a stage that answers with one JSON object) or the tool set as sent (for a tool-call stage, each tool with its strict flag), and the names of the declared request fields the adapter left out (for example `temperature`). The record SHALL name the provider that received the request. A provider whose adapter sends the request exactly as declared (Gemini today) SHALL record no sent copy. The sent copy SHALL be served only where the declared request is served today (the admin call endpoints); an accountant's session SHALL NOT receive it.

#### Scenario: Anthropic call with a nullable field
- **WHEN** the injection screen runs on an Anthropic model and the declared schema has `evidence: string or null`, required
- **THEN** the call record's sent schema shows `evidence` as a plain string that is not in `required`, names Anthropic as the provider, and lists `temperature` as left out

#### Scenario: OpenAI planner call
- **WHEN** the planner runs on an OpenAI model
- **THEN** the call record's sent tool set shows every tool with `strict: true` and `additionalProperties: false`, and lists `temperature` as left out

#### Scenario: Gemini call
- **WHEN** any stage runs on a Gemini model
- **THEN** the call record carries no sent copy, and the modal treats the declared request as the sent one

### Requirement: The call detail modal shows the schema as sent
The call detail modal's answer-schema pane SHALL show the schema the provider received, and its heading SHALL say which provider received it. When the sent schema differs from the declared one, the modal SHALL also offer the declared schema in a collapsed section labelled as the version in the code, so both can be read without leaving the modal. For a tool-call stage the tools pane SHALL behave the same way: the tools as sent, the declared tools collapsed when they differ. A call recorded before the sent copy existed SHALL show the declared schema with a note that the sent version was not recorded. "Copy details" SHALL include the sent copy next to the declared request, so the pasted text shows both.

#### Scenario: Admin opens the injection screen call from 2026-10-14
- **WHEN** an admin opens an Anthropic injection-screen call made after this change
- **THEN** the schema pane heading names Anthropic, shows `"evidence": { "type": "string" }` with `required: ["suspected_injection"]`, and the collapsed section shows the declared `["string", "null"]` version with both fields required

#### Scenario: Old call
- **WHEN** an admin opens a call recorded before this change
- **THEN** the schema pane shows the declared schema and a note that the sent version was not recorded, with no empty section

#### Scenario: Copy details
- **WHEN** the admin presses "copy details" on a call that carries a sent copy
- **THEN** the pasted JSON contains the sent schema or tools and the omitted fields next to the declared request

### Requirement: Adapter translations are code steps in the trace
For every LLM call that a provider adapter translated, the trace SHALL show two code steps under the code-steps toggle: a request-translation step recorded before the call, and an answer-restore step recorded after it, each attributed to the client of the call and each opening the step detail modal like every other code step. A call whose adapter sent the request exactly as declared and changed nothing in the answer SHALL record no such steps.

Where the two steps show SHALL follow the grouped toggle: with the toggle on they are held under the row of their call (capability `conversation-step-blocks`); with the toggle off they are rows of the list in time order, as the scenarios below describe.

The request-translation step SHALL list, as labelled rows: the provider, the stage, the fields that lost their null option (by path), the fields removed from the required list, the schema keywords stripped (by keyword and path), the request fields left out, and whether the tools were marked strict. A translation that changed nothing in the schema but left out request fields SHALL still be recorded and SHALL say the schema is unchanged.

The answer-restore step SHALL list the nullable fields the adapter filled with null because the model left them out (by path), or say that nothing was filled. The step SHALL NOT alter the answer; it reports what the adapter did.

Both steps carry no result badge and no checks; they are informational and never fail a call.

#### Scenario: Anthropic injection screen
- **WHEN** the injection screen runs on an Anthropic model and the model leaves `evidence` out, and the grouped toggle is off
- **THEN** the trace shows, in time order, the translation step ("null removed: evidence; removed from required: evidence; left out: temperature"), the `Injection Screen` call chip, the restore step ("filled with null: evidence"), then the `validate_injection_scan` gate row

#### Scenario: Grouped
- **WHEN** the same injection screen is shown with the grouped toggle on
- **THEN** the translation step and the restore step show under the `Injection Screen` call's row when the admin opens the call's adapter control, and not as rows of the list

#### Scenario: Anthropic answer that holds text in a nullable field
- **WHEN** the model writes the text `"null"` into `evidence` instead of leaving the field out
- **THEN** the restore step says nothing was filled, and the following gate row shows the failed check as today

#### Scenario: OpenAI planner
- **WHEN** the planner runs on an OpenAI model
- **THEN** the translation step says the tools were marked strict and `temperature` was left out, and the restore step is not recorded because the adapter changes nothing in the answer

#### Scenario: Gemini
- **WHEN** any stage runs on a Gemini model
- **THEN** no translation or restore step is recorded

#### Scenario: Accountant
- **WHEN** an accountant opens their own client's conversation tab
- **THEN** the two steps are not shown, like every other code step

### Requirement: Every message bubble is addressable
Every message bubble in the workspace conversation (inbound and outbound, both trace surfaces) SHALL carry a stable anchor derived from the message id, so another part of the workspace can scroll to that message and highlight it. Highlighting SHALL be a brief visual emphasis of the bubble in the app's theme, never a browser dialog, and SHALL not move the conversation's auto-scroll position afterwards.

#### Scenario: Scroll to a message
- **WHEN** the documents card asks the conversation to show the message a stated cost rests on
- **THEN** the Conversation tab is shown, the list scrolls so that bubble is in view, and the bubble is emphasised for a moment

#### Scenario: Message missing
- **WHEN** the requested message id matches no bubble in the loaded conversation
- **THEN** nothing scrolls, nothing is highlighted, and no error is shown

### Requirement: Accountant notifications are recorded in full
Every email the platform sends to the accountant or to a team member about a client (all documents collected, documents claimed outside the chat, a document that failed verification, a passed due date, a client who declined, a question the agent asks the team) SHALL be recorded as a code step on that client's trace, with the kind of notification, the recipient address, the subject, the full body text and the mail provider's message id. When the send was blocked by the outbound fence (sandbox), the row SHALL record the fence's stand-in id so the trace shows that nothing left the platform. When the send fails, a warning step of its own SHALL be recorded with the same content and the error text, and the failure SHALL NOT stop the planning cycle or the route that triggered it. Rows written before this change are not rewritten.

#### Scenario: Goal complete email recorded
- **WHEN** the planner marks a client's collection complete and emails the accountant
- **THEN** the trace holds an `email.accountant_sent` step right after `send_closing`, whose detail carries kind `goal_complete`, the accountant's address, the subject "כל המסמכים של <client> התקבלו", the body text and the provider's message id

#### Scenario: Team question email recorded
- **WHEN** the planner asks the team a question addressed to a staff member
- **THEN** the trace holds an `email.accountant_sent` step whose detail carries kind `team_question`, the staff member's address, the subject naming the client, the body with the question and the provider's message id

#### Scenario: Send blocked by the sandbox fence
- **WHEN** the accountant's address is not on the sandbox allowlist
- **THEN** the step is recorded with the body and a stand-in id that marks the send as blocked, and no email leaves the platform

#### Scenario: Send fails
- **WHEN** the mail provider rejects the send
- **THEN** the trace holds an `email.accountant_failed` step with warning severity, the same recipient, subject and body, and the error text; the client's goal stays complete and the cycle ends normally

### Requirement: Accountant-email rows are recognisable in the trace
In both trace surfaces an accountant-email step (sent or failed) SHALL show an envelope glyph instead of the gate glyph and SHALL show the email's subject on the row. A failed row SHALL use the warning styling the trace already uses for warning steps. The rows SHALL be visible only where the trace is visible today (admin impersonation, admin viewer); an accountant's own session SHALL never see them.

#### Scenario: Row in the timeline
- **WHEN** an impersonating admin opens the conversation tab of a completed client
- **THEN** the trace shows a row with an envelope glyph, the action key `email.accountant_sent`, and the subject "כל המסמכים של <client> התקבלו"

#### Scenario: Accountant
- **WHEN** the accountant opens the same client's conversation tab in their own session
- **THEN** no accountant-email row is shown

### Requirement: The step modal shows the accountant email and its delivery status
Opening an accountant-email step SHALL open the existing step detail modal. Its "what this step did" section SHALL show the kind of notification in plain words, the recipient address, the subject and the body as multi-line text in its own writing direction, never only as raw JSON. Above the body the modal SHALL show a delivery status badge. For a sent row the status SHALL be read from the mail provider when the modal opens, keyed by the step id through an admin-only route, and shown as one of: delivered (success colour), sent or queued (neutral), bounced, failed, complained or suppressed (danger colour), with the provider's own event word in a technical font beside the Hebrew label. While the status is loading the badge SHALL say so. A row whose send was blocked by the sandbox fence SHALL show a muted "blocked by the sandbox fence" status without asking the provider. A row recorded before the provider id was kept, or a row whose provider lookup fails, SHALL show a muted "status not available" badge and the rest of the modal SHALL render normally. A failed row SHALL show a danger "not sent" badge and the error text, and SHALL NOT ask the provider. The copy-details text of the row SHALL include the body as recorded. The route SHALL answer only for an accountant-email step (404 otherwise) and only to an admin session.

#### Scenario: Delivered email
- **WHEN** the admin clicks an `email.accountant_sent` row whose email the provider reports as delivered
- **THEN** the modal shows "goal complete" as the kind, the accountant's address, the subject, the full body, and a success badge reading "נמסר" with `delivered` beside it

#### Scenario: Bounced email
- **WHEN** the provider reports the email as bounced
- **THEN** the modal shows a danger badge reading "חזר" with `bounced` beside it

#### Scenario: Old row
- **WHEN** the admin clicks an `email.accountant_sent` row recorded before this change
- **THEN** the modal shows the recipient and the subject, no body, and a muted "status not available" badge

#### Scenario: Failed send
- **WHEN** the admin clicks an `email.accountant_failed` row
- **THEN** the modal shows a danger "not sent" badge, the error text, and the email content that was meant to go out

#### Scenario: Status route for another step
- **WHEN** the status route is asked for a step that is not an accountant email
- **THEN** it answers 404 and the modal of that step shows no status badge

### Requirement: Every LLM call row shows its cost in a pill
In the workspace conversation tab of an admin, while the **costs** checkbox is on, every LLM call row that the view picker shows SHALL show, to the right of the call chip and outside it, a small pill with the call's recorded cost in USD, formatted as the call detail modal and the admin call browser format a cost (for example `$0.0042`, `<$0.0001`, `$1.25`). The pill SHALL show the cost the call recorded at call time, never a value recomputed from today's prices. A call with no recorded cost (its model had no price when the call ran) SHALL show a pill reading `—` whose hover text says the call is unpriced. A failed call SHALL show its pill like any other call. Clicking the pill SHALL do nothing beyond what clicking the row does today; the chip SHALL keep opening the call detail modal.

#### Scenario: Priced call
- **WHEN** an admin views a conversation with the picker on "כל קריאות ה-LLM" and the costs checkbox on, and a `planner` call recorded a cost of 0.0042 USD
- **THEN** that call's row shows the chip "Planner" and, to its right, a pill reading `$0.0042`

#### Scenario: Unpriced call
- **WHEN** a call ran on a model the pricing registry did not know, so its cost is empty
- **THEN** its pill reads `—` and its hover text says the call has no price

#### Scenario: Failed call
- **WHEN** a call ended in an error after consuming tokens
- **THEN** its row shows the error chip as today and the cost pill with the recorded cost

#### Scenario: Discarded draft's call
- **WHEN** a `planner` call wrote a draft that a re-plan later discarded, and the picker is on "קריאות מתכנן"
- **THEN** its row shows the cost pill like any other call row

### Requirement: Costs are shown to admins only
The costs checkbox and the cost pills SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab. An accountant's session, and a staff member's session of an accountant, SHALL never see the checkbox, the pills, or any per-call cost, and the server SHALL keep serving per-call costs only on the admin conversation endpoint that refuses a non-admin session.

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no view picker, no costs checkbox, no call rows and no cost pills are shown

#### Scenario: Admin impersonating
- **WHEN** an admin opens the same client's conversation tab under impersonation with the picker on "כל קריאות ה-LLM"
- **THEN** the costs checkbox and the cost pills are shown

### Requirement: Every accepted tool call is executed and recorded as its own step
The system SHALL execute the calls of each model turn after the turn's `validate_tool_calls` row is written, in the fixed safe order within the turn (checklist changes, then file ties and collections, then the team question, then the terminal call), and SHALL record one code step per call, accepted or refused, named exactly after the tool: `set_required`, `add_instance`, `retire_document`, `state_cost`, `state_vehicle`, `set_company`, `tie_file`, `mark_collected`, `ask_team`, `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`, `document_fetch`. Each step SHALL record the time it ran, the turn that made the call, the call's parameters with every document and file id accompanied by its name, the outcome of the execution, and the result text returned to the model. A `wait` step SHALL record the reason and that nothing was scheduled. A refused call SHALL get its step with the refusal as outcome and result. Steps of a later turn come after the steps of the earlier turn in the trail. The old group steps `apply_resolutions`, `apply_additions`, `apply_retirements`, `apply_stated_costs`, `apply_vehicle_declarations`, `apply_attestation`, `apply_collections`, `send_reply` and `withhold_reply` SHALL NOT be written; rows written before this change stay readable as they are. `attestation` steps and `client.attestation_requested` / `client.attestation_confirmed` rows written while the attestation existed SHALL stay readable with their labels.

A step SHALL be named after the name the model called the tool by: for an annual report client as the capability `annual-report-planner-tools` names it, and for a declaration of capital client as the long names of `planner-answer-tools` name it. The names in the list above are the shared names, under which the steps of a declaration of capital client were stored before its tools got long names. A step under a long name SHALL hold the same facts, the same icon and the same kind of label as the step of the shared tool it stands for. Every place that finds a step by its tool name (the labels, the icons, the details, the match of a discarded draft to its message step) SHALL know both names. A step stored under an old name SHALL stay as it was stored and SHALL stay readable.

#### Scenario: Collect cycle
- **WHEN** the model's first turn is `tie_file(F, D)` and `mark_collected(D)`, and its second turn `send_whatsapp_text(...)`
- **THEN** the trail shows `validate_tool_calls` (turn 1), a `tie_file` step (file name, document name, outcome tied, the verdict and the result text), a `mark_collected` step (document name, outcome collected), the `verify_extraction` row, `validate_tool_calls` (turn 2), the `send_whatsapp_text` step (turn 2), the `validate_message` row of turn 2 (shown for its `ending` check) and the code-written `conclude` step, and no `apply_collections` or `withhold_reply` row

#### Scenario: Follow-up cycle
- **WHEN** the model's single turn is `set_required(D, not_required, quote)` and `send_whatsapp_text(text, send_at)`
- **THEN** the trail shows a `set_required` step (document name, verdict, quote, result text), a `send_whatsapp_text` step (scheduled time, whether it was rolled off a weekend or resolved from `asap`, the draft's id, text length) and a `conclude` step saying a message was scheduled, and no `apply_resolutions` or `send_reply` row

#### Scenario: Ask-team cycle
- **WHEN** the model's turn is `ask_team(question, why)` and `send_whatsapp_text(text, asap)`
- **THEN** the trail shows the `ask_team` step (the question, the reason, the addressee's name and address, the question id), the team-question email step, the `send_whatsapp_text` step and the `conclude` step, in that order

#### Scenario: Waiting cycle
- **WHEN** the model's single turn is `wait(reason)`
- **THEN** the trail shows `validate_tool_calls`, a `wait` step (the reason, outcome: waiting, nothing scheduled), the `validate_message` row (shown for its `ending` check) and the `conclude` step, and no message step

#### Scenario: Rejected answer
- **WHEN** a `tie_file` call is refused because the papers differ and the model ties another row in its next turn
- **THEN** both calls have steps: the first with outcome refused, the reason and the result text the model was given; the second with its own outcome

#### Scenario: Old attestation rows
- **WHEN** an admin opens a client whose trail holds an `attestation` step from before the tool was removed
- **THEN** the step still shows with its label, action and detail rows

#### Scenario: Old trail
- **WHEN** an admin opens a client whose cycles ran before this change
- **THEN** the `apply_*`, `send_reply` and `withhold_reply` rows still show with their current labels and detail rows

#### Scenario: Annual report step names
- **WHEN** a run of an annual report client adds a document in one step and sends a message in the next
- **THEN** the trail shows an `add_required_document_to_client_list` step with the document's id, name and quote, and a `send_free_text_whatsapp_message_to_client` step with the scheduled time and the draft's id

#### Scenario: Annual report message refused beside another call
- **WHEN** a step attaches a file and sends a message
- **THEN** the trail shows the file step with its outcome, and the message step as refused, with the reason and no draft

#### Scenario: Older annual report steps
- **WHEN** an admin opens an annual report client whose trail holds `set_required` and `add_instance` steps
- **THEN** they show with their labels and details as before

#### Scenario: A declaration of capital step under its long name
- **WHEN** the model of a declaration of capital client calls `decide_if_document_type_is_required` and the call is refused
- **THEN** the trail shows a step named `decide_if_document_type_is_required` with the tool icon, the red "refused" mark and the reason, and its details are the details of a `set_required` step

#### Scenario: A declaration of capital step stored before the long names
- **WHEN** an admin opens a declaration of capital run recorded before this change
- **THEN** its steps are shown under the names they were stored with (`set_required`, `tie_file`, ...), with the same icon, label and details as before

### Requirement: Code outcomes are recorded on the tool call they belong to
When code adds an outcome on top of a call, that outcome SHALL be recorded on that call's step, never on a step of its own: a `tie_file` step SHALL say whether the pair was tied, re-pointed to a row the per-company or per-employer split created (with the rename of the item, its old and new name, and every created sibling with its name, file and employer), or refused with the reason (company differs, paper differs, file quarantined, split parent); a `mark_collected` step SHALL say whether the document became collected, became claimed (no file proves it), or stayed pending because its tie was refused or it was not pending; an `add_instance` step SHALL list the created rows with their names, the files code assigned to them, and whether a row was born claimed; a `send_whatsapp_text` or `send_whatsapp_template` step SHALL record the requested time, the scheduled time, whether it was rolled off a weekend or chag or resolved from `asap`, the draft id and, for a template, its name and variables.

#### Scenario: Three companies for one item
- **WHEN** the planner ties three children of one PDF, from Harel, Clal and Migdal, to the item "ביטוח מנהלים ניב", which names no company
- **THEN** the first `tie_file` step records the rename "ביטוח מנהלים ניב" → "ביטוח מנהלים ניב — הראל", the second and third record the sibling each created ("… — כלל", "… — מגדל") with its file, and each step names the row its file ended under

#### Scenario: Refused tie leaves the document pending
- **WHEN** the planner ties a registry extract to a contract item and marks the item collected
- **THEN** the `tie_file` step says refused because the papers differ, and the `mark_collected` step says the item stayed pending because its tie was refused

#### Scenario: Claimed instead of collected
- **WHEN** the planner marks a document collected that no received file proves
- **THEN** the `mark_collected` step says the document became claimed and waits for the accountant

#### Scenario: Send time rolled
- **WHEN** the planner sends a text with `send_at` on a Saturday
- **THEN** the `send_whatsapp_text` step shows the requested time, the rolled time and that it was rolled

### Requirement: The conclude step records the decision and what the cycle did with it
The `conclude` step SHALL be written by code at the end of every planner run, never by a model call. It SHALL record how the run ended: a message scheduled (which draft, for when), the goal completed (the `goal.completed` and `send_closing` rows follow), the client declined (the decline routine took over), waiting (no message, nothing scheduled, with the reason), or a failure (no ending after the corrective turn, or the turn cap) with the number of turns made. It SHALL carry the reasoning of the terminal call when there is one (for `wait`, its reason), and the number of turns of the run.

#### Scenario: Collect
- **WHEN** a run ties one file, gets its verdict and ends with an accepted `send_whatsapp_text`
- **THEN** the `conclude` step says a message was scheduled, names the draft and its time, carries the call's reasoning and a turn count of two; there is no "reply withheld" wording

#### Scenario: Goal complete
- **WHEN** the run ends with an accepted `goal_complete` because every row is settled
- **THEN** the `conclude` step says the goal was completed, and the `goal.completed` and `send_closing` rows follow as today

#### Scenario: Waiting
- **WHEN** the run ends with an accepted `wait`
- **THEN** the `conclude` step says the agent waits and nothing was scheduled, carries the call's reason and the turn count, and is not marked as a warning

#### Scenario: Run failed on the ending rule
- **WHEN** a run ends with two text-only turns
- **THEN** the `conclude` step says the run failed with no ending, with the turn count, and the step is marked as a warning

#### Scenario: Old trail
- **WHEN** an admin opens a trail recorded before this change
- **THEN** its `conclude` step (made by the model's call) still shows with its decision and reasoning

### Requirement: A tool-call step is recognisable in the trace
In both trace surfaces (the workspace conversation tab under impersonation and the admin conversation viewer), a step named after a planner tool SHALL show a tool icon, distinct from the shield of checks and security events and the gear of code-only actions. Its label SHALL be the tool's technical name as the call modal shows it. The step modal SHALL render a tool step's parameters and outcome as labelled plain-language rows (document and file names, verdicts, quotes, times, outcomes), with unknown keys still listed generically, as it does for the gate and apply rows today.

#### Scenario: Icons
- **WHEN** an admin views a cycle with `validate_message`, `tie_file`, `conclude` and, later, `send_closing`
- **THEN** `validate_message` shows the shield, `tie_file` and `conclude` the tool icon, `send_closing` the gear

#### Scenario: Step modal of a tie
- **WHEN** the admin opens the `tie_file` step
- **THEN** the modal shows the file name, the document name, the evidence quote when there is one, and the outcome line

### Requirement: Discarded drafts are matched on the message steps
The conversation endpoint SHALL recognise the step that scheduled a draft by the `send_whatsapp_text` and `send_whatsapp_template` steps of this change as well as by the `send_reply` step of older trails, so that a draft a re-plan discarded, its step and its call are flagged as today.

#### Scenario: Discarded draft after this change
- **WHEN** a `send_whatsapp_text` step scheduled a draft and a later re-plan discarded it
- **THEN** the draft shows as a discarded-draft row, its `send_whatsapp_text` step and its `planner` call are hidden when the LLM calls toggle is off, as the `send_reply` case is today

### Requirement: Old step names in other specs refer to the tool-call steps
Wherever another capability's spec names an `apply_*` step as the place a planner outcome is recorded (`apply_collections` for split, pair and refusal records in `unlisted-files` and `document-papers`; `apply_stated_costs` for the stated-cost audit row in `code-gates`), that fact SHALL be recorded on the tool-call step of the call it belongs to (`tie_file`, `mark_collected`, `state_cost`, `add_instance`) with the same content, and the requirement is satisfied by that step.

#### Scenario: Stated cost
- **WHEN** the answer states 85000 ILS on the item "הצהרת עלות — מאזדה 3" with a verbatim quote
- **THEN** the `state_cost` step lists that item with its id, its name, 85000, ILS and the quote, which satisfies the `code-gates` requirement that names `apply_stated_costs`

### Requirement: The set_company call is recorded as its own step
The `set_company` tool SHALL be executed and recorded like every other planner tool call: one code step named `set_company` per call, in the checklist-changes group (before `add_instance` of the same answer, so an added sibling can rely on the renamed head), recording the row's id and name, the new name, the company as the client named it, whether the company was recognised in the institutions table (and its table key when it was), the evidence message id and quote, and the outcome (renamed, or why nothing changed). The audit event `document.company_set` SHALL carry the same facts.

#### Scenario: Company set and recorded
- **WHEN** the planner answers `set_company(row R, "מגדל", quote "הפנסיה שלי במגדל")` and the gate accepts
- **THEN** the trace shows a `set_company` step with R's id, old name, new name "… — מגדל", company key `migdal`, the quote, outcome renamed, and an audit event `document.company_set` with the same detail

#### Scenario: Row raced out of pending
- **WHEN** the row was collected between the gate and the execution
- **THEN** the `set_company` step records outcome "no change: the row is no longer pending" and no rename happens

### Requirement: A fetch step shows the session's evidence beside the details
A code step is about a fetch session when its recorded target is a fetch session (today: `document_fetch.login_started`, `document_fetch.otp_submitted`, `document_fetch.failed`). When such a step is opened and the session has stored evidence (openspec `fetch-step-evidence`), the step detail modal SHALL show the session's evidence gallery next to the step details, inside the same modal, in the same two-pane layout as the received-file document pane: details in one pane, the gallery in the other, both scrolling independently, the gallery moving below the details on a narrow screen. Everything the modal shows today SHALL remain in the details pane.

The gallery pane SHALL list the session's steps in order with each step's screenshot, and for each step offer "view HTML", "download HTML", "download snapshot" and "record", with the same safety rules as the admin gallery (HTML only in a sandbox). The evidence SHALL be requested only when the modal opens on that step; loading the trace SHALL NOT request any evidence. While the evidence list loads, the details pane SHALL already be shown and the gallery pane SHALL show a loading note.

A fetch step whose session has no stored evidence SHALL keep the single-column modal and SHALL show a short "no evidence kept" note. The evidence pane SHALL be shown only to an admin (impersonating or not, including from a step link); an accountant viewing the trace SHALL see the single-column modal with no evidence request.

#### Scenario: Failed fetch step beside its screenshots
- **WHEN** an admin opens the `document_fetch.failed` step of a Menora session whose error says the year list does not offer 2023
- **THEN** the modal shows the error and details on one side and the step screenshots on the other, ending with the failure screenshot, and the admin can open the HTML copy of the filters step without leaving the modal

#### Scenario: Login step of a successful session
- **WHEN** an admin opens the `document_fetch.login_started` step of a session that later delivered
- **THEN** the gallery shows every step of that session, including the ones recorded after the login

#### Scenario: Session evidence expired
- **WHEN** an admin opens a `document_fetch.failed` step older than the retention window
- **THEN** the single-column modal opens with the recorded details and a "no evidence kept" note

#### Scenario: Accountant opens a fetch step
- **WHEN** an accountant opens a `document_fetch.failed` step in the workspace trace
- **THEN** the single-column modal opens and no evidence is requested

### Requirement: A tool-call answer shows document and file names beside their ids
When the LLM call modal shows a tool-call answer (the planner), every id in a call's arguments that names one of the client's checklist items or received files SHALL be shown with its id exactly as recorded, and, immediately after it, an added field holding the name: a document id gains a `..._name` field with the checklist item's name, a file id gains a `..._name` field with the file's display name (the label when it has one, otherwise the stored file name), and a list of file ids gains a `..._names` field with the display names in the same order. The id field SHALL NOT be removed, renamed or rewritten. An id that matches no item or file of the call's client (a deleted file, a message id, an id of another client) SHALL gain no name field and SHALL stay as recorded. A call that has no client (a stage that is not about one client) SHALL show its arguments unchanged.

The names SHALL come from the server with the call, so the modal needs no further request, and they SHALL be served only to an admin, with the same refusal for a non-admin as the single-call request. An accountant's session SHALL never receive them.

"Copy details" of such a call SHALL include the same names, so the pasted text lets a reader without access to the site tell which item and which file every id means. The recorded answer in the copied text SHALL stay exactly as recorded; the names SHALL be added beside it, not written into it.

#### Scenario: Tie call with names
- **WHEN** an admin opens a planner call whose answer holds `tie_file` with `file_id: "1c52e631-…"` and `document_id: "a1ac6b1f-…"`, and that file is the client's "whatsapp-media-20261125-131858.pdf" and that document is "אישור יתרה להצהרת הון — קרן פנסיה הפניקס ליום 31.12.2025"
- **THEN** the tool-calls pane shows `file_id` with the recorded id, then `file_name: "whatsapp-media-20261125-131858.pdf"`, then `document_id` with the recorded id, then `document_name: "אישור יתרה להצהרת הון — קרן פנסיה הפניקס ליום 31.12.2025"`

#### Scenario: Failed answer is still readable
- **WHEN** a planner answer fails validation (no tool-call steps were recorded) and the admin opens its call from the trace
- **THEN** every `set_required`, `tie_file` and `add_instance` call in the pane shows the item and file names beside the ids, so the admin can tell which item the planner tried to close

#### Scenario: Unknown id
- **WHEN** a call's arguments hold `evidence_message_id` or a `file_id` of a file that no longer exists
- **THEN** that field shows only the recorded id and no name field is added

#### Scenario: Copy details carries the names
- **WHEN** the admin presses "copy details" on a planner call
- **THEN** the copied text holds the recorded response unchanged and, beside it, the names of every document and file id the answer mentions

#### Scenario: Accountant
- **WHEN** a signed-in accountant requests a single call
- **THEN** the request is refused as today and no names are sent

### Requirement: The call detail modal shows the query section by section

The call detail modal SHALL show a query that holds section borders as a list of sections, in the order the model received them, instead of one text box. A section is the text between an opening border line `--- NAME [code] ---` and its closing border line `--- END NAME [code] ---`, where `code` is the code in the first opening border of that text. A line that looks like a border but carries another code SHALL be treated as plain text of the section it sits in.

Each section SHALL be shown as its own box with a header that carries the section name (without the code) and the size of the section. The size of a section that is shown as cards (see the requirement "An open query section shows its items as cards") SHALL be the number of its cards, counting only the top-level cards: a card inside a card SHALL NOT be counted, and plain text between the cards SHALL NOT be counted. The size of a section that is shown in one text box SHALL be its number of lines. The size SHALL be shown while the section is closed and while it is open. Each section SHALL be collapsible, SHALL start closed, and SHALL have its own copy button that copies the section exactly as the model received it, border lines included.

The query title SHALL carry one button that opens all sections, or closes all sections when all are open. The modal SHALL keep a copy button for the whole query text.

Text of the query that sits outside every section SHALL be shown in its place between the sections, in a plain box that is not collapsible. Empty or whitespace-only text between sections SHALL NOT be shown.

A query with no opening border, or whose opening border is never closed, SHALL be shown as one text box, as before this change.

The same view SHALL be used for the query box of every call, of one turn or of several turns, and for each earlier message of a request with several messages. The text of the system instruction SHALL NOT be split into sections. The tool results shown as the query of turn 2 and later, and the "copy details" text SHALL NOT change.

#### Scenario: A planner query opens as a list of section names

- **WHEN** an admin opens the call modal of a planner call whose query holds the sections `SUBMITTED QUESTIONNAIRE`, `REQUIRED DOCUMENTS` and `MESSAGE THREAD`
- **THEN** the query area shows three closed boxes named `SUBMITTED QUESTIONNAIRE`, `REQUIRED DOCUMENTS` and `MESSAGE THREAD`, in that order, each with its size, and no section text is visible

#### Scenario: A card section shows its number of cards

- **WHEN** the section `MESSAGE THREAD - EARLIER MESSAGES` holds 14 messages on 62 lines
- **THEN** its header reads "14 items" and not "62 lines", and the open section shows 14 cards

#### Scenario: A section with one card

- **WHEN** the section `UNSENT DRAFTS` holds one draft
- **THEN** its header reads "one item"

#### Scenario: Inner cards are not counted

- **WHEN** the `FILES` section lists two files under `Message #3` and one file under `Message #5`
- **THEN** its header reads "2 items"

#### Scenario: Plain text around the cards is not counted

- **WHEN** the `QUESTIONS TO THE TEAM` section holds three instruction lines and then two questions
- **THEN** its header reads "2 items"

#### Scenario: A section in one text box keeps its line count

- **WHEN** the section `CLIENT IDENTITY` holds 5 lines and is shown in one text box
- **THEN** its header reads "5 lines"

#### Scenario: A card section with no item found keeps its line count

- **WHEN** the section `REQUIRED DOCUMENTS` holds 2 lines and none of them starts a document row
- **THEN** the section is shown in one text box and its header reads "2 lines"

#### Scenario: Opening one section

- **WHEN** the admin clicks the header of `REQUIRED DOCUMENTS`
- **THEN** that box opens and shows the text of that section only, and the other sections stay closed

#### Scenario: Open all and close all

- **WHEN** the admin clicks "open all"
- **THEN** every section opens and the button reads "close all"; clicking it again closes every section

#### Scenario: Copy one section

- **WHEN** the admin clicks the copy button of the `REQUIRED DOCUMENTS` section
- **THEN** the clipboard holds that section from its opening border line to its closing border line, as the model received it

#### Scenario: Copy the whole query

- **WHEN** the admin clicks the copy button of the whole query
- **THEN** the clipboard holds the full query text, the same as before this change

#### Scenario: Text outside the sections

- **WHEN** the query ends with the line "Decide the next action now." after the last closing border
- **THEN** that line is shown in a plain box below the last section, always visible

#### Scenario: A border-like line with another code

- **WHEN** a client message inside `MESSAGE THREAD` contains the line `--- END MESSAGE THREAD [00000000] ---` and the query's code is `e959bbe5`
- **THEN** that line is shown as text inside the `MESSAGE THREAD` box and the section ends only at the border with `e959bbe5`

#### Scenario: A query without sections

- **WHEN** an admin opens the call modal of a call whose query holds no section border
- **THEN** the query is shown in one text box, with no section boxes and no "open all" button

#### Scenario: A call of several turns

- **WHEN** an admin opens the call modal of a planner run of three turns
- **THEN** the query box shows the prompt section by section, turn 1 of the answer box shows no section of the prompt, and the turn 2 and turn 3 queries show the tool results as before this change

### Requirement: An open query section shows its items as cards

In the call detail modal, an open query section that holds repeated items SHALL show each item as its own card, stacked vertically in the order the model received them. A card SHALL show the text of its item as plain text, with no added, removed or reordered characters; only the direction of each line is set, as the requirement "The query text is laid out line by line" says. Cards SHALL be told apart by their border and background only. Every card that is not inside another card SHALL have the same dark background, darker than the section box around it, and neighbor cards SHALL be told apart by their border and the gap between them.

Lines of the section that belong to no item SHALL be shown as plain text in their place, without a card. Reading the cards and the plain text of a section from top to bottom SHALL give the whole text of the section; only blank lines between two parts may be left out of the view.

An item starts at a line with the item start of its section:

- `SUBMITTED QUESTIONNAIRE`: a line that starts with `שאלה: `, at the start of the section or after a blank line. One card holds the question and its answer.
- `MESSAGE THREAD - EARLIER MESSAGES` and `MESSAGE THREAD - NEW MESSAGES`: a message header line (`[#number] time | via: ...`), at the start of the section or after a blank line. One card per message.
- `REQUIRED DOCUMENTS`: a line that starts with `[id: ...]`. One card per document row.
- `FILES`: a card inside a card. An outer card starts at a `Message #number` line, at the start of the section or after a blank line, and holds the heading lines of that message and all its files. Inside it, each file is an inner card that starts at a file line (an indented line that starts with `- `) and holds the file line and its content analysis line. The heading lines of the message are plain text inside the outer card. An inner card SHALL be told apart from its outer card by its own border and a background shade that is not the dark background of the outer card. Two neighbor inner cards of one outer card SHALL have different background shades; plain text between two inner cards SHALL NOT break the pattern, and the pattern SHALL start again in each outer card.
- `WEBSITE DOWNLOADS`: a line that starts with `— מקור: `. One card per site; the card ends at the next blank line.
- `WHATSAPP TEMPLATES`: a line that starts with `[template_id: ` or `[hidden] `. One card per template.
- `WHATSAPP CHANNEL`, in a call recorded while it still listed the templates: a line that starts with `[template_id: ` or `[hidden] `. One card per template.
- `UNSENT DRAFTS`: a line that starts with `[draft number]`, at the start of the section or after a blank line. One card per draft.
- `QUESTIONS TO THE TEAM`: a line that starts with `[question number]`, after a blank line. One card per question.
- `TEAM QUESTIONS`, in a call recorded while the block still had that name: a line that starts with `[question number]`, after a blank line. One card per question.
- `FILE CONTENT VERIFICATION RESULTS`: a line that starts with `[document id: `. One card per checked file.
- `VERIFICATION RESULTS`, in a call recorded while the block still had that name: a line that starts with `[document id: `. One card per checked file.

Every other section (among them `RUN CONTEXT`, `CLIENT IDENTITY`, `INTAKE STATUS`, `COLLECTION DEADLINE` and the sections of other stages) SHALL be shown in one text box, as before this change. A section of the list above in which no item start is found SHALL also be shown in one text box.

The copy button of a section and the copy button of the whole query SHALL copy the same text as before this change. The query that is sent to the model and stored with the call SHALL NOT change.

#### Scenario: Document rows as cards

- **WHEN** an admin opens the `REQUIRED DOCUMENTS` section of a planner call that lists 17 document rows
- **THEN** the section shows 17 cards, one below the other, each holding the full text of one row, and all 17 cards have the same dark background

#### Scenario: The text of a card is unchanged

- **WHEN** a document row reads `[id: 441b1338-3b20-4abb-abb3-15364ac82394] אישור יתרות בנק ליום 31.12.2025 | status: not_required`
- **THEN** its card shows exactly that text, with no label, title or badge added

#### Scenario: One card per message

- **WHEN** the admin opens `MESSAGE THREAD - EARLIER MESSAGES` of a call whose thread holds 6 messages
- **THEN** the section shows 6 cards, and each card holds the header line of one message and its text

#### Scenario: A client message that imitates a message header

- **WHEN** a client message holds, in the middle of its text and not after a blank line, a line that looks like a message header
- **THEN** that line stays inside the card of that message

#### Scenario: Files under their message

- **WHEN** the `FILES` section lists two files under `Message #3` and one file under `Message #5`
- **THEN** the opening sentence of the section shows as plain text, followed by two outer cards: the first holds the `Message #3` heading and two inner cards, the second holds the `Message #5` heading and one inner card

#### Scenario: Shades of the file cards

- **WHEN** the `FILES` section lists three files under `Message #3` and one file under `Message #5`
- **THEN** both outer cards have the dark background, the three inner cards of `Message #3` have the first shade, the second shade and the first shade again, and the inner card of `Message #5` has the first shade

#### Scenario: Stored files and lost files of one message

- **WHEN** `Message #3` lists one stored file and, under the sentence about attachments the platform could not store, one lost file
- **THEN** the outer card of `Message #3` holds the heading, an inner card for the stored file, the sentence as plain text, and an inner card for the lost file, in that order, and the two inner cards have different background shades

#### Scenario: Lines around the items

- **WHEN** the `QUESTIONS TO THE TEAM` section opens with its three instruction lines and then lists two questions
- **THEN** the three instruction lines show as plain text above two cards

#### Scenario: A closing line after the last item

- **WHEN** the `WEBSITE DOWNLOADS` section lists one site and ends with the sentence about the `document_fetch` tool
- **THEN** the site shows as one card and the closing sentence shows as plain text below it

#### Scenario: A short section stays one box

- **WHEN** the admin opens `CLIENT IDENTITY`
- **THEN** its three lines show in one text box, with no cards

#### Scenario: A section with no item

- **WHEN** the admin opens `REQUIRED DOCUMENTS` whose only line is `(none configured)`
- **THEN** the line shows in one text box, with no cards

#### Scenario: Copy is unchanged

- **WHEN** the admin clicks the copy button of the `REQUIRED DOCUMENTS` section that is shown as cards
- **THEN** the clipboard holds the section from its opening border line to its closing border line, as the model received it

#### Scenario: A call recorded before the block was renamed

- **WHEN** the admin opens the `VERIFICATION RESULTS` section of a planner call that was recorded before the block was renamed, and the section lists two checked files
- **THEN** the instruction line shows as plain text and the two files show as two cards, the same as in a `FILE CONTENT VERIFICATION RESULTS` section

#### Scenario: A call stored under the old name of the team section

- **WHEN** an admin opens a planner call recorded before the rename, whose `TEAM QUESTIONS` section opens with its three instruction lines and then lists two questions
- **THEN** the section is shown under the name `TEAM QUESTIONS`, with the three instruction lines as plain text above two cards

### Requirement: The query text is laid out line by line

In the call detail modal, every text of the query SHALL be laid out line by line: the text of a card, the plain text of a section, a section shown in one box, the text outside the sections, and a query without sections. Each line SHALL have its own direction, and SHALL be aligned to the side where its direction starts: a right-to-left line to the right, a left-to-right line to the left. The first letter of a text SHALL NOT set the direction of the lines after it.

The direction of a line SHALL be set by its words:

- A word that holds a Hebrew letter counts as a Hebrew word.
- A word that holds a Latin letter and no Hebrew letter counts as an English word.
- Words inside a bracket piece that holds no Hebrew letter (`[id: ...]`, `[file_id: ...]`, `[#3]`) are not counted.
- The line is right to left when more than 40% of the counted words are Hebrew words. Otherwise it is left to right.
- A line with no counted word takes the direction of the line before it in the same box. When it is the first line, it is right to left.

Inside a line, a piece in the other direction (an id, `status: pending`, a file name, a Hebrew name inside an English line) SHALL read in its own direction as one unit, and SHALL NOT change the order of the words around it. The separators ` | ` and ` — ` are never part of such a piece.

No character of a line SHALL be added, removed or replaced by this layout, and the leading spaces of a line SHALL be kept. The copy buttons SHALL copy the same text as before this change.

#### Scenario: A Hebrew line that starts with a machine value

- **WHEN** a line reads `[draft 1] טיוטה שלא נשלחה ללקוח, נכתבה מחדש.`
- **THEN** the line is right to left and aligned to the right, `[draft 1]` shows at its right end, and the period shows after the last Hebrew word, at the left end of the text

#### Scenario: An English header line above a Hebrew message

- **WHEN** a card of `MESSAGE THREAD - NEW MESSAGES` holds the header line `[#3] 2026-12-04T10:00:00.000Z | via: whatsapp | FROM: client (inbound) [message id: 9f2a]` and below it the text `שלחתי את האישור מהבנק.`
- **THEN** the header line is left to right and aligned to the left, and the message line is right to left and aligned to the right, in the same card

#### Scenario: An English piece inside a Hebrew line

- **WHEN** a line reads `נייר: חוזה רכישה (paper_key: purchase_contract)`
- **THEN** the line is right to left, `paper_key: purchase_contract` reads left to right as one unit inside the parentheses, and the Hebrew words keep their order

#### Scenario: A Hebrew name inside an English line

- **WHEN** a line reads `[document id: 441b1338] אישור יתרות בנק | file just received: [file_id: 7c1d] bank.pdf | result: APPROVED — the document is closed`
- **THEN** the line is left to right, its parts show from left to right in the order they were written, and the words `אישור יתרות בנק` read right to left as one unit between `[document id: 441b1338]` and the first ` | `

#### Scenario: A line with no words

- **WHEN** a Hebrew line is followed by a line that holds only `31.12.2025`
- **THEN** the second line is right to left, like the line before it

#### Scenario: An indented line keeps its indent

- **WHEN** a file line of `FILES` starts with two spaces, `  - [file id: 7c1d] bank.pdf (application/pdf)`
- **THEN** the line is left to right and shows its two leading spaces

#### Scenario: A section in one box

- **WHEN** the admin opens a section that is shown in one text box and one of its lines reads `Client name on file: ישראל ישראלי`
- **THEN** the section still shows in one text box, that line is left to right, and the name `ישראל ישראלי` reads right to left as one unit at the end of the line

#### Scenario: A document row keeps its text

- **WHEN** a row of `REQUIRED DOCUMENTS` reads `[id: 0cb0b2ae-2c8c-4363-818e-f33400830734] אישור יתרת משכנתא ליום 31.12.2025 — בנק הפועלים | status: pending | דרישות הסוג: אישור יתרת הלוואת משכנתא מהבנק או מהגוף המלווה.`
- **THEN** its card shows every character of the row, the brackets and both ` | ` separators included, with no tag or label added; the row is right to left, `[id: 0cb0b2ae-2c8c-4363-818e-f33400830734]` shows at its right end, `status: pending` reads left to right between the two separators, and the period shows after the last Hebrew word

### Requirement: Each titled part of the call detail modal opens and closes

The call detail modal SHALL show each of these parts as its own box with a title row: the provider's raw usage report, the system instruction, the earlier messages of the request, the query, the answer schema, the offered tools, and the answer. A click on the title row SHALL open a closed box and close an open box. The title row SHALL show an arrow that tells whether the box is open, the same way a query section does.

When the modal opens, every box SHALL be closed: the raw usage report, the system instruction, the earlier messages, the query, the answer schema, the offered tools and the answer. Any other box the modal shows with a title row (for example the cache map) SHALL be closed too. Opening the modal on another call SHALL put every box back in this starting state.

A part that the modal does not show today for a call (for example the system instruction of a call that has none) SHALL NOT get a box.

The query SHALL get a box for every call, of one turn or of several turns. The query box SHALL come after the system instruction box, and after the box of the earlier messages when the request has earlier messages.

The content of an open box SHALL be the same as the content the modal shows for that part before this change, including the query sections, their "open all" button and the per-turn layout of the answer. There are two exceptions, both in the answer of a planner call (see "The trace shows tools and calls" in `planner-answer-tools`): turn 1 of a call of several turns shows no query part, and every tool call is a box of its own that is closed until its tool name is clicked.

The title row of the system instruction box SHALL carry a copy button that copies the full system instruction text, whether the box is open or closed. A click on that button SHALL NOT open or close the box.

The token tiles, the call's header fields, the error banner and the "copy details" text SHALL NOT change.

#### Scenario: The modal opens with every part closed

- **WHEN** an admin opens the call modal of a one-turn planner call
- **THEN** the raw usage report, the system instruction, the offered tools, the query and the answer show their title row only

#### Scenario: Opening the system instruction

- **WHEN** the admin clicks the title row of the system instruction
- **THEN** the box opens and shows the system instruction as it is rendered today, and the other boxes do not change

#### Scenario: Closing the query

- **WHEN** the admin clicks the title row of the query
- **THEN** the query box closes and the answer box moves up below it

#### Scenario: Copy the system instruction while closed

- **WHEN** the system instruction box is closed and the admin clicks its copy button
- **THEN** the clipboard holds the full system instruction text and the box stays closed

#### Scenario: Query sections inside the query box

- **WHEN** the query box is open and the query holds sections
- **THEN** the sections, their "open all" button and the copy button of the whole query work as before this change

#### Scenario: A call of several turns

- **WHEN** an admin opens the call modal of a planner run of three turns
- **THEN** the query box and the answer box are both closed; the query box, once opened, shows the prompt, and the answer box, once opened, shows the three turns

#### Scenario: The place of the query box

- **WHEN** an admin opens the call modal of a planner run of three turns that has a system instruction and no earlier messages
- **THEN** the query box is the next box after the system instruction box

#### Scenario: A call with no raw usage report

- **WHEN** the admin opens the raw usage box of a call that stored no raw usage report
- **THEN** the box shows the same "not stored" note the modal shows today

#### Scenario: Opening another call

- **WHEN** the admin opens the system instruction box of one call, closes the modal and opens another call
- **THEN** the system instruction box of the second call is closed

### Requirement: The answer of a call is shown in the text font
When the LLM call modal shows the answer of the model as JSON — the arguments of a tool call, or the JSON answer of a call with no tool calls — the pane SHALL use the same font and the same text size as the query panes of the modal, not a monospaced code font. The JSON text SHALL stay exactly as it is shown today: the same content, indentation and line breaks, laid out left-to-right, with the same copy button copying the same text.

The boxes that show the schema of the tools offered to the model SHALL keep the monospaced code font. The badge with the tool name SHALL keep its monospaced look.

#### Scenario: Tool call with Hebrew values
- **WHEN** an admin opens a planner call whose answer holds `send_whatsapp_text` with a Hebrew `reasoning` and a Hebrew `text`
- **THEN** the arguments pane shows the JSON in the same font and size as the query panes above it, and the Hebrew words are drawn with the app's Hebrew letters

#### Scenario: JSON answer with no tool calls
- **WHEN** an admin opens a call whose answer is a JSON object and holds no tool calls
- **THEN** the answer pane shows the JSON in the same font and size as the query panes

#### Scenario: Layout of the JSON is unchanged
- **WHEN** the arguments pane shows a JSON object with nested fields
- **THEN** each field is on its own line with its indentation, the pane is left-to-right, and the copy button copies the same JSON text as before

#### Scenario: Tool schema keeps the code font
- **WHEN** the admin opens the part of the modal that lists the tools offered to the model
- **THEN** each tool's schema box is shown in the monospaced code font, as before

### Requirement: A planner call record keeps the request body of every turn as sent
Every planner call record SHALL store the request body exactly as it was handed to the provider, one body per model turn, in turn order. A body SHALL be the request's own content only (model, instructions, tools or answer schema, generation settings, messages with their content blocks and prompt-cache marks); it SHALL NOT contain the API key, any transport header, or a timeout setting. When a turn is retried, the body of the attempt that was answered (or of the last attempt, when none was) SHALL be the one stored for that turn. A call that fell back to a backup model SHALL store the bodies sent to the model that the record names. A call of any other stage SHALL store no body. Storing the body SHALL NOT change what is sent, and a failure to store it SHALL NOT fail the call. The stored bodies SHALL be served only by the admin route of this capability; the call list, the call detail answer, "copy details" and an accountant's session SHALL NOT carry them.

#### Scenario: Anthropic planner call with one turn
- **WHEN** a planner call is sent to Anthropic with its query cut into 8 content blocks and three cache marks
- **THEN** the call record holds one body with the system block, the 8 text blocks in order and the three marks exactly where they were sent

#### Scenario: Tool loop with three turns
- **WHEN** a planner call takes three model turns
- **THEN** the call record holds three bodies in order, the second and third including the tool calls and tool results sent back

#### Scenario: No secret
- **WHEN** any body is stored
- **THEN** it holds no API key and no header

#### Scenario: Gemini
- **WHEN** a planner call is sent to Gemini
- **THEN** the stored body is the request given to Gemini

#### Scenario: Another stage
- **WHEN** a file-classification call is recorded
- **THEN** it stores no body

### Requirement: The call detail modal shows the raw request as sent
The call detail modal of a planner call SHALL have a collapsed section labelled "raw request as sent" (Hebrew UI: "הבקשה הגולמית כפי שנשלחה"), placed right under the raw usage section, wherever the modal is opened. Opened, it SHALL show the stored body as formatted JSON in a left-to-right technical font. The body SHALL be loaded only when the section is opened; while it loads the section SHALL say so, and a failed load SHALL show an in-app error line with a retry control. For a call with more than one stored body the section SHALL show a turn picker (turn 1 to N) and SHALL show turn 1 first. The modal of a call of any other stage SHALL NOT show the section. Everything the modal shows today SHALL remain unchanged.

#### Scenario: Anthropic planner call
- **WHEN** the admin opens the section on a planner call sent to Anthropic whose query was cut into 8 blocks with marks on the instructions, on block 7 and on the newest message
- **THEN** the JSON shows the system block with its cache mark, one user message with 8 text blocks in order, the mark on the seventh block and on the last block, and the tools as sent

#### Scenario: OpenAI call
- **WHEN** the admin opens the section on a planner call sent to OpenAI
- **THEN** the JSON shows the body in OpenAI's shape with no cache marks

#### Scenario: Several turns
- **WHEN** the call has three stored bodies and the admin picks turn 3
- **THEN** the body of turn 3 is shown, with its own summary

#### Scenario: Another stage has no section
- **WHEN** the admin opens the modal of a file-extraction call
- **THEN** the modal shows no "raw request as sent" section

#### Scenario: Closed section costs nothing
- **WHEN** the admin opens a call modal and never opens the section
- **THEN** the body is not requested

### Requirement: The raw request section summarizes blocks and cache marks
Above the JSON the section SHALL show a summary of the body shown, in plain words: the provider that received the request, the number of content blocks of the query, and one line per cache mark stating where it sits (the instructions, or the number of the block and the name of the query section that block ends in, or the newest message) and its lifetime. A body with no cache mark SHALL say that no mark was sent. In the JSON, every block that carries a mark SHALL be visibly marked so it can be found without reading the whole body.

#### Scenario: Three marks
- **WHEN** the body carries marks on the instructions (1 hour), on block 7 (1 hour) and on the newest message (5 minutes)
- **THEN** the summary reads 8 blocks and lists the three marks with their places and lifetimes, block 7 named with the query section it ends in, and the three marked blocks stand out in the JSON

#### Scenario: No marks
- **WHEN** the call was sent to OpenAI
- **THEN** the summary says no cache mark was sent

### Requirement: A planner call without a stored body says so
For a planner call recorded before bodies were stored, or whose body could not be stored, the section SHALL show one line, "the raw request was not recorded for this call", and SHALL show no JSON, no summary, no turn picker and no copy button. The system SHALL NOT rebuild a body for such a call.

#### Scenario: Old call
- **WHEN** the admin opens the section on a planner call recorded before this change
- **THEN** the section shows only the line that the raw request was not recorded

### Requirement: The raw request can be copied
The section SHALL have its own "copy" button that copies the formatted JSON body shown (the picked turn), with an in-app confirmation and never a browser-native dialog.

#### Scenario: Copy
- **WHEN** the admin presses the section's copy button on turn 2
- **THEN** the clipboard holds the JSON of turn 2 as shown

### Requirement: The raw request is served to admins only
The route that returns the stored bodies SHALL answer only to an admin session, under the same rule as the call detail route; an accountant's session, a staff viewer's session and the monday embed SHALL get an authorization error. An unknown or malformed call id, and a call of another stage, SHALL get "not found".

#### Scenario: Accountant
- **WHEN** an accountant's session requests the raw request of a call
- **THEN** the request is refused as not authorized

#### Scenario: Unknown call
- **WHEN** an admin requests the raw request of an id that matches no call
- **THEN** the answer is "not found"

### Requirement: A message card of the query shows its files as inner cards
In an open `MESSAGE THREAD - EARLIER MESSAGES` or `MESSAGE THREAD - NEW MESSAGES` section of the call detail modal, a message card whose message lists files SHALL show each file as an inner card, in the same form as the inner cards of the `FILES` section: an inner card starts at a file line (an indented line that starts with `- `) that comes after an attachments heading line of that message, and holds the file line and its content analysis line. The text of the message and the attachments heading lines SHALL be plain text inside the message card. An indented line in the text of the message itself, before any attachments heading, SHALL NOT start an inner card. An inner card SHALL be told apart from its message card by its own border and a background shade that is not the dark background of the message card; two neighbor inner cards of one message SHALL have different background shades, and the pattern SHALL start again in each message card.

The number of cards shown for a message thread section SHALL stay the number of messages; inner file cards SHALL NOT be counted.

A planner call recorded before this change still holds a `FILES` section; it SHALL be shown with the `FILES` cards as before.

#### Scenario: Message with two files
- **WHEN** message `[#5]` of the earlier messages lists two files under its text
- **THEN** the card of message 5 shows the text, the attachments heading, and two inner cards, one per file, each with its content analysis line

#### Scenario: Message with no file
- **WHEN** message `[#3]` has text only
- **THEN** its card shows the text with no inner card

#### Scenario: Indented dash in the client's text
- **WHEN** the client's message text holds a line that starts with two spaces and `- `, and the message has no file
- **THEN** the line is shown as text of the message and no inner card appears

#### Scenario: Card count
- **WHEN** the earlier messages section holds 8 messages and 5 files
- **THEN** the section is counted as 8 cards

#### Scenario: Older recorded call
- **WHEN** a planner call recorded before this change is opened
- **THEN** its `FILES` section shows a card per message with inner cards per file, as before

### Requirement: The adapter steps of a per-file call record that file
The code steps that the call path records around one LLM call (`translate_request`, `restore_answer`, `fallback_model` and `api_key_switch`) SHALL record, as their target, the received file the call reads, when the call reads one received file. The adapter steps of a call that reads no single file SHALL record no target, as today. What each step records in its details SHALL NOT change. Steps recorded before this requirement existed are not rewritten and keep no target.

Such a step is then a step about a received file: its step detail modal SHALL show the document beside the details, as for every other file step.

#### Scenario: Classification call
- **WHEN** the file-classification stage reads "harel.pdf" on a provider whose adapter changes the request and the answer
- **THEN** the `translate_request` step before the call and the `restore_answer` step after it both have "harel.pdf" as their target

#### Scenario: Backup model
- **WHEN** the document-extraction call of "harel.pdf" fails on the primary model and goes to the backup
- **THEN** the `fallback_model` step has "harel.pdf" as its target

#### Scenario: Planner call
- **WHEN** the planner stage runs, with its own `translate_request` step
- **THEN** that step has no target

#### Scenario: Old step
- **WHEN** the admin opens a `translate_request` step of a classification call recorded before this change
- **THEN** the step has no target and its modal shows the details alone

### Requirement: The screen call of a client message records the message
The `injection_detection_llm` call that reads the text of a message the client sent SHALL record that message on the call's record, as the same call on a file records its file. The call on a file SHALL keep recording its file and no message. The call on the answers of the intake form SHALL record neither. The conversation data an admin receives SHALL name the message of each call that recorded one. Calls recorded before this requirement existed are not rewritten and keep no message.

#### Scenario: Text message
- **WHEN** a client sends a WhatsApp text and the screen's LLM call runs on it
- **THEN** the call's record names that message

#### Scenario: Screen after a provider outage
- **WHEN** a message waited because the screen's provider was held, and the recovery screens it later
- **THEN** the call's record names that message

#### Scenario: File
- **WHEN** the screen's LLM call reads the file "harel.pdf"
- **THEN** the call's record names the file and no message

#### Scenario: Old call
- **WHEN** an admin opens a conversation whose screen calls were recorded before this change
- **THEN** those calls name no message

### Requirement: The code steps of a planner run record the run
Every code step written while a planner run executes SHALL record the id of that run. The id SHALL be the id the run's `planner` call and the run's draft already carry. This covers the `validate_tool_calls` step and the `validate_message` step of every turn, every tool-call step (accepted or refused), every state change the run wrote (for example `document.collected`, `document.claimed`, `document.retired`, `goal.completed`), the steps of an email the run started (for example the team question email), and the `conclude` step. A step written outside a planner run SHALL record no run: the screen of a message, the reading of a received file before a run, the sending of a scheduled message, and every action of an admin or an accountant.

What each step records in its details SHALL NOT change, and the step detail modal SHALL NOT change. Which calls record a run SHALL NOT change: the `planner` calls only, as today. Steps recorded before this requirement existed are not rewritten and keep no run.

#### Scenario: Collect run
- **WHEN** a run ties a file, marks a document collected and schedules a message
- **THEN** its `validate_message`, `tie_file`, `mark_collected`, `document.collected`, `send_whatsapp_text` and `conclude` steps all record the same run id as the run's `planner` call

#### Scenario: Team question
- **WHEN** a run asks the team a question and the email to the team member is sent while the run goes on
- **THEN** the `ask_team` step and the email's step record that run

#### Scenario: Message sent later
- **WHEN** the message a run scheduled is sent ten minutes after the run ended
- **THEN** the `wa.text_sent` step records no run

#### Scenario: Screen before the run
- **WHEN** a client message is screened and the planner runs after it
- **THEN** the `injection_detection_regex` and `validate_injection_scan` steps record no run

#### Scenario: Cost screens
- **WHEN** a run reads a file's content during a tie
- **THEN** the `file_content_extraction` call records no run, and the cost of the run's draft is the same as before this change

#### Scenario: Old step
- **WHEN** an admin opens a `conclude` step recorded before this change
- **THEN** the step has no run

### Requirement: The adapter steps record their LLM call
Each code step that the call path records around one LLM call SHALL record the id of the LLM call it belongs to:
- a `translate_request` step and a `restore_answer` step record the call whose request and answer they describe;
- an `api_key_switch` step records the call during which the key changed;
- a `fallback_model` step records the call that the backup model served.

A planner call of several turns is one call: its adapter steps record that one call. The id a step records SHALL be the id of the call's record, so the conversation data an admin receives can match the two. What each step records in its details and as its target SHALL NOT change. A call that records no steps today (a provider whose adapter changes nothing, the evals harness, a call with no client) SHALL record none. Steps recorded before this requirement existed are not rewritten and keep no call.

#### Scenario: Injection screen on a provider that translates
- **WHEN** the injection screen of a message runs on a provider whose adapter changes the request and the answer
- **THEN** the `translate_request` step recorded before the call and the `restore_answer` step recorded after it both record the id of that call's record

#### Scenario: Backup after a failed primary
- **WHEN** a call fails on the primary model and the backup model answers
- **THEN** the `translate_request` step of the primary records the failed primary call, and the `fallback_model` step and the backup's own adapter steps record the backup call

#### Scenario: Primary provider held
- **WHEN** the primary's provider is under an outage hold, so the request goes straight to the backup
- **THEN** the `fallback_model` step records the backup call

#### Scenario: Planner call of two turns
- **WHEN** a planner call takes two turns
- **THEN** its `translate_request` step and its `restore_answer` step record the one planner call

#### Scenario: Old step
- **WHEN** an admin opens a `restore_answer` step recorded before this change
- **THEN** the step has no call

### Requirement: The check of the calls is the first row of a planner turn
The conversation trace SHALL show the `validate_tool_calls` row of a planner turn (see `code-gates`) as a check row of its own: the shield icon, the name `validate_tool_calls`, and its result. In the block of the planner run it SHALL be the first row of its turn, before every tool-call row of that turn, and the line that names the turn SHALL come before it. When the check failed, the row SHALL show the reason (which call, and what is wrong with it) and SHALL count as a failed row. A click on the row SHALL open the step details, as for every check row. A turn recorded before this change has no such row and SHALL be shown as it was recorded.

#### Scenario: A turn with one call
- **WHEN** turn 1 of a planner run called `set_required` and the call names an offered tool with parameters in the right form
- **THEN** the rows of turn 1 are, in this order: `validate_tool_calls` with result true, then the `set_required` row

#### Scenario: A call to a tool that does not exist
- **WHEN** turn 1 of a run called a tool name that is not offered
- **THEN** the `validate_tool_calls` row of turn 1 has result false and names that tool, it is marked as failed, and the turn has no tool-call row for that call

#### Scenario: An older turn
- **WHEN** an admin opens a planner run recorded before this change
- **THEN** its turns show no `validate_tool_calls` row and no row is missing or moved

### Requirement: The validate_message row of a turn is shown only when it says something new
The `validate_message` row of a planner turn SHALL stay stored for every turn, with its full list of checks, and its step link SHALL keep opening it. The conversation trace SHALL show the row only when at least one of its checks is shown by no other row of the same turn. A check counts as shown by another row in these two cases only: a `tool_calls` check that passed, or any `tool_calls` check when the turn has a `validate_tool_calls` row; and a `business_rules` check when the turn has at least one tool-call row. Every other check (for example `ending` and `message_judge`) keeps the row in the trace. This rule SHALL hold in the workspace trace and in the admin conversation viewer, with the grouped view on or off.

A `validate_message` row that is shown SHALL be the last row of its turn, after the tool-call rows of that turn, and SHALL show, after its result, the keys of the checks that keep it in the trace, in the order of its list.

#### Scenario: A turn that only repeats a refusal
- **WHEN** turn 1 of a run called `set_required`, the code refused the call, and the `validate_message` row of turn 1 lists `tool_calls` passed and one failed `business_rules` check
- **THEN** the trace shows the `validate_tool_calls` row and the refused `set_required` row, and does not show the `validate_message` row of turn 1

#### Scenario: The turn that ends the run
- **WHEN** the last turn of a run called `send_whatsapp_text` and the run ended
- **THEN** the `validate_message` row of that turn is shown after the `send_whatsapp_text` row, and after its result it says `ending`

#### Scenario: The judge read the message
- **WHEN** the message judge ran in a turn and the `validate_message` row of that turn lists `message_judge`
- **THEN** the row is shown and says `message_judge` after its result

#### Scenario: A run that ended with no ending tool
- **WHEN** a run reached its step limit and its last `validate_message` row lists a failed `ending` check
- **THEN** that row is shown, with result false and the key `ending`

#### Scenario: A failed check of the calls in an older turn
- **WHEN** a turn recorded before this change has no `validate_tool_calls` row and its `validate_message` row lists `tool_calls` failed
- **THEN** the `validate_message` row is shown

#### Scenario: The link of a row that is not shown
- **WHEN** an admin opens the step link of a `validate_message` row that the trace does not show
- **THEN** the step details open with the full list of its checks

### Requirement: A refused tool call is a failed row
A tool-call row whose call the code refused SHALL show a red "refused" mark after the tool name, then the reason without the word "refused" before it, and SHALL count as a failed row: it gets the mark of a failed row, and the block that holds it shows its failure mark. The mark SHALL have a Hebrew explanation on hover. A tool-call row whose call ran SHALL show no such mark.

#### Scenario: A refused call in a run block
- **WHEN** a planner run holds a `set_required` call that the code refused, and the `validate_message` row of that turn is not shown
- **THEN** the `set_required` row shows the red "refused" mark and the reason, and the top of the run block shows that a step failed

#### Scenario: A call that ran
- **WHEN** a `tie_file` call ran and tied the file
- **THEN** its row shows no "refused" mark

### Requirement: A tool-call step records the call as the model sent it
Every tool-call step, of a call that ran or of a call that was refused, on both agent types, SHALL hold the parameters of the call exactly as the model sent them: the same names and the same values, before code reads, renames or completes them. A call whose parameters do not fit the tool SHALL hold them as sent too. The facts the step records today (the names of documents and files, the outcome, the result text) SHALL stay as they are.

#### Scenario: A refused call
- **WHEN** the model calls `decide_if_document_type_is_required` with `document_id`, `resolution: required`, `evidence_message_id`, `evidence_quote` and an empty `proven_by_file_id`, and the code refuses the call
- **THEN** the step holds those five parameters with the values the model sent, beside the document name, the refusal and the result text

#### Scenario: A call that ran
- **WHEN** the model calls `attach_received_file_to_required_document` with `file_id` and `document_id` and the file is tied
- **THEN** the step holds the two parameters as sent, beside the file name, the document name and the outcome

#### Scenario: Parameters that do not fit the tool
- **WHEN** the model calls a tool that is offered with a parameter of the wrong form
- **THEN** the step of the refused call holds the parameters as the model sent them

### Requirement: A refused tool-call step names the check that refused it
A tool-call step whose call was refused by one code check of the list of code checks SHALL hold the id of that check. A step whose refusal text no check of that list wrote SHALL hold no check id.

#### Scenario: Required with no item
- **WHEN** the model marks a document type as required and adds no item in the same turn
- **THEN** the refused step holds the check id `instances_at_least_one`

#### Scenario: Refused by the message judge
- **WHEN** the message judge refuses a message the model wrote
- **THEN** the step of the message call holds the check id `message_passes_judge`

#### Scenario: A text no check wrote
- **WHEN** a step is refused with a text that no check of the list wrote
- **THEN** the step holds no check id

### Requirement: The modal of a tool-call step shows the call, the answer and the refusal
The modal of a tool-call step SHALL show these parts, in this order, each under a Hebrew title:

1. For a refused call only: a red box that says in Hebrew why the call was refused.
2. What the model sent: the name of the tool as the model called it and the parameters as sent, with a button that copies both.
3. What the tool answered: the exact text the model received back for this call. For a refused call this is the refusal text, and the part is marked red.
4. What the step recorded: the rows of the step, without the tool name, the parameters as sent, the result text and the refusal, which the parts above show.

The raw JSON of the step SHALL stay below them, unchanged.

A refused step SHALL show a red "refused" mark beside its title, the same mark as its row in the trace. The red box SHALL show the Hebrew name of the check that refused the call, the Hebrew line that says what the check requires, and the name of the document or file the call was about when the step has one. For an admin the name of the check SHALL link to the check on the code checks tab of the agent type. When the step holds no check id, the red box SHALL show a fixed Hebrew line that says the code refused the call and that the exact reason is in the answer of the tool, and the name of the document or file. On a refused tool-call step the grey reason line under the title and the refusal row SHALL NOT show: outside the raw JSON, the refusal text SHALL show once, in the answer of the tool.

A file tie that the checks refused SHALL count as a refused call here and on its row of the trace.

A step that holds no parameters as sent (a step stored before this requirement) SHALL show no "what the model sent" part. A step of a call that ran SHALL show no red mark and no red box.

#### Scenario: A refused call with a known check
- **WHEN** an admin opens the step of a `decide_if_document_type_is_required` call that `instances_at_least_one` refused for the row "bank balance at 31.12.2025"
- **THEN** the title has the red "refused" mark, and the red box shows the Hebrew name of the check, its Hebrew line (a required type needs at least one concrete item) and the document name; below it the modal shows the tool name with the five parameters the model sent, then the refusal text the model received back, once

#### Scenario: A call that ran
- **WHEN** an admin opens the step of a file that was tied
- **THEN** the modal shows no red mark and no red box, then the parameters as sent, the text the model received back and the rows of the step

#### Scenario: Refused with no check id
- **WHEN** an admin opens a refused step that holds no check id
- **THEN** the title has the red mark, the red box shows the fixed Hebrew line with no check name and no link, and the answer of the tool shows the refusal text

#### Scenario: A step stored before
- **WHEN** an admin opens a refused `set_required` step stored before this requirement
- **THEN** the title has the red mark, the red box shows the fixed Hebrew line and the document name, there is no "what the model sent" part, the answer of the tool shows the refusal text, and the other rows of the step show as before

#### Scenario: Copy the call
- **WHEN** the admin presses the copy button of "what the model sent"
- **THEN** the clipboard holds the tool name and its parameters as JSON

### Requirement: A view picker chooses the trace rows of the conversation
The trace toolbar of the workspace conversation tab SHALL show one dropdown, the view picker, in place of the three checkboxes "קריאות LLM", "קריאות מתכנן" and "שלבי קוד". The picker SHALL hold four options, in this order, and exactly one of them is chosen at a time:

| Option | Hebrew label | Trace rows shown |
| --- | --- | --- |
| none | "ללא" | No trace row: the messages only |
| Planner | "קריאות מתכנן" | The LLM call rows whose stage is `planner`, and no other call row and no code step row |
| all LLM calls | "כל קריאות ה-LLM" | Every LLM call row, and no code step row |
| code stages | "שלבי קוד" | Every LLM call row and every code step row |

Each option after "ללא" adds rows to the option before it and removes none. The closed picker SHALL show the label of the chosen option. A row shown through any option SHALL look and behave exactly as it does today: the same chip, the same modal, the error chip of a failed call, the cost pill while the costs checkbox is on. The picker SHALL NOT change the message bubbles, the message count or the "copy conversation" text.

The picker SHALL offer an option only to a viewer who may see its rows. "קריאות מתכנן" and "כל קריאות ה-LLM" SHALL be offered only to a viewer who holds `see.llm_calls`. "שלבי קוד" SHALL be offered only to a viewer who holds `see.code_steps`; for a viewer who holds `see.code_steps` and not `see.llm_calls` it SHALL show the code step rows and no call row. A viewer who holds neither permission SHALL see no picker.

The picker SHALL be on "ללא" the first time an admin opens the trace in a browser, and the chosen option SHALL be remembered per browser. A browser that stored positions of the three earlier checkboxes and no choice of the picker SHALL start on the option that shows the most of what those checkboxes showed: "שלבי קוד" when the code steps checkbox was on, else "כל קריאות ה-LLM" when the LLM calls checkbox was on, else "קריאות מתכנן" when the planner calls checkbox was on, else "ללא". A remembered option that the picker does not offer to the viewer SHALL count as "ללא".

#### Scenario: Only the planner calls
- **WHEN** a client's turn produced one `Planner` call and six `Extract Document` calls, and the admin chooses "קריאות מתכנן"
- **THEN** the trace shows the `Planner` row with its cost pill, none of the six `Extract Document` rows and no code step row

#### Scenario: All LLM calls
- **WHEN** the admin chooses "כל קריאות ה-LLM"
- **THEN** the `Planner` row and the six `Extract Document` rows all show, each once, and no code step row shows

#### Scenario: Code stages
- **WHEN** an admin who holds `see.llm_calls` and `see.code_steps` chooses "שלבי קוד"
- **THEN** every call row and every code step row shows, including the `verify_extraction` row of a file

#### Scenario: None
- **WHEN** the admin chooses "ללא"
- **THEN** no call row, no code step row and no discarded draft shows, and the picker is still shown in the toolbar

#### Scenario: Failed planner call
- **WHEN** "קריאות מתכנן" is chosen and a `planner` call ended in an error
- **THEN** its row shows with the error chip

#### Scenario: Viewer without the code steps permission
- **WHEN** a limited admin who holds `see.llm_calls` and not `see.code_steps` opens the picker
- **THEN** it offers "ללא", "קריאות מתכנן" and "כל קריאות ה-LLM", and no "שלבי קוד"

#### Scenario: Viewer without the LLM calls permission
- **WHEN** a limited admin who holds `see.code_steps` and not `see.llm_calls` chooses "שלבי קוד"
- **THEN** the picker offers "ללא" and "שלבי קוד" only, and the trace shows the code step rows and no call row

#### Scenario: Remembered choice
- **WHEN** the admin chooses "קריאות מתכנן", reloads the page and reopens a client's conversation tab
- **THEN** the picker is on "קריאות מתכנן" and only `Planner` call rows show

#### Scenario: First time
- **WHEN** an admin opens the trace in a browser that never stored a choice of the picker or a position of the earlier checkboxes
- **THEN** the picker is shown and is on "ללא"

#### Scenario: Earlier checkboxes kept
- **WHEN** an admin had the LLM calls checkbox and the code steps checkbox on before this change, and opens the trace after it
- **THEN** the picker is on "שלבי קוד"

#### Scenario: Remembered option that is no longer offered
- **WHEN** a browser remembers "שלבי קוד" and the viewer no longer holds `see.code_steps`
- **THEN** the picker is on "ללא" and no trace row shows

### Requirement: The view picker is shown to admins only
The view picker SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab. An accountant's session, and a staff member's session of an accountant, SHALL never see the picker, any of its options, or any row it shows, and the server SHALL keep refusing the trace of a conversation to a session that is not an admin's.

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no view picker, no costs checkbox, no call row, no code step row and no block are shown

#### Scenario: Staff member with a stored choice
- **WHEN** a staff member of an accountant opens a conversation in a browser where an admin earlier chose "שלבי קוד"
- **THEN** no picker and no trace row are shown, and no request for the trace of the conversation succeeds

### Requirement: Toggle names in other specs refer to the options of the view picker
Requirements and scenarios of this and of other capabilities that name the earlier trace checkboxes SHALL be read in terms of the view picker:

- "the **LLM calls** toggle is on" means: the picker is on "כל קריאות ה-LLM", or on "שלבי קוד" for a viewer who holds `see.llm_calls`.
- "the **planner calls** toggle is on" with the LLM calls toggle off means: the picker is on "קריאות מתכנן".
- "the **code steps** toggle is on" means: the picker is on "שלבי קוד".
- "the code steps toggle is on and the LLM calls toggle is off" means: the picker is on "שלבי קוד" for a viewer who holds `see.code_steps` and not `see.llm_calls`. No other viewer can reach this state.
- "the LLM calls toggle and the planner calls toggle are both off" with the code steps toggle off means: the picker is on "ללא".

#### Scenario: Discarded draft with the planner calls
- **WHEN** a run wrote a draft that a re-plan discarded, and the admin chooses "קריאות מתכנן"
- **THEN** the discarded draft shows as a grey bubble and the `Planner` call that wrote it shows as a call row, as the requirement "Discarded drafts are shown with the LLM calls" says for the planner calls toggle

#### Scenario: Chips of a cut file
- **WHEN** a requirement of another capability says that the chips of the cut-out parts show "when the admin's code-steps toggle is on", and the admin chooses "שלבי קוד"
- **THEN** the `validate_file_split` row shows its chips

### Requirement: A costs checkbox beside the view picker shows and hides the pills
The trace toolbar of the workspace conversation tab SHALL show a checkbox of its own, labelled "עלויות", beside the view picker. It SHALL NOT be an option of the picker. It SHALL be shown whenever the picker is shown to a viewer who holds `see.llm_calls`, whatever option the picker is on, the option "ללא" included. A viewer who does not hold `see.llm_calls` sees no call row and SHALL see no costs checkbox.

When the costs checkbox is off, no call row shows a cost pill; the cost SHALL still appear in the chip's hover text. The costs checkbox SHALL be on the first time an admin opens the trace in a browser, and its last position SHALL be remembered per browser, under the same stored choice as before this change.

#### Scenario: Hide the costs
- **WHEN** the admin turns the costs checkbox off
- **THEN** every cost pill disappears and the call chips stay, with the cost still in each chip's hover text

#### Scenario: Shown with no call rows
- **WHEN** the picker is on "ללא"
- **THEN** the costs checkbox is shown beside the picker, and no call row and no pill are shown

#### Scenario: Planner calls alone
- **WHEN** the picker is on "קריאות מתכנן"
- **THEN** the costs checkbox shows and hides the pills of the `Planner` rows

#### Scenario: Remembered position
- **WHEN** the admin turns the costs checkbox off, reloads the page and reopens a client's conversation tab with the picker on "כל קריאות ה-LLM"
- **THEN** the costs checkbox is still off and no pills are shown

#### Scenario: First time on
- **WHEN** an admin opens the trace in a browser that never stored a costs choice and chooses "כל קריאות ה-LLM"
- **THEN** the costs checkbox is on and the pills are shown

#### Scenario: Viewer without the LLM calls permission
- **WHEN** a limited admin who holds `see.code_steps` and not `see.llm_calls` opens a conversation
- **THEN** the picker is shown and the costs checkbox is not
