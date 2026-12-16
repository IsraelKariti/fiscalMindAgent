## MODIFIED Requirements

### Requirement: Each agent type has its own fixed planner tool list
The planner of the annual report type SHALL be offered the same tools in the same order on every request: the seventeen tools of the capability `annual-report-planner-tools`, with their names, order and parameters. It SHALL NOT be offered a tool for a cost or a vehicle stated in the chat, and a call to one SHALL be rejected as an unknown tool. The capital declaration planner's tool list, tool definitions and system prompt SHALL be unchanged by this change; it SHALL NOT be offered a tool that records an intake answer, nor the reminder tools. For the annual report type, the two message tools SHALL have no send time. No tool that ends the run SHALL carry a parameter about reminders: the three reminder tools are calls of their own (capability `weekly-reminder`).

#### Scenario: Annual report request
- **WHEN** the planner runs for an annual report client
- **THEN** the request offers exactly the seventeen tools of `annual-report-planner-tools`, in that order

#### Scenario: Capital declaration request unchanged
- **WHEN** the planner runs for a capital declaration client after this change
- **THEN** the offered tools and the system prompt are identical, character for character, to those before the change

#### Scenario: No send time to choose
- **WHEN** the planner of the annual report type ends a run with a message
- **THEN** the call holds only the text or the template, and the reasoning: no send time and no reminder parameter
