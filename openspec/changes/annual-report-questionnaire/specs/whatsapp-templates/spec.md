## MODIFIED Requirements

### Requirement: The annual report agent has its own templates
The annual report agent SHALL have its own registered templates, scoped to its agent type and present in every database (seeded, not registered by hand): one `intro` template `annual_report_intro` with four variables (client first name, accountant office name, tax year, and the same tax year again, because the text names it in two places) and three quick-reply buttons, "בוא נתחיל" (id `start`), "אחר כך" (id `later`) and "אל תכינו לי דוח" (id `decline`); one `reopen` template `annual_report_update` with two variables (client first name, office name); and one `handoff` template `annual_report_finish` with three variables (client first name, tax advisor name, tax advisor email). The intro text SHALL be the office's text: it greets the client by name, presents the office's digital agent ("הסוכן הדיגיטלי"), says that the office starts to prepare the annual report for the tax year, that there is one questionnaire per household so a married client answers for the spouse too, that every question is about the tax year, and that the questions are short, mostly one tap, and take about 3 minutes. None of the three texts SHALL mention a capital declaration. Code SHALL send `annual_report_intro` as the first message and `annual_report_update` as every reminder, the weekly one and one the agent created (capability `weekly-reminder`). The planner SHALL be offered `annual_report_update` only for an answer it must give while the 24-hour window is closed.

#### Scenario: First contact of an annual report client
- **WHEN** a never-contacted annual report client is started
- **THEN** code sends `annual_report_intro`, with the three buttons, and no planner runs

#### Scenario: Closed window later in the conversation
- **WHEN** an annual report client received the intro, wrote, more than 24 hours have passed since their last message, and the office answers a question
- **THEN** the planner sees only `annual_report_update`

#### Scenario: Handoff notice
- **WHEN** the collection window of an annual report client ends
- **THEN** the handoff notice is sent as `annual_report_finish`
