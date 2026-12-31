## ADDED Requirements

### Requirement: A view picker chooses the trace rows of the conversation
The trace toolbar of the workspace conversation tab SHALL show one dropdown, the view picker, in place of the three checkboxes "קריאות LLM", "קריאות מתכנן" and "שלבי קוד". The picker SHALL hold four options, in this order, and exactly one of them is chosen at a time:

| Option | Hebrew label | Trace rows shown |
| --- | --- | --- |
| none | "ללא" | No trace row: the messages only |
| Planner | "קריאות מתכנן" | The LLM call rows whose stage is `planner`, and no other call row and no code step row |
| all LLM calls | "כל קריאות ה-LLM" | Every LLM call row, and no code step row |
| code stages | "שלבי קוד" | Every LLM call row and every code step row |

Each option after "ללא" adds rows to the option before it and removes none. The closed picker SHALL show the label of the chosen option. A row shown through any option SHALL look and behave exactly as it does today: the same chip, the same modal, the error chip of a failed call, the cost pill while the costs checkbox is on. The picker SHALL NOT change the message bubbles, the message count or the "copy conversation" text.

The picker SHALL offer an option only to a viewer who may see its rows. "קריאות מתכנן" and "כל קריאות ה-LLM" SHALL be offered only to a viewer who holds `see.llm_calls`. "שלבי קוד" SHALL be offered only to a viewer who holds `see.code_steps`; for a viewer who holds `see.code_steps` and not `see.llm_calls` it SHALL show the code step rows and no call row. A viewer who holds neither permission SHALL see no picker.

The picker SHALL be on "ללא" the first time an admin opens the trace in a browser, and the chosen option SHALL be remembered per browser. A browser that stored positions of the three earlier checkboxes and no choice of the picker SHALL start on the option that shows the most of what those checkboxes showed: "שלבי קוד" when the code steps checkbox was on, else "כל קריאות ה-LLM" when the LLM calls checkbox was on, else "קריאות מתכנן" when the planner calls checkbox was on, else "ללא". A remembered option that the picker does not offer to the viewer SHALL count as "ללא".

#### Scenario: Only the planner calls
- **WHEN** a client's turn produced one `Planner` call and six `Extract Document` calls, and the admin chooses "קריאות מתכנן"
- **THEN** the trace shows the `Planner` row with its cost pill, none of the six `Extract Document` rows and no code step row

#### Scenario: All LLM calls
- **WHEN** the admin chooses "כל קריאות ה-LLM"
- **THEN** the `Planner` row and the six `Extract Document` rows all show, each once, and no code step row shows

#### Scenario: Code stages
- **WHEN** an admin who holds `see.llm_calls` and `see.code_steps` chooses "שלבי קוד"
- **THEN** every call row and every code step row shows, including the `verify_extraction` row of a file

#### Scenario: None
- **WHEN** the admin chooses "ללא"
- **THEN** no call row, no code step row and no discarded draft shows, and the picker is still shown in the toolbar

#### Scenario: Failed planner call
- **WHEN** "קריאות מתכנן" is chosen and a `planner` call ended in an error
- **THEN** its row shows with the error chip

#### Scenario: Viewer without the code steps permission
- **WHEN** a limited admin who holds `see.llm_calls` and not `see.code_steps` opens the picker
- **THEN** it offers "ללא", "קריאות מתכנן" and "כל קריאות ה-LLM", and no "שלבי קוד"

#### Scenario: Viewer without the LLM calls permission
- **WHEN** a limited admin who holds `see.code_steps` and not `see.llm_calls` chooses "שלבי קוד"
- **THEN** the picker offers "ללא" and "שלבי קוד" only, and the trace shows the code step rows and no call row

#### Scenario: Remembered choice
- **WHEN** the admin chooses "קריאות מתכנן", reloads the page and reopens a client's conversation tab
- **THEN** the picker is on "קריאות מתכנן" and only `Planner` call rows show

#### Scenario: First time
- **WHEN** an admin opens the trace in a browser that never stored a choice of the picker or a position of the earlier checkboxes
- **THEN** the picker is shown and is on "ללא"

#### Scenario: Earlier checkboxes kept
- **WHEN** an admin had the LLM calls checkbox and the code steps checkbox on before this change, and opens the trace after it
- **THEN** the picker is on "שלבי קוד"

#### Scenario: Remembered option that is no longer offered
- **WHEN** a browser remembers "שלבי קוד" and the viewer no longer holds `see.code_steps`
- **THEN** the picker is on "ללא" and no trace row shows

### Requirement: The view picker is shown to admins only
The view picker SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab. An accountant's session, and a staff member's session of an accountant, SHALL never see the picker, any of its options, or any row it shows, and the server SHALL keep refusing the trace of a conversation to a session that is not an admin's.

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no view picker, no costs checkbox, no call row, no code step row and no block are shown

#### Scenario: Staff member with a stored choice
- **WHEN** a staff member of an accountant opens a conversation in a browser where an admin earlier chose "שלבי קוד"
- **THEN** no picker and no trace row are shown, and no request for the trace of the conversation succeeds

### Requirement: Toggle names in other specs refer to the options of the view picker
Requirements and scenarios of this and of other capabilities that name the earlier trace checkboxes SHALL be read in terms of the view picker:

- "the **LLM calls** toggle is on" means: the picker is on "כל קריאות ה-LLM", or on "שלבי קוד" for a viewer who holds `see.llm_calls`.
- "the **planner calls** toggle is on" with the LLM calls toggle off means: the picker is on "קריאות מתכנן".
- "the **code steps** toggle is on" means: the picker is on "שלבי קוד".
- "the code steps toggle is on and the LLM calls toggle is off" means: the picker is on "שלבי קוד" for a viewer who holds `see.code_steps` and not `see.llm_calls`. No other viewer can reach this state.
- "the LLM calls toggle and the planner calls toggle are both off" with the code steps toggle off means: the picker is on "ללא".

