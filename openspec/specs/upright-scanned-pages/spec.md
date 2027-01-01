# upright-scanned-pages Specification

## Purpose
How the system handles a scanned PDF whose pages are on their side or upside down: a model stage of its own names those pages, code turns them upright before the file is split and classified, the file as it was received is kept, and the trace shows the turn, so every later stage reads upright pages.

## Requirements

### Requirement: The page orientation stage runs only for scanned PDFs that passed the injection screen
The system SHALL have a model stage, `page_orientation`, whose one job is to say which pages of a file are not upright. The stage SHALL run after the file injection screen and before the file splitting stage. It SHALL run only for a PDF file that the screen did not block, that is within the size limit of content analysis, that code can open, and in which code finds no text layer. It SHALL run for such a file whatever its number of pages, also one page. An image, a spreadsheet, a PDF with a text layer, a file the screen blocked, a file that is not analyzable, a part cut out of another file, and a file that was already turned SHALL NOT reach the stage, and no model call SHALL be made for them by this stage. The page count SHALL be read by code, not by the model.

#### Scenario: A scanned PDF of several pages
- **WHEN** a client sends a five-page scanned PDF that passed the injection screen
- **THEN** the stage asks the model which pages are not upright, before the file splitting stage runs

#### Scenario: A one-page scanned PDF
- **WHEN** a client sends a one-page scanned PDF that passed the injection screen
- **THEN** the stage asks the model whether the page is upright

#### Scenario: A PDF with a text layer
- **WHEN** a client sends a PDF in which code finds a text layer
- **THEN** the stage is skipped with no model call, and the file continues as before this change

#### Scenario: An image file
- **WHEN** a client sends a JPEG photo
- **THEN** the stage is skipped with no model call, and the file continues as before this change

#### Scenario: A blocked file
- **WHEN** the injection screen blocks a scanned PDF
- **THEN** the file is quarantined as today and the stage does not run

### Requirement: The stage names the pages that are not upright
The answer of the stage SHALL be a list of the pages whose text is not upright. Each entry SHALL give the page number and the side of the page, as the page is shown, where the top of the text is: `left`, `right`, or `bottom` (the text is upside down). A page that is not in the list is upright. The direction is given per page, so a file whose pages face different ways is described page by page. The answer SHALL carry nothing else.

#### Scenario: All pages upright
- **WHEN** the stage reads a five-page scanned PDF whose text is upright on every page
- **THEN** its answer is an empty list

#### Scenario: Every page on its side
- **WHEN** the stage reads a five-page scanned PDF in which the top of the text is at the left side of every page
- **THEN** its answer lists the pages 1 to 5, each with `left`

#### Scenario: One page upside down
- **WHEN** the stage reads a four-page scanned PDF in which only page 3 is upside down
- **THEN** its answer lists page 3 alone, with `bottom`

### Requirement: Code checks the answer of the stage before it is used
The answer of the stage SHALL be checked by a code check of its own, `validate_page_orientation`, before anything uses it. The check SHALL have two checks, each with its own stable id: `turned_pages_inside_file` (every page number is a page of the file) and `turned_pages_listed_once` (no page appears more than once). The check SHALL write one step row on the file, with its result, the page count, the listed pages and the list of checks that ran. When a check fails, no page SHALL be turned.

#### Scenario: An accepted answer
- **WHEN** the answer for a five-page file lists pages 1 to 5 with `left`
- **THEN** the step row of the check records `result: true` and both checks as passed

#### Scenario: A page outside the file
- **WHEN** the answer for a five-page file lists page 7
- **THEN** the step row records `result: false` with the failed check `turned_pages_inside_file`, and no page is turned

#### Scenario: A page listed twice
- **WHEN** the answer lists page 2 once with `left` and once with `right`
- **THEN** the step row records `result: false` with the failed check `turned_pages_listed_once`, and no page is turned

### Requirement: Code turns the named pages upright before the file is split and classified
When the check accepts an answer whose list is not empty, the system SHALL turn each listed page so that the top of its text is at the top of the page: a quarter turn clockwise for `left`, a quarter turn counter-clockwise for `right`, and a half turn for `bottom`. Pages that are not listed SHALL stay as they are. The turn SHALL happen before the file splitting stage and before the file classification, so both read the turned pages, and a part cut out of the file SHALL hold the turned pages. The turn SHALL change only the direction in which the pages are shown: the content of the pages SHALL stay as it was received, with no loss of quality.

