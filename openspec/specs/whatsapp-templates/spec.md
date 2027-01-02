# whatsapp-templates Specification

## Purpose
Which approved WhatsApp template the agent may send to a client when the 24-hour window is closed, how templates are registered with a purpose, and what happens when no template fits the client's situation.

## Requirements

### Requirement: The platform's intro template offers a decline button
The declaration-of-capital agent SHALL have exactly one `intro` template, `capital_declaration_intro_v3`, with three variables (client first name, accountant office name, declaration year), present in every database (seeded, not registered by hand). Its text SHALL greet the client as the office's digital assistant, thank them for the questionnaire for the capital declaration as of 31.12 of the year, say that the next step is gathering the required documents and that, to save the client time, it can be done together here on WhatsApp securely, step by step and at the client's pace, and say that a client who prefers to hand the documents directly to the office team may do so ("no problem"). It SHALL carry two quick-reply buttons: "נאסוף כאן בווצאפ" (id `start`) and "העברה ישירות למשרד" (id `decline`). The former intro templates, `capital_declaration_intro` and `capital_declaration_intro_v2`, SHALL NOT exist in any database after this change, so the planner is never offered them.

#### Scenario: First contact goes out as the v3 intro
- **WHEN** a never-contacted client's first message is planned
- **THEN** the only template offered is `capital_declaration_intro_v3` and the first message is sent as it, with the two buttons

#### Scenario: Old intros gone
- **WHEN** an admin lists the registered templates after the deploy
- **THEN** `capital_declaration_intro` and `capital_declaration_intro_v2` are absent and `capital_declaration_intro_v3` is listed with purpose `intro`

#### Scenario: Timeline shows the body
- **WHEN** the accountant opens the timeline of a client whose v3 intro was sent
- **THEN** the message bubble shows the rendered body text with the client's name, the office name and the year filled in

### Requirement: Every template has a purpose
Every registered WhatsApp template SHALL carry a purpose: `intro` (the first contact with a client who has never received a message), `reopen` (a later contact outside the 24-hour window, when the conversation is already in progress), or `handoff` (the fixed notice a client receives after the agent stopped at the end of the collection window). Registering a template SHALL accept the purpose and SHALL default it to `reopen`. The platform's `capital_declaration_intro` template SHALL have purpose `intro`. The template listing SHALL show each template's purpose.

#### Scenario: Registering a re-engagement template
- **WHEN** an admin registers an approved template without naming a purpose
- **THEN** the template is stored with purpose `reopen` and the listing shows it as `reopen`

#### Scenario: Registering an intro template
- **WHEN** an admin registers an approved template with purpose `intro`
- **THEN** the template is stored with purpose `intro`

#### Scenario: Registering a handoff template
- **WHEN** an admin registers an approved template with purpose `handoff`
- **THEN** the template is stored with purpose `handoff`

### Requirement: Only the templates usable for this client are offered
When the planner runs for a client whose 24-hour window is closed, it SHALL be offered only the templates usable for that client: `intro` templates while no message has ever been delivered to the client, `reopen` templates once at least one message was delivered. A `handoff` template SHALL never be offered to the planner and SHALL NOT count as a usable template for any client. The prompt SHALL state that templates of the other purpose exist but are hidden and why, so the planner does not look for them. The prompt SHALL tell the planner that a `reopen` template only announces that there is an update, and that the first free-form message after the client replies carries the real content.

#### Scenario: Conversation in progress, window closed
- **WHEN** the client received the intro and later wrote, and more than 24 hours have passed since the client's last message
- **THEN** the planner sees only `reopen` templates, the intro is listed as hidden ("already sent"), and the scheduled draft is a `reopen` template

#### Scenario: First contact
- **WHEN** the client has never received any message
- **THEN** the planner sees only `intro` templates and the first message goes out as the intro

#### Scenario: Intro delivered, client never answered
- **WHEN** the client received the intro, never wrote, and the planner runs again
- **THEN** the planner sees only `reopen` templates and the reminder goes out as a `reopen` template, not as the intro again

#### Scenario: Handoff template never offered
- **WHEN** the planner runs for any client while `finish_conversation` is registered
- **THEN** the template is not among the offered ones, and an answer that names it is rejected like any template of the wrong purpose

#### Scenario: Only a handoff template is registered for the situation
- **WHEN** the window is closed, a message was already delivered to the client, and the registered templates are the intro and the handoff one only
- **THEN** the planner is not called and the recorded reason says that no `reopen` template is registered

### Requirement: A template of the wrong purpose is rejected
If the planner answers with a template that is not usable for the client, the `validate_message` gate SHALL reject the answer in its `business_rules` check with a note naming the template and the reason (the intro was already delivered to this client / the client has not had the first contact yet), and the planner SHALL get the usual corrective retry.

