## MODIFIED Requirements

### Requirement: State changes of the collecting cycle still apply
Every accepted call of a run SHALL be applied when it is executed, before the model's next turn, whether or not the run later ends well. A run that fails after applying ties or checklist changes SHALL leave those changes in place and SHALL record the failure; the next run sees the changed state. A document-fetch action SHALL ride on the run's message as today, taken from the accepted calls of the run.

#### Scenario: Collected document and a resolved intake row in one cycle
- **WHEN** a turn ties one document and resolves another row as not required
- **THEN** both changes are stored before the tie's verification starts, and the model's next turn sees both in its results

#### Scenario: Client agrees to a document fetch and sends a file in the same turn
- **WHEN** the model ties the file and calls `document_fetch(client_agreed, ...)` and then sends in a later turn
- **THEN** the tie is verified and answered, the fetch action is applied together with the scheduled message, and the run ends with one draft

#### Scenario: Run fails after a tie
- **WHEN** the planner ties a file, the file is approved, and the run then fails on the ending rule
- **THEN** the document stays approved, no message is scheduled, and the failure is recorded on the trace