#### Scenario: Every page on its side
- **WHEN** the accepted answer for a five-page scan lists every page with `left`
- **THEN** every page is turned a quarter turn clockwise, and the file splitting stage, the file classification and the document check receive upright pages

#### Scenario: Only some pages are turned
- **WHEN** the accepted answer lists page 3 alone, with `bottom`
- **THEN** page 3 is turned a half turn and every other page stays as it is

#### Scenario: A turned file that is then cut into parts
- **WHEN** a nine-page scan with every page on its side is turned, and the file splitting stage then cuts it into three documents
- **THEN** each of the three parts holds upright pages

### Requirement: The upright file is the file the system uses, and the received file is kept
After a turn, every reader of the file SHALL get the upright copy: the file splitting stage, the file classification, the document check, the file viewers of the accountant and of the admin, the downloads, and every later model call that reads the file. The file as it was received SHALL be kept in storage, and the system SHALL record where it is. The system SHALL NOT delete the received file because of a turn.

#### Scenario: The accountant opens a turned file
- **WHEN** the accountant opens, in the documents tab, a file whose pages were turned
- **THEN** the viewer shows the pages upright

#### Scenario: The received file after a turn
- **WHEN** a file was turned
- **THEN** the bytes the client sent are still in storage, and the row of the file says where

### Requirement: A file is turned at most once
A file that was turned once SHALL NOT be sent to the stage again and SHALL NOT be turned again, also when the file is processed again (for example after a model provider was down).

#### Scenario: A file processed a second time
- **WHEN** a file that was already turned is processed again
- **THEN** the stage is skipped with no model call, and the file keeps its upright copy

### Requirement: A failure of the stage leaves the file as it was received
When the model call of the stage fails, its answer does not match the answer form, the check rejects the answer, or the turn itself fails (for example the upright copy cannot be stored), the file SHALL stay exactly as it was received and its handling SHALL continue as before this change, with the file splitting stage and the file classification. A failure of the stage SHALL NOT mark the file as failed and SHALL NOT quarantine it. When the model provider is held by an outage, the file SHALL wait, as it does at every other model step of a file.

#### Scenario: The model call fails
- **WHEN** the model call of the stage throws an error
- **THEN** the file stays as received and continues to the file splitting stage

#### Scenario: The upright copy cannot be stored
- **WHEN** the accepted answer lists turned pages and storing the upright copy fails
- **THEN** the file stays as received, it continues to the file splitting stage, and the conversation continues

#### Scenario: The provider is held
- **WHEN** the model provider of the stage is held by an outage
- **THEN** the file stays pending and marked held, and the stage runs when the analysis runs again

### Requirement: The trace shows the turn as a step of the file
Every attempt to turn pages SHALL be recorded as one code step of the file, shown to a viewer who may see code steps, in the block of that file, after the step of the stage's check. The step SHALL say which pages were turned and which way. When the turn did not happen, the step SHALL say so and give the reason. A file with no turned page SHALL get no such step. The model call of the stage and the step of its check SHALL be rows of the same block, like the rows of every other stage of a file.

#### Scenario: A turned file in the trace
- **WHEN** an admin with the code steps permission opens the conversation of a client whose 5-page scan was turned a quarter turn clockwise
- **THEN** the block of that file shows the call of the stage, the step of its check, and then one step that says pages 1 to 5 were turned a quarter turn clockwise

#### Scenario: A failed turn in the trace
- **WHEN** the turn of a file failed because the upright copy could not be stored
- **THEN** the block of that file shows one step that says the pages were not turned, with the reason

#### Scenario: An upright file
- **WHEN** the accepted answer for a scanned PDF is an empty list
- **THEN** the block of that file shows the call of the stage and the step of its check, and no turn step

### Requirement: The stage has its own model setting
The stage SHALL have the same model settings as every other stage: one primary model per agent type and an optional backup model of a different provider, shown and edited on the models tab of the agent type screen.

#### Scenario: A model per agent type
- **WHEN** an admin sets a model for `page_orientation` on the models tab of the declaration of capital
- **THEN** a `page_orientation` call of a capital declaration client runs on that model
