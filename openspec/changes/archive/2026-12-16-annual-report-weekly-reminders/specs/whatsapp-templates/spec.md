## MODIFIED Requirements

### Requirement: The annual report agent has its own templates
The annual report agent SHALL have its own registered templates, scoped to its agent type and present in every database (seeded, not registered by hand): one `intro` template `annual_report_intro` with three variables (client first name, accountant office name, tax year) and two quick-reply buttons, "נאסוף כאן בווצאפ" (id `start`) and "העברה ישירות למשרד" (id `decline`); one `reopen` template `annual_report_update` with two variables (client first name, office name); and one `handoff` template `annual_report_finish` with three variables (client first name, tax advisor name, tax advisor email). The intro text SHALL greet the client as the office's digital assistant, say that the office is preparing the client's annual report for the tax year and that a few short questions and the needed documents can be handled together here on WhatsApp, and say that a client who prefers to hand the documents directly to the office team may do so. None of the three texts SHALL mention a capital declaration or a questionnaire the client filled. Code SHALL send `annual_report_intro` as the first message and `annual_report_update` as every reminder, the weekly one and one the agent created (capability `weekly-reminder`). The planner SHALL be offered `annual_report_update` only for an answer it must give while the 24-hour window is closed.

#### Scenario: First contact of an annual report client
- **WHEN** a never-contacted annual report client is started
- **THEN** code sends `annual_report_intro`, with the two buttons, and no planner runs

#### Scenario: Closed window later in the conversation
- **WHEN** an annual report client received the intro, wrote, more than 24 hours have passed since their last message, and the office answers a question
- **THEN** the planner sees only `annual_report_update`

#### Scenario: Handoff notice
- **WHEN** the collection window of an annual report client ends
- **THEN** the handoff notice is sent as `annual_report_finish`
