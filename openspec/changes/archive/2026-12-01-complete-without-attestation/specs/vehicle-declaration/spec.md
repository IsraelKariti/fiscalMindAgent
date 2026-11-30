## MODIFIED Requirements

### Requirement: A stated vehicle declaration is settled
A `vehicle_declaration` item closed by a statement SHALL have the status `stated` and SHALL count as settled everywhere an approved item does: the declaration goal, the progress badge, the planner's intake status. The row SHALL keep its recorded facts and every statement's message id and quote. The planner's documents list SHALL show the item as stated with its recorded facts, and the agent SHALL NOT ask about a recorded fact again. A stated item SHALL never enter file verification. The accountant SHALL be able to return it to pending as for a stated cost.

#### Scenario: Goal completes with a vehicle declaration
- **WHEN** every item of the client is approved, not required or retired except one vehicle declaration that is stated with only the make
- **THEN** the list counts as settled and the declaration goal completes

#### Scenario: Stated item in the planner prompt
- **WHEN** the planner is given the documents list after a vehicle declaration was stated
- **THEN** the item's line says it was stated in the chat and lists the recorded facts by name, with "לא ידוע" for each empty one
