## ADDED Requirements

### Requirement: The options of the trace view picker are the parts of the two trace permissions
In the sample of the app, the conversation tab of a client SHALL draw the view picker of the trace with its options shown side by side, not as a closed dropdown. The options "קריאות מתכנן" and "כל קריאות ה-LLM" SHALL be parts of the permission `see.llm_calls`, and the option "שלבי קוד" SHALL be a part of the permission `see.code_steps`. The option "ללא" and the costs checkbox SHALL be drawn as they are and SHALL be no control of a permission.

A press on an option in the sample SHALL choose its permission for the bar above the sample and SHALL NOT change which rows the conversation of the sample shows. The conversation of the sample SHALL show every LLM call row and every code step row of its fictional client, in their blocks, whatever the person of the page holds.

#### Scenario: The person holds the LLM calls and not the code steps
- **WHEN** a full admin opens the conversation of the fictional client in the sample, for a person who holds `see.llm_calls` and not `see.code_steps`
- **THEN** the options "קריאות מתכנן" and "כל קריאות ה-LLM" carry the purple frame, and the option "שלבי קוד" is grey with a broken line

#### Scenario: A press on an option
- **WHEN** the full admin presses the option "שלבי קוד"
- **THEN** the bar names the permission to see the code steps with its switch, the option gets the green frame, and the rows of the conversation do not change

#### Scenario: One permission, two options
- **WHEN** the full admin presses "קריאות מתכנן" and gives the permission with the switch of the bar
- **THEN** both "קריאות מתכנן" and "כל קריאות ה-LLM" carry the purple frame
