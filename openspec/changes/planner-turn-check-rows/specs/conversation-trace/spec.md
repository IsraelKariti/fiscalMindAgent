## MODIFIED Requirements

### Requirement: Every accepted tool call is executed and recorded as its own step
The system SHALL execute the calls of each model turn after the turn's `validate_tool_calls` row is written, in the fixed safe order within the turn (checklist changes, then file ties and collections, then the team question, then the terminal call), and SHALL record one code step per call, accepted or refused, named exactly after the tool: `set_required`, `add_instance`, `retire_document`, `state_cost`, `state_vehicle`, `set_company`, `tie_file`, `mark_collected`, `ask_team`, `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`, `document_fetch`. Each step SHALL record the time it ran, the turn that made the call, the call's parameters with every document and file id accompanied by its name, the outcome of the execution, and the result text returned to the model. A `wait` step SHALL record the reason and that nothing was scheduled. A refused call SHALL get its step with the refusal as outcome and result. Steps of a later turn come after the steps of the earlier turn in the trail. The old group steps `apply_resolutions`, `apply_additions`, `apply_retirements`, `apply_stated_costs`, `apply_vehicle_declarations`, `apply_attestation`, `apply_collections`, `send_reply` and `withhold_reply` SHALL NOT be written; rows written before this change stay readable as they are. `attestation` steps and `client.attestation_requested` / `client.attestation_confirmed` rows written while the attestation existed SHALL stay readable with their labels.

A step of an annual report client SHALL be named after the tool the model called, as the capability `annual-report-planner-tools` names it, and SHALL hold the same facts, the same icon and the same kind of label as the step of the shared tool it stands for. Every place that finds a step by its tool name (the labels, the icons, the details, the match of a discarded draft to its message step) SHALL know both names. A step stored under an old name SHALL stay as it was stored and SHALL stay readable.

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

## ADDED Requirements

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
