## ADDED Requirements

### Requirement: Message blocks and run blocks are always shown with their rows
Message blocks, run blocks, turn lines and the adapter control of a call row SHALL show whenever the view picker of the capability `conversation-trace` shows a row that belongs to them. They SHALL NOT depend on any other control: the capability `conversation-file-blocks` removes the grouped toggle.

With the picker on "קריאות מתכנן", the `Planner` call rows SHALL show inside the block of their run, and a discarded draft of a run SHALL show inside that block. The top line of the run block SHALL show the outcome text of the run's `conclude` step, as it does when the code step rows are hidden.

#### Scenario: Only planner calls shown
- **WHEN** the view picker is on "קריאות מתכנן" and a run recorded one `Planner` call and seven code steps
- **THEN** the timeline shows one run block that holds the `Planner` call row and no code step row, and its top line shows the outcome of the run

#### Scenario: Planner call with no recorded run
- **WHEN** the view picker is on "קריאות מתכנן" and an old `Planner` call recorded no run
- **THEN** its row shows in the main list at its time

#### Scenario: No message block with planner calls alone
- **WHEN** the view picker is on "קריאות מתכנן"
- **THEN** no message block shows, because no row of a message is shown

#### Scenario: Adapter steps with code stages
- **WHEN** the view picker is on "שלבי קוד" for a viewer who holds `see.llm_calls` and `see.code_steps`
- **THEN** the `translate_request` and `restore_answer` steps of a call are held under the call's row, and show as rows only after a click on the call's control

## REMOVED Requirements

### Requirement: Message blocks and run blocks follow the grouped toggle
**Reason**: The grouped toggle is removed (capability `conversation-file-blocks`): the blocks are always on.
**Migration**: None for the viewer. The planner call rows, which showed in the flat list while only the planner calls were shown, now show inside their run blocks. See "Message blocks and run blocks are always shown with their rows".
