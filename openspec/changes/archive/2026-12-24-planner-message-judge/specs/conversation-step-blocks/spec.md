## ADDED Requirements

### Requirement: The rows of the message judge belong to the planner run that asked for them
The `message_judge` call and the `validate_message_judge` step SHALL record the planner run in which the message was written, so both rows belong to that run and are shown in the block of that run. Both rows SHALL record the turn of the message, so in a run of several turns they sit under the line of that turn, after the tool steps of the turn and before its `validate_message` row. A warning that a message was not judged SHALL be part of the `validate_message_judge` step or, when there is no such step, a row of the same run.

#### Scenario: A judge in a run of two turns
- **WHEN** a run recorded a `Planner` call, a `set_company` step and a `validate_message` step in turn 1, and a `message_judge` call, a `validate_message_judge` step, a `send_whatsapp_text` step and a `validate_message` step in turn 2
- **THEN** the run block holds all these rows, and the two judge rows sit under the line of turn 2

#### Scenario: A refused message and a second judge call
- **WHEN** the judge refused the message of turn 2 and judged the new message of turn 3
- **THEN** the run block holds two `message_judge` calls and two `validate_message_judge` steps, one pair under each of the two turn lines

#### Scenario: The top of the block
- **WHEN** a `validate_message_judge` step of a run recorded a refused message
- **THEN** the top of the run block shows the warning mark, as for any failed row inside it
