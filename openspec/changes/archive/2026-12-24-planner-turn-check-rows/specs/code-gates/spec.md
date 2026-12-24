## ADDED Requirements

### Requirement: Checks reported by validate_tool_calls
Every model turn of a planner run SHALL write one `validate_tool_calls` row, for both agent types. The row SHALL carry the turn number, the id of the run, the overall `result` and a `checks` list with one check, `tool_calls`: every call of the turn names an offered tool, the tool applies to this client now, and the parameters match the form of the tool. Its `observed` SHALL be the list of the call names of the turn; on failure its `note` SHALL name the call and the fault. The row SHALL be written when this check has finished and before any step of a call of the same turn is written, so that in time order it is the first step of its turn. A failed row SHALL have the severity "warning".

The `validate_message` row of the turn SHALL keep its `tool_calls` check and every other check it lists today: it stays the full list of the checks of the turn. It SHALL be written after the steps of the calls of its turn, for both agent types.

#### Scenario: Every call is in order
- **WHEN** a turn calls `tie_file` and `mark_collected`, both offered and both with parameters in the right form
- **THEN** the `validate_tool_calls` row of the turn has result true, one `tool_calls` check that passed, and `observed` naming the two calls, and it is written before the `tie_file` step

#### Scenario: A tool that does not exist
- **WHEN** a turn calls a tool name that is not offered
- **THEN** the `validate_tool_calls` row has result false and severity "warning", its `tool_calls` check failed with a note that names the tool, and the `validate_message` row of the turn lists the same failed check

#### Scenario: A call the rules refuse
- **WHEN** a turn calls `set_required` in the right form and a business rule refuses it
- **THEN** the `validate_tool_calls` row has result true, and the refusal is on the `set_required` step and in the `business_rules` check of the `validate_message` row

#### Scenario: A turn of the annual report agent
- **WHEN** a turn of an annual report client calls one of its tools
- **THEN** the steps of the turn are written in this order: `validate_tool_calls`, the steps of the calls, `validate_message`
