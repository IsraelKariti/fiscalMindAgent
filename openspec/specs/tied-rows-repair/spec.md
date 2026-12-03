# tied-rows-repair Specification

## Purpose
The admin's one-press repair for checklist rows that have a file attached but were never checked: which rows it takes, how it checks them, what it must never do (no planner run, no client message), and how the admin and the trace see what it did.

## Requirements

### Requirement: An admin can check the attached files that were never checked
The platform settings page SHALL offer an admin a "check unchecked attached files" action that covers every agent in one press. Only an admin SHALL see the action, and the requests behind it SHALL be refused as admin-only for anyone else. Before it starts, the action SHALL show how many rows of how many clients it will check and SHALL ask for a confirmation inside the app (never a browser dialog). The run SHALL continue in the background after the confirmation, so the admin may leave the page.

#### Scenario: Admin opens the settings page
- **WHEN** an admin opens the platform settings page and 31 rows of 9 clients are candidates
- **THEN** the action shows 31 rows of 9 clients and a start button

#### Scenario: Nothing to repair
- **WHEN** an admin opens the page and no row is a candidate
- **THEN** the action says there is nothing to check and the start button is disabled

#### Scenario: Not an admin
- **WHEN** an accountant or a staff viewer calls the request that starts the repair
- **THEN** the request is refused as admin-only and no row changes

#### Scenario: Admin confirms
- **WHEN** the admin presses start and confirms in the in-app modal
- **THEN** the repair starts, the page shows it as running, and the page keeps showing the progress when it is reopened later

### Requirement: Which rows the repair takes
A row SHALL be a candidate only when all of these hold: its status is `pending`; it has no check result at all; at least one file is attached to it whose analysis finished, which is readable and not suspected, and whose type and size the check can read; and its client is not deleted and its declaration is still open. A row whose last check rejected its file, a row the accountant reopened after a check, a `not_required`, `retired`, `stated`, `claimed`, `unresolved` or `approved` row, and a row whose only attached files are unanalysed, unreadable, suspected, or the uncut original of a split PDF SHALL NOT be touched. A row that an interrupted repair left `collected` with no check result and an attached analysed file SHALL also be a candidate, so a second press finishes the work. Paused clients and test clients SHALL be included, because the repair sends nothing.

#### Scenario: Row left behind by the old tie
- **WHEN** a row is `pending`, has never been checked, and has one analysed readable file attached
- **THEN** the repair checks it

#### Scenario: Row already rejected
- **WHEN** a row is `pending` and its last check rejected the attached file
- **THEN** the repair does not touch it

#### Scenario: Row the accountant reopened
- **WHEN** the accountant reopened an approved row, so it is `pending` and still carries its earlier check result
- **THEN** the repair does not touch it

#### Scenario: File that is not evidence
- **WHEN** a `pending` unchecked row has only a file whose analysis did not finish, or an unreadable or suspected file
- **THEN** the repair does not touch it

#### Scenario: Deleted client
- **WHEN** a candidate-looking row belongs to a deleted client
- **THEN** the repair does not touch it

#### Scenario: Paused client
- **WHEN** a candidate row belongs to a client whose conversation is paused
- **THEN** the repair checks it

### Requirement: The repair runs the normal document check
For each candidate row the repair SHALL mark the row collected and run the same document check a planner tie runs, with the same rules, the same model stage and the same recorded check step. When several files are attached to one row, the newest SHALL be checked first and the others after it, and the first file that passes SHALL approve the row. A row whose file passes SHALL become `approved`. A row with no passing file SHALL reopen as `pending` carrying the failure reasons, and that failure SHALL count as one failed attempt like any other. A row whose check could not run (an error, or a file the check cannot read) SHALL NOT stay `collected` without a result unless the normal check itself hands it to the accountant; otherwise it SHALL return to `pending` unchecked, so a later press can try again. The repair SHALL work on one client at a time and SHALL NOT run while a planner run of that client is in progress.

#### Scenario: Good file
- **WHEN** the repair checks a row whose attached pension report passes every check
- **THEN** the row is `approved` with its check result, and it leaves the "Required" tab

#### Scenario: Bad file
- **WHEN** the repair checks a row whose attached bank certificate has the wrong as-of date
- **THEN** the row is `pending` again with that reason, and a later planner tie of the same file is answered with that rejection instead of a new check

#### Scenario: Two files on one row
- **WHEN** a candidate row has an older file that fails and a newer file that passes
- **THEN** the newer file is checked first and the row is approved

