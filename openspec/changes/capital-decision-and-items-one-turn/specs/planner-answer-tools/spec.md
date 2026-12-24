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

### Requirement: The AI tests of the declaration of capital planner judge a run turn by turn

The AI tests of the declaration of capital planner SHALL judge the calls of every turn with the same checks the app uses, before the model's next turn, and SHALL answer each call with the real result text or the real refusal text. An accepted change SHALL be visible to the checks of the next turns: a row decided as required, an item added, a row removed, a company set, a cost or vehicle details recorded, a file attached. Only the outcome of a file check MAY be a fixed text of the test case (approved unless the case says otherwise).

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
