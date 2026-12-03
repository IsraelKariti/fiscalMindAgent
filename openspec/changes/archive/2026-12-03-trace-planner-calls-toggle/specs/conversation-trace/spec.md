## ADDED Requirements

### Requirement: A planner calls toggle shows the planner call rows on their own
The trace toolbar of the workspace conversation tab SHALL show a toggle labelled "planner calls" in Hebrew ("קריאות מתכנן"), beside the **LLM calls** toggle. It SHALL be shown whenever the trace toggles are shown, whatever the position of the **LLM calls** toggle. It SHALL be off the first time an admin opens the trace in a browser, and its last position SHALL be remembered per browser, as the other trace toggles are.

An LLM call row whose stage is `planner` SHALL show while the **LLM calls** toggle or the **planner calls** toggle is on. An LLM call row of any other stage (for example `file_splitting`, `file_classification`, `extract_document`, `injection_detection_llm`) SHALL show only while the **LLM calls** toggle is on. So with **LLM calls** off and **planner calls** on, the timeline shows the `Planner` call rows and no other call row; with **LLM calls** on, every call row shows as today, whatever the position of the **planner calls** toggle; with both off, no call row shows.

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

## MODIFIED Requirements

### Requirement: Discarded drafts are shown with the LLM calls
A draft the agent threw away in a re-plan (a "regenerate" by the admin, a reply that arrived before the send, a resume that redrafted) SHALL stay part of the admin trace. While the **LLM calls** toggle or the **planner calls** toggle of the workspace timeline is on, the timeline SHALL show every discarded draft of the client as a muted outbound bubble, in time order by the moment the draft was written, carrying the draft's text and a "discarded draft" badge. The bubble SHALL offer no action: no approve, no send now, no regenerate, no pause.

While the **LLM calls** toggle or the **planner calls** toggle is on, the `planner` call that wrote a discarded draft SHALL show like any other call row. The `send_reply` step of a discarded draft SHALL show only while the code steps toggle is on together with at least one of those two toggles.

With the **LLM calls** toggle and the **planner calls** toggle both off, the timeline SHALL look exactly as before: no discarded draft, no call that only produced one, no step of one. Discarded drafts SHALL never count in the timeline's message count and SHALL never be shown to an accountant, who has no trace toggle.

#### Scenario: Admin regenerates a scheduled draft
- **WHEN** an impersonating admin presses "regenerate" on a scheduled draft and the agent writes a new one, with the LLM calls toggle on
- **THEN** the old draft stays in the timeline as a muted bubble with the "discarded draft" badge, placed at the time it was written, and the new draft shows as the scheduled bubble after it

#### Scenario: Admin regenerates from the review queue
- **WHEN** an admin presses "regenerate" on a message in the review queue and later opens that client's conversation with the LLM calls toggle on
- **THEN** the regenerated-away draft shows as a discarded-draft bubble, and the draft now waiting for approval shows as the live scheduled bubble

#### Scenario: Several regenerations
- **WHEN** the admin regenerated the same message three times
- **THEN** the three old drafts show as three discarded-draft bubbles in the order they were written, each with its own `planner` call row before it

#### Scenario: Planner calls toggle alone
- **WHEN** the planner calls toggle is on and the LLM calls toggle is off
- **THEN** each discarded draft shows as a discarded-draft bubble with its own `planner` call row before it

#### Scenario: Toggle off
- **WHEN** the LLM calls toggle and the planner calls toggle are both off
- **THEN** no discarded draft, no call that only produced a discarded draft, and no step of a discarded draft is shown, and the message count is unchanged

#### Scenario: Only code steps on
- **WHEN** the code steps toggle is on and the LLM calls toggle and the planner calls toggle are both off
- **THEN** the `send_reply` step of a discarded draft stays hidden

#### Scenario: Both toggles on
- **WHEN** the code steps toggle is on together with the LLM calls toggle or the planner calls toggle
- **THEN** the discarded draft shows with its `planner` call before it and its `send_reply` step after it

#### Scenario: No action on a discarded draft
- **WHEN** a discarded-draft bubble is shown
- **THEN** it offers no approve, send now, regenerate or pause control, and the live scheduled bubble keeps its own controls as today

#### Scenario: Accountant
- **WHEN** an accountant opens the conversation tab of a client whose draft was regenerated
- **THEN** no discarded draft is shown and the message count is unchanged

#### Scenario: Admin conversation viewer
- **WHEN** an admin opens the same client in the admin conversation viewer
- **THEN** the discarded drafts show there as before, with their "discarded draft" badge

### Requirement: A costs toggle shows and hides the pills
The trace toolbar of the workspace conversation tab SHALL show a toggle, labelled "costs" in Hebrew, beside the **LLM calls**, **planner calls** and **code steps** toggles. It SHALL be shown only while the **LLM calls** toggle or the **planner calls** toggle is on. When the costs toggle is off, no call row shows a cost pill and the rows look exactly as before this change; the cost SHALL still appear in the chip's hover text. The costs toggle SHALL be on the first time an admin opens the trace in a browser, and its last position SHALL be remembered per browser, as the other trace toggles are.

#### Scenario: Hide the costs
- **WHEN** the admin turns the costs toggle off
- **THEN** every cost pill disappears and the call chips stay, with the cost still in each chip's hover text

#### Scenario: LLM calls off hides the toggle
- **WHEN** the LLM calls toggle and the planner calls toggle are both off
- **THEN** the costs toggle is not shown, and no call rows are shown

#### Scenario: Planner calls alone keeps the toggle
- **WHEN** the planner calls toggle is on and the LLM calls toggle is off
- **THEN** the costs toggle is shown, and it shows and hides the pills of the `Planner` rows

#### Scenario: Remembered position
- **WHEN** the admin turns the costs toggle off, reloads the page and reopens a client's conversation tab with the LLM calls toggle on
- **THEN** the costs toggle is still off and no pills are shown

#### Scenario: First time on
- **WHEN** an admin opens the trace in a browser that never stored a costs choice and turns the LLM calls toggle on
- **THEN** the costs toggle is on and the pills are shown
