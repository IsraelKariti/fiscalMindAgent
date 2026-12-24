## MODIFIED Requirements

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