#### Scenario: Discarded draft with the planner calls
- **WHEN** a run wrote a draft that a re-plan discarded, and the admin chooses "קריאות מתכנן"
- **THEN** the discarded draft shows as a grey bubble and the `Planner` call that wrote it shows as a call row, as the requirement "Discarded drafts are shown with the LLM calls" says for the planner calls toggle

#### Scenario: Chips of a cut file
- **WHEN** a requirement of another capability says that the chips of the cut-out parts show "when the admin's code-steps toggle is on", and the admin chooses "שלבי קוד"
- **THEN** the `validate_file_split` row shows its chips

### Requirement: A costs checkbox beside the view picker shows and hides the pills
The trace toolbar of the workspace conversation tab SHALL show a checkbox of its own, labelled "עלויות", beside the view picker. It SHALL NOT be an option of the picker. It SHALL be shown whenever the picker is shown to a viewer who holds `see.llm_calls`, whatever option the picker is on, the option "ללא" included. A viewer who does not hold `see.llm_calls` sees no call row and SHALL see no costs checkbox.

When the costs checkbox is off, no call row shows a cost pill; the cost SHALL still appear in the chip's hover text. The costs checkbox SHALL be on the first time an admin opens the trace in a browser, and its last position SHALL be remembered per browser, under the same stored choice as before this change.

#### Scenario: Hide the costs
- **WHEN** the admin turns the costs checkbox off
- **THEN** every cost pill disappears and the call chips stay, with the cost still in each chip's hover text

#### Scenario: Shown with no call rows
- **WHEN** the picker is on "ללא"
- **THEN** the costs checkbox is shown beside the picker, and no call row and no pill are shown

#### Scenario: Planner calls alone
- **WHEN** the picker is on "קריאות מתכנן"
- **THEN** the costs checkbox shows and hides the pills of the `Planner` rows

#### Scenario: Remembered position
- **WHEN** the admin turns the costs checkbox off, reloads the page and reopens a client's conversation tab with the picker on "כל קריאות ה-LLM"
- **THEN** the costs checkbox is still off and no pills are shown

#### Scenario: First time on
- **WHEN** an admin opens the trace in a browser that never stored a costs choice and chooses "כל קריאות ה-LLM"
- **THEN** the costs checkbox is on and the pills are shown

#### Scenario: Viewer without the LLM calls permission
- **WHEN** a limited admin who holds `see.code_steps` and not `see.llm_calls` opens a conversation
- **THEN** the picker is shown and the costs checkbox is not

## MODIFIED Requirements

### Requirement: Every LLM call row shows its cost in a pill
In the workspace conversation tab of an admin, while the **costs** checkbox is on, every LLM call row that the view picker shows SHALL show, to the right of the call chip and outside it, a small pill with the call's recorded cost in USD, formatted as the call detail modal and the admin call browser format a cost (for example `$0.0042`, `<$0.0001`, `$1.25`). The pill SHALL show the cost the call recorded at call time, never a value recomputed from today's prices. A call with no recorded cost (its model had no price when the call ran) SHALL show a pill reading `—` whose hover text says the call is unpriced. A failed call SHALL show its pill like any other call. Clicking the pill SHALL do nothing beyond what clicking the row does today; the chip SHALL keep opening the call detail modal.

#### Scenario: Priced call
- **WHEN** an admin views a conversation with the picker on "כל קריאות ה-LLM" and the costs checkbox on, and a `planner` call recorded a cost of 0.0042 USD
- **THEN** that call's row shows the chip "Planner" and, to its right, a pill reading `$0.0042`

#### Scenario: Unpriced call
- **WHEN** a call ran on a model the pricing registry did not know, so its cost is empty
- **THEN** its pill reads `—` and its hover text says the call has no price

#### Scenario: Failed call
- **WHEN** a call ended in an error after consuming tokens
- **THEN** its row shows the error chip as today and the cost pill with the recorded cost

#### Scenario: Discarded draft's call
- **WHEN** a `planner` call wrote a draft that a re-plan later discarded, and the picker is on "קריאות מתכנן"
- **THEN** its row shows the cost pill like any other call row

### Requirement: Costs are shown to admins only
The costs checkbox and the cost pills SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab. An accountant's session, and a staff member's session of an accountant, SHALL never see the checkbox, the pills, or any per-call cost, and the server SHALL keep serving per-call costs only on the admin conversation endpoint that refuses a non-admin session.

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no view picker, no costs checkbox, no call rows and no cost pills are shown

#### Scenario: Admin impersonating
- **WHEN** an admin opens the same client's conversation tab under impersonation with the picker on "כל קריאות ה-LLM"
- **THEN** the costs checkbox and the cost pills are shown

## REMOVED Requirements

### Requirement: A planner calls toggle shows the planner call rows on their own
**Reason**: The planner calls checkbox, the LLM calls checkbox and the code steps checkbox become the four options of one view picker.
**Migration**: The option "קריאות מתכנן" of the view picker shows what the planner calls checkbox showed alone. See "A view picker chooses the trace rows of the conversation". A browser that stored the checkbox keeps its view through the first-time rule of that requirement.

### Requirement: A costs toggle shows and hides the pills
**Reason**: The costs checkbox is no longer hidden while no call row is shown, and the checkboxes it sat beside are now the view picker.
**Migration**: See "A costs checkbox beside the view picker shows and hides the pills". The stored position of the checkbox is kept.
