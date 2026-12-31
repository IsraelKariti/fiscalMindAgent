## ADDED Requirements

### Requirement: The admin's silent change writes no label
An admin's silent change of a client's status (`manual-conversation-status`) SHALL NOT write the documents status column and SHALL NOT write the existing status column, although the client's dot changes color. The board row SHALL keep the labels it had. The next ordinary event of that client that writes the column (a resume, a new due date, a goal reopening, a goal completion by the list) SHALL write the label of the client's stored state at that moment, as for any client.

#### Scenario: Silent change to complete
- **WHEN** a full admin sets a client whose board row shows the in-progress label to complete by hand
- **THEN** the board row still shows the in-progress label, and the client's dot is green

#### Scenario: Silent change to window ended
- **WHEN** a full admin sets a client to window ended by hand
- **THEN** no label is written to the board row

#### Scenario: Resume after a silent change
- **WHEN** the accountant resumes a client that was set to window ended by hand
- **THEN** the documents status column receives the in-progress label
