## MODIFIED Requirements

### Requirement: A planner calls toggle shows the planner call rows on their own
The trace toolbar of the workspace conversation tab SHALL show a toggle labelled "planner calls" in Hebrew ("קריאות מתכנן"), beside the **LLM calls** toggle. It SHALL be shown whenever the trace toggles are shown, whatever the position of the **LLM calls** toggle. It SHALL be off the first time an admin opens the trace in a browser, and its last position SHALL be remembered per browser, as the other trace toggles are.

An LLM call row whose stage is `planner` SHALL show while the **LLM calls** toggle or the **planner calls** toggle is on. An LLM call row of any other stage (for example `file_splitting`, `file_classification`, `file_content_extraction`, `injection_detection_llm`) SHALL show only while the **LLM calls** toggle is on. So with **LLM calls** off and **planner calls** on, the timeline shows the `Planner` call rows and no other call row; with **LLM calls** on, every call row shows as today, whatever the position of the **planner calls** toggle; with both off, no call row shows.

A `Planner` call row shown through the **planner calls** toggle SHALL look and behave exactly like one shown through the **LLM calls** toggle: the same chip, the same call detail modal, the error chip for a failed call, and the cost pill while the **costs** toggle is on. The **planner calls** toggle SHALL NOT change messages, code-step rows or the message count.

The toggle SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab under impersonation. An accountant's session, and a staff member's session of an accountant, SHALL never see it.

#### Scenario: Only the planner calls
- **WHEN** a client's turn produced one `Planner` call and six `Extract Document` calls, and the admin has the LLM calls toggle off and the planner calls toggle on
- **THEN** the trace shows the `Planner` row with its cost pill and none of the six `Extract Document` rows

#### Scenario: LLM calls on shows everything
- **WHEN** the admin turns the LLM calls toggle on, with the planner calls toggle on or off
- **THEN** the `Planner` row and the six `Extract Document` rows all show, in time order, each once

#### Scenario: Both off
- **WHEN** the LLM calls toggle and the planner calls toggle are both off
- **THEN** no call row shows, and the planner calls toggle is still shown in the toolbar

#### Scenario: Planner calls with code steps
- **WHEN** the planner calls toggle and the code steps toggle are on and the LLM calls toggle is off
- **THEN** every code-step row shows as before, including the `verify_extraction` row of a file, and the only call rows are the `Planner` rows

#### Scenario: Failed planner call
- **WHEN** only the planner calls toggle is on and a `planner` call ended in an error
- **THEN** its row shows with the error chip

#### Scenario: Remembered position
- **WHEN** the admin turns the planner calls toggle on and the LLM calls toggle off, reloads the page and reopens a client's conversation tab
- **THEN** the planner calls toggle is still on and only `Planner` call rows show

#### Scenario: First time off
- **WHEN** an admin opens the trace in a browser that never stored a planner calls choice
- **THEN** the planner calls toggle is shown and is off

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no trace toggles, including the planner calls toggle, are shown
