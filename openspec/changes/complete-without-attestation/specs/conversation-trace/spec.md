## MODIFIED Requirements

### Requirement: Every accepted tool call is executed and recorded as its own step
The system SHALL execute the calls of each model turn as soon as the turn's `validate_message` row is written, in the fixed safe order within the turn (checklist changes, then file ties and collections, then the team question, then the terminal call), and SHALL record one code step per call, accepted or refused, named exactly after the tool: `set_required`, `add_instance`, `retire_document`, `state_cost`, `state_vehicle`, `set_company`, `tie_file`, `mark_collected`, `ask_team`, `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `document_fetch`. Each step SHALL record the time it ran, the turn that made the call, the call's parameters with every document and file id accompanied by its name, the outcome of the execution, and the result text returned to the model. A refused call SHALL get its step with the refusal as outcome and result. Steps of a later turn come after the steps of the earlier turn in the trail. The old group steps `apply_resolutions`, `apply_additions`, `apply_retirements`, `apply_stated_costs`, `apply_vehicle_declarations`, `apply_attestation`, `apply_collections`, `send_reply` and `withhold_reply` SHALL NOT be written; rows written before this change stay readable as they are. `attestation` steps and `client.attestation_requested` / `client.attestation_confirmed` rows written while the attestation existed SHALL stay readable with their labels.

#### Scenario: Collect cycle
- **WHEN** the model's first turn is `tie_file(F, D)` and `mark_collected(D)`, and its second turn `send_whatsapp_text(...)`
- **THEN** the trail shows `validate_message` (turn 1), a `tie_file` step (file name, document name, outcome tied, the verdict and the result text), a `mark_collected` step (document name, outcome collected), the `verify_extraction` row, `validate_message` (turn 2), the `send_whatsapp_text` step (turn 2) and the code-written `conclude` step, and no `apply_collections` or `withhold_reply` row

#### Scenario: Follow-up cycle
- **WHEN** the model's single turn is `set_required(D, not_required, quote)` and `send_whatsapp_text(text, send_at)`
- **THEN** the trail shows a `set_required` step (document name, verdict, quote, result text), a `send_whatsapp_text` step (scheduled time, whether it was rolled off a weekend or resolved from `asap`, the draft's id, text length) and a `conclude` step saying a message was scheduled, and no `apply_resolutions` or `send_reply` row

#### Scenario: Ask-team cycle
- **WHEN** the model's turn is `ask_team(question, why)` and `send_whatsapp_text(text, asap)`
- **THEN** the trail shows the `ask_team` step (the question, the reason, the addressee's name and address, the question id), the team-question email step, the `send_whatsapp_text` step and the `conclude` step, in that order

#### Scenario: Rejected answer
- **WHEN** a `tie_file` call is refused because the papers differ and the model ties another row in its next turn
- **THEN** both calls have steps: the first with outcome refused, the reason and the result text the model was given; the second with its own outcome

#### Scenario: Old attestation rows
- **WHEN** an admin opens a client whose trail holds an `attestation` step from before the tool was removed
- **THEN** the step still shows with its label, action and detail rows

#### Scenario: Old trail
- **WHEN** an admin opens a client whose cycles ran before this change
- **THEN** the `apply_*`, `send_reply` and `withhold_reply` rows still show with their current labels and detail rows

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
The `conclude` step SHALL be written by code at the end of every planner run, never by a model call. It SHALL record how the run ended: a message scheduled (which draft, for when), the goal completed (the `goal.completed` and `send_closing` rows follow), the client declined (the decline routine took over), or a failure (no ending after the corrective turn, or the turn cap) with the number of turns made. It SHALL carry the reasoning of the terminal call when there is one, and the number of turns of the run.

#### Scenario: Collect
- **WHEN** a run ties one file, gets its verdict and ends with an accepted `send_whatsapp_text`
- **THEN** the `conclude` step says a message was scheduled, names the draft and its time, carries the call's reasoning and a turn count of two; there is no "reply withheld" wording

#### Scenario: Goal complete
- **WHEN** the run ends with an accepted `goal_complete` because every row is settled
- **THEN** the `conclude` step says the goal was completed, and the `goal.completed` and `send_closing` rows follow as today

#### Scenario: Run failed on the ending rule
- **WHEN** a run ends with two text-only turns
- **THEN** the `conclude` step says the run failed with no ending, with the turn count, and the step is marked as a warning

#### Scenario: Old trail
- **WHEN** an admin opens a trail recorded before this change
- **THEN** its `conclude` step (made by the model's call) still shows with its decision and reasoning
