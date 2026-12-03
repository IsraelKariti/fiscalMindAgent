## MODIFIED Requirements

### Requirement: Which rows the repair takes
A row SHALL be a candidate only when its client is not deleted, its declaration is still open, and one of these two cases holds.

Case 1 — never checked: the row's status is `pending`; it has no check result at all; and at least one file is attached to it whose analysis finished, which is readable and not suspected, and whose type and size the check can read.

Case 2 — rejected, then a newer file: the row's status is `pending`; its last check rejected a file and did not hand the row to the accountant; and at least one file of the kind described in case 1 is attached to it and arrived after that check. Only those newer files SHALL be the row's files for the repair.

A row whose last check rejected its file and that has no usable file newer than that check, a row the accountant reopened after a check that passed, a row the check handed to the accountant, a `not_required`, `retired`, `stated`, `claimed`, `unresolved` or `approved` row, and a row whose only attached files are unanalysed, unreadable, suspected, or the uncut original of a split PDF SHALL NOT be touched. A row that an interrupted repair left `collected` SHALL also be a candidate when it has no check result and an attached analysed file, or when it still carries the earlier rejection and has a usable file newer than it, so a second press finishes the work. Paused clients and test clients SHALL be included, because the repair sends nothing.

#### Scenario: Row left behind by the old tie
- **WHEN** a row is `pending`, has never been checked, and has one analysed readable file attached
- **THEN** the repair checks it

#### Scenario: Row already rejected
- **WHEN** a row is `pending`, its last check rejected the attached file, and no file arrived after that check
- **THEN** the repair does not touch it

#### Scenario: Rejected row with a newer file
- **WHEN** a row is `pending`, a check on 2 December rejected its file, and a file that arrived on 3 December is attached to it and was never checked
- **THEN** the repair checks the row against the 3 December file

#### Scenario: Rejected row after the repair checked its newer file
- **WHEN** the repair checked a rejected row's newer file, that file was rejected too, and the admin presses again
- **THEN** the row is not a candidate, because no file arrived after its last check

#### Scenario: Row the accountant reopened
- **WHEN** the accountant reopened an approved row, so it is `pending` and still carries its earlier check result
- **THEN** the repair does not touch it

#### Scenario: Row handed to the accountant
- **WHEN** a row's check handed it to the accountant and a newer file is attached to it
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
For each candidate row the repair SHALL mark the row collected and run the same document check a planner tie runs, with the same rules, the same model stage and the same recorded check step. When several files of a row are to be checked, the newest SHALL be checked first and the others after it, and the first file that passes SHALL approve the row. For a row that already carries a rejection, the repair SHALL check only the files that arrived after that rejection and SHALL NOT check the rejected file again. A row whose file passes SHALL become `approved`. A row with no passing file SHALL reopen as `pending` carrying the failure reasons of this check, and that failure SHALL count as one failed attempt like any other, on top of the attempts the row already had. A row whose check could not run (an error, or a file the check cannot read) SHALL NOT stay `collected` unless the normal check itself hands it to the accountant; otherwise it SHALL return to `pending` exactly as it was before the repair touched it — unchecked, or still carrying its earlier rejection — so a later press can try again. The repair SHALL work on one client at a time and SHALL NOT run while a planner run of that client is in progress.

#### Scenario: Good file
- **WHEN** the repair checks a row whose attached pension report passes every check
- **THEN** the row is `approved` with its check result, and it leaves the "Required" tab

#### Scenario: Bad file
- **WHEN** the repair checks a row whose attached bank certificate has the wrong as-of date
- **THEN** the row is `pending` again with that reason, and a later planner tie of the same file is answered with that rejection instead of a new check

#### Scenario: Two files on one row
- **WHEN** a candidate row has an older file that fails and a newer file that passes
- **THEN** the newer file is checked first and the row is approved

#### Scenario: Newer file passes on a rejected row
- **WHEN** a row carries the rejection of a short annual report, and the tax certificate that arrived a day later passes every check
- **THEN** the row is `approved`, the old rejection text is gone from the row, and only the newer file was read by the check

#### Scenario: Newer file fails on a rejected row
- **WHEN** a row carries one failed attempt, and the newer file fails too
- **THEN** the row is `pending` with the reasons of the newer file and two failed attempts

#### Scenario: Check throws an error
- **WHEN** the check of one row throws an error
- **THEN** that row is `pending` and unchecked again, it is counted as failed, and the repair goes on to the next row

#### Scenario: Check throws an error on a rejected row
- **WHEN** the check of a rejected row's newer file throws an error
- **THEN** the row is `pending` again with its earlier rejection and its earlier attempt count, it is counted as failed, and the next press takes it again
