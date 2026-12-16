## MODIFIED Requirements

### Requirement: Each agent type has its own fixed planner tool list
The planner of the annual report type SHALL be offered the same tools in the same order on every request: the eighteen tools of the capability `annual-report-planner-tools`, with their names, order and parameters. It SHALL NOT be offered a tool for a cost or a vehicle stated in the chat, and a call to one SHALL be rejected as an unknown tool. The capital declaration planner's tool list, tool definitions and system prompt SHALL be unchanged by this change; it SHALL NOT be offered a tool that records an intake answer, nor the reminder tools. For the annual report type, the two message tools and the questionnaire tool SHALL have no send time. No tool that ends the run SHALL carry a parameter about reminders: the three reminder tools are calls of their own (capability `weekly-reminder`).

#### Scenario: Annual report request
- **WHEN** the planner runs for an annual report client
- **THEN** the request offers exactly the eighteen tools of `annual-report-planner-tools`, in that order

#### Scenario: Capital declaration request unchanged
- **WHEN** the planner runs for a capital declaration client after this change
- **THEN** the offered tools and the system prompt are identical, character for character, to those before the change

#### Scenario: No send time to choose
- **WHEN** the planner of the annual report type ends a run with a message
- **THEN** the call holds only the text or the template, and the reasoning: no send time and no reminder parameter

### Requirement: Rare cases go to the tax advisor
The annual report agent SHALL NOT ask every client about rare situations (kibbutz member, farm, trust, oil partnership units, research and development investment, electricity production facility, scientific research funding, a transaction with a related party abroad, reportable tax planning, a contractor's finished project, artists' and lecturers' fees, commemoration expenses). When the client mentions one, also in the free text of a questionnaire answer, the agent SHALL ask the team what to collect, tell the client it is checking with the office, and add what the team names as an "other documents" item. A document the client mentions that belongs to no type SHALL likewise become an "other documents" item. The "other documents" item SHALL be settled as not required only after the questionnaire summary is approved and the client confirmed there is nothing more.

#### Scenario: Solar roof
- **WHEN** the client writes that they sell electricity from a solar roof
- **THEN** one team question is opened about it, the client is told the office is being consulted, and the other questions go on

#### Scenario: Prize in the other income answer
- **WHEN** the client answered the other income question with "זכיתי בפיס" and approved the summary
- **THEN** the agent asks the team what to collect for it, and goes on with the documents meanwhile

#### Scenario: Team names a document
- **WHEN** the tax advisor answers that the yearly certificate from the electricity company is needed
- **THEN** the list gains an "other documents" item named for that certificate and the agent asks the client for it
