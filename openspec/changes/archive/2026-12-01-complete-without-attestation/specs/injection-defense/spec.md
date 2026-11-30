## MODIFIED Requirements

### Requirement: The planner gives no injection verdict
The planner's answer SHALL NOT carry any field that reports a suspected prompt injection, and the planner's prompt SHALL NOT ask the model to detect or report one. A planner cycle SHALL never be suppressed, in whole or in part, because of the planner model's own opinion about injection. The planner's answer stays subject to the existing code checks of `validate_message` (evidence quotes, instance caps, channel rules, allowed fetch actions).

#### Scenario: Client reports a document type that is not on the list
- **WHEN** the client writes that they also have a pension at a provider the checklist does not list, and the dedicated screen passed the message
- **THEN** the planner's accepted answer is applied in full (the new instance is added) and no `injection.cycle_suppressed` row is written for that cycle

#### Scenario: Planner answer still carries the old field
- **WHEN** the planner model returns an answer that includes a `suspected_injection` field
- **THEN** the field has no effect: no state change is skipped because of it and no injection audit row or alert is raised
