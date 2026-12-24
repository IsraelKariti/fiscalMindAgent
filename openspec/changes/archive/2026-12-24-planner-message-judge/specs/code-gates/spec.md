## ADDED Requirements

### Requirement: Checks reported by validate_message_judge
The gate of the message judge SHALL be the code step `validate_message_judge`, recorded once for every answer of the judge, with `result` true when the answer as a whole is usable. Its list of checks SHALL hold, in this order: `judgments_complete` (the answer holds exactly one result for every judgment of the list, each one of the allowed values), and then one entry per judgment under the key of the judgment (`grounded`, `asks_open_only`, `reports_file_results`). The entry of a judgment SHALL be passed when the judge answered `passed`, failed when the judge answered `failed` and the gate kept it, and SHALL be listed as a check that did not decide when the judge answered `not_applicable` or when the gate made the judgment "not decided". A failed entry SHALL carry the reason of the judge as its note and the quote as the observed value. An entry that the gate made "not decided" SHALL say why (no quote, quote not found, reason too long, reason holds the section code). Every check of the gate SHALL have an id, an entry in the one list of code checks and its own file, as every other code check of a model answer.

#### Scenario: A usable answer with one failed judgment
- **WHEN** the judge answers `passed` for `grounded`, `failed` for `asks_open_only` with a quote that is found in the message, and `not_applicable` for `reports_file_results`
- **THEN** the step `validate_message_judge` has `result` true, and its checks are `judgments_complete` passed, `grounded` passed, `asks_open_only` failed with the reason and the quote, and `reports_file_results` not decided

#### Scenario: An answer with a missing judgment
- **WHEN** the answer of the judge holds no result for `grounded`
- **THEN** the step `validate_message_judge` has `result` false and `judgments_complete` is failed

#### Scenario: The checks are on the code checks tab
- **WHEN** the admin opens the code checks tab of an agent type
- **THEN** a group of the message judge stage is shown, with one card per check of `validate_message_judge`

### Requirement: validate_message lists the message judge
The `validate_message` row of a turn in which the judge ran SHALL list one more check, `message_judge`: passed when the judge refused nothing, failed when the judge refused the message, with the keys of the failed judgments as its note. In a turn in which the judge did not run (no message, a message that code refused, mode "off") the row SHALL NOT list the check. When the judge itself failed, or the mode is "record only", or the limit of refusals was reached, the check SHALL be listed as passed and its note SHALL say which of the three happened.

#### Scenario: The judge refused the message
- **WHEN** the judge refuses the message of turn 2 because `grounded` failed
- **THEN** the `validate_message` row of turn 2 lists `message_judge` as failed with the note `grounded`

#### Scenario: A turn with no message
- **WHEN** a turn holds only a `tie_file` call
- **THEN** the `validate_message` row of that turn lists no `message_judge` check

#### Scenario: Record only
- **WHEN** the mode is "record only" and the judge fails a judgment
- **THEN** the `validate_message` row lists `message_judge` as passed, with a note that the mode is "record only" and which judgment failed
