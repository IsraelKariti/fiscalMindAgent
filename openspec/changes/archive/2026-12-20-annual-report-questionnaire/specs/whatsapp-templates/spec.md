## MODIFIED Requirements

### Requirement: The annual report agent has its own templates
The annual report agent SHALL have its own registered templates, scoped to its agent type and present in every database (seeded, not registered by hand): one `intro` template `annual_report_intro_v3` with three variables (client first name, accountant office name, tax year) and three quick-reply buttons, "בוא נתחיל" (id `start`), "אחר כך" (id `later`) and "אל תכינו לי דוח" (id `decline`); one `reopen` template `annual_report_update_v2` with two variables (client first name, office name); and one `handoff` template `annual_report_finish` with three variables (client first name, tax advisor name, tax advisor email). The intro text SHALL be the owner's text: it greets the client by name, presents the office's digital assistant ("העוזר הדיגיטלי", the one name used in every client message), says that the office starts to prepare the annual report for the tax year and that every question is therefore about that year only, and that the questions are short, mostly one tap, and take about 3 minutes. None of the three texts SHALL mention a capital declaration. Code SHALL send `annual_report_intro_v3` as the first message and `annual_report_update_v2` as every reminder, the weekly one and one the agent created (capability `weekly-reminder`). The planner SHALL be offered `annual_report_update_v2` only for an answer it must give while the 24-hour window is closed.

#### Scenario: First contact of an annual report client
- **WHEN** a never-contacted annual report client is started
- **THEN** code sends `annual_report_intro_v3`, with the three buttons, and no planner runs

#### Scenario: Closed window later in the conversation
- **WHEN** an annual report client received the intro, wrote, more than 24 hours have passed since their last message, and the office answers a question
- **THEN** the planner sees only `annual_report_update_v2`

#### Scenario: Handoff notice
- **WHEN** the collection window of an annual report client ends
- **THEN** the handoff notice is sent as `annual_report_finish`
