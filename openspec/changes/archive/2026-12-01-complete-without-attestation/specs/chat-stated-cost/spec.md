## MODIFIED Requirements

### Requirement: A stated item is settled
A checklist item closed by a client statement SHALL have the status `stated`. A stated item SHALL count as settled everywhere an approved item does: for the completion of the declaration goal, for the progress badge of the documents card, and in the planner's intake status. The row SHALL keep the evidence of the statement: for a stated cost the message id, the quote, the amount and the currency; for a vehicle declaration what the `vehicle-declaration` capability keeps. A stated item SHALL never enter file verification, and the answer that states a cost SHALL be an ordinary reply, not a collecting answer. The accountant SHALL be able to return a stated item to pending, which clears nothing from the audit trail and lets the agent ask again.

#### Scenario: Goal completes with a stated item
- **WHEN** every item of the client is approved, not required or retired except one property cost declaration that is stated
- **THEN** the list counts as settled and the declaration goal completes as when every item is approved

#### Scenario: Stated item in the planner prompt
- **WHEN** the planner is given the documents list after a cost was stated
- **THEN** the stated item's line says it was stated in the chat with its amount and currency, and the intake status counts it as settled

#### Scenario: Accountant reopens
- **WHEN** the accountant returns a stated item to required
- **THEN** the item is pending again, the agent may ask for the paper or a new statement, and the earlier statement remains in the audit trail
