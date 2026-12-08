## ADDED Requirements

### Requirement: The annual report agent has its own templates
The annual report agent SHALL have its own registered templates, scoped to its agent type and present in every database (seeded, not registered by hand): one `intro` template `annual_report_intro` with three variables (client first name, accountant office name, tax year) and two quick-reply buttons, "נאסוף כאן בווצאפ" (id `start`) and "העברה ישירות למשרד" (id `decline`); one `reopen` template `annual_report_update` with two variables (client first name, office name); and one `handoff` template `annual_report_finish` with three variables (client first name, tax advisor name, tax advisor email). The intro text SHALL greet the client as the office's digital assistant, say that the office is preparing the client's annual report for the tax year and that a few short questions and the needed documents can be handled together here on WhatsApp, and say that a client who prefers to hand the documents directly to the office team may do so. None of the three texts SHALL mention a capital declaration or a questionnaire the client filled.

#### Scenario: First contact of an annual report client
- **WHEN** a never-contacted annual report client's first message is planned
- **THEN** the only template offered is `annual_report_intro` and the first message is sent as it, with the two buttons

#### Scenario: Closed window later in the conversation
- **WHEN** an annual report client received the intro, wrote, and more than 24 hours have passed since their last message
- **THEN** the planner sees only `annual_report_update`

#### Scenario: Handoff notice
- **WHEN** the collection window of an annual report client ends
- **THEN** the handoff notice is sent as `annual_report_finish`

### Requirement: A template belongs to one agent type
A template scoped to one agent type SHALL NOT be offered to the planner of another agent type, listed as hidden for it, or sent by code for a client of another agent type. When the annual report type has no usable template of the needed purpose registered, planning for that client SHALL fail with a message naming the missing purpose, exactly as for the capital declaration type; it SHALL NOT fall back to a capital declaration template.

#### Scenario: Capital declaration client
- **WHEN** the planner runs for a never-contacted capital declaration client
- **THEN** `capital_declaration_intro_v3` is offered and `annual_report_intro` is neither offered nor listed as hidden

#### Scenario: Templates not yet seeded
- **WHEN** an annual report client's first message is planned in a database that holds no intro template for the annual report agent
- **THEN** planning fails with a message that names the missing intro template, and nothing is sent
