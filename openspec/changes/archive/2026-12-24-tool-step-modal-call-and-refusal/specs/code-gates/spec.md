## ADDED Requirements

### Requirement: A failed code check of the planner stage is known by its id
When a code check of the planner stage fails, the system SHALL know the id of that check together with the text it wrote, so the step of the refused call can name the check. Every check file of the planner stage, on both agent types, SHALL mark its failure with its own id; a check file that does not SHALL fail the test of the list of code checks. The text a check writes SHALL NOT change, and the model SHALL receive the same refusal as before.

When several checks of one call could fail, the id SHALL be the id of the check whose text is the refusal the model received. A refusal text that was cut to its length limit SHALL still resolve to its check.

#### Scenario: One check fails
- **WHEN** `instances_at_least_one` refuses a call
- **THEN** the system resolves the refusal text to `instances_at_least_one`

#### Scenario: A check that answers with a code
- **WHEN** a tie is refused because the companies differ
- **THEN** the system resolves the refusal to `tie_companies_agree`

#### Scenario: A long refusal text
- **WHEN** a check writes a text longer than the limit of a refusal and the refusal is cut
- **THEN** the cut text resolves to the same check

#### Scenario: A new check file without its id
- **WHEN** a developer adds a planner check file that does not mark its failure with its id
- **THEN** the test of the list of code checks fails and names the file

#### Scenario: A text no check wrote
- **WHEN** a text that no check wrote is looked up
- **THEN** it resolves to no check

#### Scenario: The message judge
- **WHEN** the message judge fails a judgment and the message call is refused
- **THEN** the refusal resolves to `message_passes_judge`
