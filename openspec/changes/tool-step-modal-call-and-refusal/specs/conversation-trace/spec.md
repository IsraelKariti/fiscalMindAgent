## ADDED Requirements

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
A tool-call step whose call was refused by one code check of the list of code checks SHALL hold the id of that check. A step whose call was refused by something that is not a check of that list (the message judge) SHALL hold no check id.

#### Scenario: Required with no item
- **WHEN** the model marks a document type as required and adds no item in the same turn
- **THEN** the refused step holds the check id `instances_at_least_one`

#### Scenario: Refused by the message judge
- **WHEN** the message judge refuses a message the model wrote
- **THEN** the step of the message call holds no check id

### Requirement: The modal of a tool-call step shows the call, the answer and the refusal
The modal of a tool-call step SHALL show these parts, in this order, each under a Hebrew title:

1. For a refused call only: a red box that says why the call was refused.
2. What the model sent: the name of the tool as the model called it and the parameters as sent, with a button that copies both.
3. What the tool answered: the exact text the model received back for this call.
4. What the step recorded: the rows of the step, without the tool name, the parameters as sent, the result text and the refusal, which the parts above show.

The raw JSON of the step SHALL stay below them, unchanged.

A refused step SHALL show a red "refused" mark beside its title, the same mark as its row in the trace. The red box SHALL show the Hebrew name of the check that refused the call, the Hebrew line that says what the check requires, the name of the document or file the call was about when the step has one, and the exact refusal text. For an admin the name of the check SHALL link to the check on the code checks tab of the agent type. When the step holds no check id, the red box SHALL show the name of the document or file and the exact refusal text only. On a refused tool-call step the grey reason line under the title SHALL NOT show: outside the raw JSON, the refusal text SHALL show once.

A step that holds no parameters as sent (a step stored before this requirement) SHALL show no "what the model sent" part, and its rows SHALL show as before. A step of a call that ran SHALL show no red mark and no red box.

#### Scenario: A refused call with a known check
- **WHEN** an admin opens the step of a `decide_if_document_type_is_required` call that `instances_at_least_one` refused for the row "bank balance at 31.12.2025"
- **THEN** the title has the red "refused" mark, and the red box shows the Hebrew name of the check, its Hebrew line (a required type needs at least one concrete item), the document name and the refusal text once; below it the modal shows the tool name with the five parameters the model sent, then the text the model received back

#### Scenario: A call that ran
- **WHEN** an admin opens the step of a file that was tied
- **THEN** the modal shows no red mark and no red box, then the parameters as sent, the text the model received back and the rows of the step

#### Scenario: Refused with no check id
- **WHEN** an admin opens the step of a message the message judge refused
- **THEN** the title has the red mark and the red box shows the refusal text, with no check name and no link

#### Scenario: A step stored before
- **WHEN** an admin opens a refused `set_required` step stored before this requirement
- **THEN** the title has the red mark, the red box shows the document name and the refusal text, there is no "what the model sent" part, and the rows of the step show as before with the result text in its own part

#### Scenario: Copy the call
- **WHEN** the admin presses the copy button of "what the model sent"
- **THEN** the clipboard holds the tool name and its parameters as JSON