#### Scenario: Intro chosen after first contact
- **WHEN** a message was already delivered to the client and the planner's answer names the `intro` template
- **THEN** the answer is rejected, the `validate_message` row shows `business_rules` failed with a note saying the intro was already delivered, and no message is scheduled

### Requirement: No usable template means no planner run
When the 24-hour window is closed and no template usable for the client is registered, the planner SHALL NOT run. The cycle SHALL fail loudly as it does today when no template exists at all (drafting failed, manual retry), with a reason that names the missing purpose (`reopen` or `intro`). The planner SHALL NOT be asked to write a message no channel can carry.

#### Scenario: Reopen template not yet registered
- **WHEN** the window is closed, a message was already delivered to the client, and only `intro` templates are registered
- **THEN** the planner is not called, the client shows the drafting-failed state, and the recorded reason says that no `reopen` template is registered

### Requirement: The platform offers a re-engagement template
The declaration-of-capital agent SHALL have an approved `reopen` template, `capital_declaration_update`, with two variables (client first name, accountant office name), present in every database (seeded, not registered by hand). Its text SHALL only greet the client as the office's digital assistant, say that we would like to continue from where we stopped in collecting the documents for the capital declaration, and ask the client to reply here that they are ready so we continue. It SHALL NOT restate the intro, mention the questionnaire, name any document, or claim to have an update.

#### Scenario: Template body
- **WHEN** the planner renders `capital_declaration_update` for client "ישראל" of office "אריה רותם"
- **THEN** the message greets ישראל as the office's digital assistant, says we would like to continue from where we stopped in collecting the documents for the capital declaration, and asks to reply here when ready, and nothing else

### Requirement: The platform offers a handoff template
The declaration-of-capital agent SHALL have an approved `handoff` template, `finish_conversation`, with three variables (client first name, tax advisor name, tax advisor email), present in every database (seeded, not registered by hand). Its text SHALL greet the client, say that the document collection for the capital declaration here on WhatsApp has ended and the conversation here is closed, say that the documents received are forwarded to the named tax advisor, give the advisor's email address for questions and further documents, and thank the client for the cooperation. It SHALL carry no buttons and SHALL NOT ask the client to reply.

#### Scenario: Template body
- **WHEN** `finish_conversation` is rendered for client "ישראל", advisor "דנה לוי" and email dana@office.example
- **THEN** the message greets ישראל, says the collection on WhatsApp ended and the conversation is closed, names דנה לוי as the tax advisor who receives the documents, gives dana@office.example, and ends with thanks

#### Scenario: Listed with its purpose
- **WHEN** an admin lists the registered templates after the deploy
- **THEN** `finish_conversation` is listed with purpose `handoff`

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

### Requirement: The planner reads the templates in a section of their own
The planner's input SHALL list the WhatsApp templates in a section named `WHATSAPP TEMPLATES`: the templates usable for the client, each with its template id, name, purpose, body and number of variables, and under a heading of their own the templates that are not usable for the client, each with the reason. The section SHALL be present whenever the WhatsApp channel of the client is usable, also when the 24-hour window is open. The section SHALL NOT show the state of the 24-hour window or any other fact that depends on the time of the run.

The `WHATSAPP CHANNEL` section SHALL show only the state of the channel: that the client agreed to receive WhatsApp messages, whether the 24-hour window is open, and until when. It SHALL NOT list templates. When the window is closed it SHALL say that only the approved templates of the `WHATSAPP TEMPLATES` section may be sent.

The system instructions and the description of the template tool SHALL tell the agent to take the template id from the `WHATSAPP TEMPLATES` section. The input-safety rule SHALL name `WHATSAPP TEMPLATES` among the sections that the platform itself writes.

#### Scenario: Closed window
- **WHEN** the planner runs for a client whose 24-hour window is closed and who has one usable template and one hidden template
- **THEN** the WHATSAPP TEMPLATES section lists the usable template with its id and the hidden one under the heading of templates not usable for this client, and the WHATSAPP CHANNEL section says the window is closed and names the WHATSAPP TEMPLATES section

#### Scenario: Open window
- **WHEN** the planner runs for a client whose 24-hour window is open
- **THEN** the WHATSAPP TEMPLATES section is still in the input with the same text as when the window is closed, and the WHATSAPP CHANNEL section says until when free-form messages are allowed

#### Scenario: No usable channel
- **WHEN** the WhatsApp channel of the client is not usable
- **THEN** the input has no WHATSAPP TEMPLATES section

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
