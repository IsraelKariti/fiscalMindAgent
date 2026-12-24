## ADDED Requirements

### Requirement: The decision tool says that its items come in the same turn

The description of the tool that decides whether a document type is required (`set_required`, offered to the declaration of capital agent as `decide_if_document_type_is_required`) SHALL say that a decision of `required` is sent in the same turn as one call of the add tool for each concrete item, and that a `required` decision without an item in its turn is refused. The description SHALL NOT present the items as a later step (no "then").

The prompt section of the clarify action of the declaration of capital agent SHALL say the same: the decision call and the add calls of its items are sent together, in one turn.

This requirement changes no rule of the code: the checks that accept or refuse these calls stay as they are.

#### Scenario: The description of the tool

- **WHEN** the declaration of capital planner receives its tools
- **THEN** the description of `decide_if_document_type_is_required` holds the words "in the same turn" and the name `add_required_document_to_client_list`, and does not hold "(then "

#### Scenario: The prompt section

- **WHEN** the system instructions of the declaration of capital planner are built
- **THEN** the clarify action says that the `required` decision and the calls of `add_required_document_to_client_list` for its items are sent in the same turn

### Requirement: A list change is known to the next turn, and an add call names its row

After a turn of the declaration of capital planner changed the list (a row decided, an item added, a row removed, a company set, a cost or vehicle details recorded), the checks of the next turn SHALL read the list as it is then, whether or not the turn attached a file.

The result of an accepted add call SHALL name the id of the row it created, whether or not the call named a file and whether or not the turn attached a file, and the call SHALL have its own step in the trace. An add call the checks refused SHALL keep its refusal as its result and its step.

#### Scenario: A second item one turn after the decision

- **WHEN** turn 1 holds a `required` decision of the bank row with one item, and turn 2 holds one more add call under the same row
- **THEN** the add call of turn 2 is accepted and its result names the id of the new row

#### Scenario: An add call that names no file

- **WHEN** a turn holds a `required` decision and one add call with no file, and no file attach
- **THEN** the result of the add call is `created "<name>" — document id <id>`, and the trace holds a step of the add call

#### Scenario: An item that code names after the company of its file

- **WHEN** a turn holds a `required` decision that cites a file that proves its own item, and one add call that gives the item another name than the one code builds from the file
- **THEN** the result of the add call names the row that was made and the outcome of the file check, and never says that no row was created

### Requirement: The AI tests of the declaration of capital planner judge a run turn by turn

The AI tests of the declaration of capital planner SHALL judge the calls of every turn with the same checks the app uses, before the model's next turn, and SHALL answer each call with the real result text or the real refusal text. An accepted change SHALL be visible to the checks of the next turns: a row decided as required, an item added, a row removed, a company set, a cost or vehicle details recorded, a file attached. Only the outcome of a file check MAY be a fixed text of the test case (approved unless the case says otherwise); a test case that sets a fixed result for a tool SHALL be refused when the cases are loaded. The message judge, a model, does not run in the AI tests.

A test case SHALL be judged on the state at the end of the run: the ending, the list, the files attached, the message. A refusal that the model puts right later in the run SHALL NOT fail the case; it SHALL be counted as a corrected refusal and shown with the case in the report. A refusal that is not put right SHALL fail the case. A test case MAY set the highest number of corrected refusals it accepts, and SHALL fail above it.

A stored answer that is judged again SHALL be judged the same way: its calls are played again turn by turn through the same checks.

#### Scenario: The decision and its item in two turns

- **WHEN** the model sends `decide_if_document_type_is_required` with resolution `required` alone in turn 1
- **THEN** the test answers that call with the refusal text of `instances_at_least_one`, as the app does, and not with a fixed "resolved"

#### Scenario: The model puts the refusal right

- **WHEN** after that refusal the model sends the decision and `add_required_document_to_client_list` together in turn 2, and then a message
- **THEN** the row is required with one item at the end of the run, the case passes its list checks, and the report shows one corrected refusal

#### Scenario: A case that accepts no corrected refusal

- **WHEN** the same run belongs to a case that accepts zero corrected refusals
- **THEN** the case fails on that check

#### Scenario: A change of turn 1 is known in turn 2

- **WHEN** the model decides a row as required with one item in turn 1, and adds a second item under the same row in turn 2
- **THEN** the second add call is accepted, because the row is a decided row for the checks of turn 2

#### Scenario: A refusal that is never put right

- **WHEN** the model sends an add call under a row that is not decided, and never sends the decision
- **THEN** the case fails, and the report shows the refusal text

#### Scenario: A stored run is judged again

- **WHEN** a stored run that held the decision in turn 1 and its item in turn 2 is judged again
- **THEN** both calls are refused in the replay and the case fails, where it passed before