#### Scenario: Check throws an error
- **WHEN** the check of one row throws an error
- **THEN** that row is `pending` and unchecked again, it is counted as failed, and the repair goes on to the next row

### Requirement: The repair sends nothing and starts no planner run
The repair SHALL NOT start, schedule, resume or change any planner run, and SHALL NOT create, change or send any message to a client. It SHALL NOT send an email to an accountant, with one exception: the problem notice the normal check already sends when it hands a document to the accountant (for example, when it finds attack text in a file). The verdicts SHALL only be recorded; each client's next ordinary planner run SHALL see the new row states. The repair SHALL NOT change what the workspace shows about the conversation's activity: no "processing" state, and a failed-draft notice stays as it is. The repair SHALL sync the documents-status column on monday for each client it changed, as any status change does. The repair SHALL NOT close a declaration, even when its checks settle the last open row of a client.

#### Scenario: Rows approved for a waiting client
- **WHEN** the repair approves four rows of a client who is waiting for a reply
- **THEN** no planner run starts, no message is drafted or sent, and the client's scheduled message, if any, is unchanged

#### Scenario: Last open row approved
- **WHEN** the repair approves the last open row of a client
- **THEN** the declaration stays open and no closing message is sent; the client's next planner run closes it as usual

#### Scenario: Client with a failed-draft notice
- **WHEN** the repair checks rows of a client whose workspace shows a failed-draft notice with a retry button
- **THEN** the notice and the button are still shown after the repair, and the workspace never shows "processing" because of the repair

#### Scenario: Client with a monday status column
- **WHEN** the repair changes rows of a client whose board mirrors the documents status
- **THEN** the column shows the status that matches the new row states

### Requirement: The repair respects the platform guards
The repair SHALL refuse to start while the platform kill switch is on. When the model provider of the check becomes held during the run, the repair SHALL stop at once, SHALL leave every unchecked row `pending`, SHALL NOT mark any client as held for the outage, and SHALL report that it stopped because of the provider. Only one repair SHALL run at a time: a second start while one is running SHALL be refused. A repair that stopped without finishing (a restart of the app) SHALL be shown as stopped after a short time without progress, and the action SHALL then be available again.

#### Scenario: Kill switch on
- **WHEN** an admin starts the repair while the kill switch is on
- **THEN** the start is refused with that reason and no row changes

#### Scenario: Provider outage in the middle
- **WHEN** the provider is held after 10 of 31 rows are checked
- **THEN** the repair stops, the 10 results stay, the other 21 rows are `pending` and unchecked, no client is marked as held, and the summary says the provider stopped the run

#### Scenario: Second press while running
- **WHEN** an admin presses start while a repair is running
- **THEN** the second start is refused and the running repair continues

#### Scenario: App restarts during the run
- **WHEN** the app restarts while the repair is running
- **THEN** after a short time the page shows the repair as stopped with the counts so far, and a new press checks the rows that are left

### Requirement: The admin sees progress and a summary
While the repair runs, the action SHALL show how many rows were handled out of the total. When it ends, the action SHALL show how many clients were touched and how many rows were approved, reopened with reasons, handed to the accountant, and failed or skipped, with the time it finished and the admin who started it. The last summary SHALL stay visible on the page until the next run. A second press after a finished run SHALL find only rows that are still candidates.

#### Scenario: Run finishes
- **WHEN** a repair of 31 rows ends with 24 approved, 5 reopened and 2 failed
- **THEN** the page shows 9 clients, 24 approved, 5 reopened, 2 failed, the finish time and the admin's name

#### Scenario: Second press after a full run
- **WHEN** an admin opens the page after a repair that checked every candidate
- **THEN** the action says there is nothing to check

### Requirement: The trace shows what the repair did
Each client the repair touched SHALL get one step in its conversation trace, with the admin as the actor, that lists every row the repair handled with its outcome. Each check SHALL also appear as its own check step, the same as a check a planner tie runs. The start of the repair SHALL be recorded as an admin audit event with the admin who started it.

#### Scenario: Admin opens the trace of a repaired client
- **WHEN** an admin opens the trace of a client where the repair approved three rows and reopened one
- **THEN** the trace shows one repair step that names the four rows with their outcomes, and four check steps with their check tables

#### Scenario: Audit page
- **WHEN** an admin opens the audit page after a repair
- **THEN** the page shows the event that the repair was started and by whom
