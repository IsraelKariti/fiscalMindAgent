## MODIFIED Requirements

### Requirement: A template belongs to one agent type
A template scoped to one agent type SHALL NOT be offered to the planner of another agent type, listed as hidden for it, or sent by code for a client of another agent type, with one exception: the formless capital declaration type (`capital_declaration_formless`) SHALL use the capital declaration's `reopen` template and `handoff` template as its own. The formless type SHALL NOT be offered the capital declaration's `intro` template and SHALL NOT have it listed as hidden, and the capital declaration type SHALL NOT be offered the formless type's `intro` template. When the annual report type or the formless capital declaration type has no usable template of the needed purpose registered, planning for that client SHALL fail with a message naming the missing purpose, exactly as for the capital declaration type; the annual report type SHALL NOT fall back to a capital declaration template, and the formless type SHALL NOT fall back to the capital declaration's `intro` template.

#### Scenario: Capital declaration client
- **WHEN** the planner runs for a never-contacted capital declaration client
- **THEN** `capital_declaration_intro_v3` is offered and `annual_report_intro` is neither offered nor listed as hidden

#### Scenario: Templates not yet seeded
- **WHEN** an annual report client's first message is planned in a database that holds no intro template for the annual report agent
- **THEN** planning fails with a message that names the missing intro template, and nothing is sent

#### Scenario: Formless client, first contact
- **WHEN** the planner runs for a never-contacted client of the formless capital declaration type
- **THEN** `capital_declaration_formless_intro` is the only template offered, and `capital_declaration_intro_v3` is neither offered nor listed as hidden

#### Scenario: Formless client, later contact
- **WHEN** the planner runs for a client of the formless type who received a message and whose 24-hour window is closed
- **THEN** `capital_declaration_update` is offered

#### Scenario: Formless client, handoff
- **WHEN** the collection window of a client of the formless type ends
- **THEN** the handoff notice is sent as `finish_conversation`

#### Scenario: Formless intro not yet seeded
- **WHEN** the first message of a client of the formless type is planned in a database that holds no intro template for that type
- **THEN** planning fails with a message that names the missing intro template, and nothing is sent

## ADDED Requirements

### Requirement: The formless capital declaration agent has its own intro template
The formless capital declaration agent SHALL have exactly one `intro` template, `capital_declaration_formless_intro`, scoped to its agent type, with three variables (client first name, accountant office name, declaration year), present in every database (seeded, not registered by hand) once Meta approved it. Its text SHALL greet the client as the office's digital assistant, say that the office is preparing the client's capital declaration as of 31.12 of the year, say that the assistant can go over a few short questions about the client's assets and debts and gather the needed documents here on WhatsApp, step by step and at the client's pace, and say that a client who prefers to hand the documents directly to the office team may do so. It SHALL NOT mention a questionnaire or a form. It SHALL carry two quick-reply buttons: a start button (id `start`) and "העברה ישירות למשרד" (id `decline`). A tap on the decline button SHALL be handled as a tap on the capital declaration intro's decline button.

#### Scenario: First contact goes out as the formless intro
- **WHEN** a never-contacted client of the formless type gets its first message
- **THEN** the message is sent as `capital_declaration_formless_intro` with the two buttons, and its text holds no word of a questionnaire

#### Scenario: Decline button
- **WHEN** a client of the formless type taps "העברה ישירות למשרד"
- **THEN** the client is paused and marked declined, receives the one fixed acknowledgement, and the accountant is emailed, with no planner run

#### Scenario: Timeline shows the body
- **WHEN** the accountant opens the timeline of a client whose formless intro was sent
- **THEN** the message bubble shows the rendered body text with the client's name, the office name and the year filled in
