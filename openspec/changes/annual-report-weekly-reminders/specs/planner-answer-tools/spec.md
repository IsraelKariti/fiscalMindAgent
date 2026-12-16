## MODIFIED Requirements

### Requirement: The tool set and its parameters
The tools offered SHALL be exactly these, with these parameters; every parameter SHALL be required; "none" SHALL be the empty value of the parameter's type (an empty string for text, an empty list for a list, `0` for a number); no parameter SHALL admit null and no parameter SHALL be a list of objects or an object inside an object. There SHALL be no `conclude` tool, no `attestation` tool and no decision label.

- `send_whatsapp_text(text, send_at, reasoning)`: a free-form WhatsApp message, its send time (`"YYYY-MM-DD HH:MM"` in the accountant's timezone, or `asap`) and a short reasoning. Terminal.
- `send_whatsapp_template(template_id, variables, send_at, reasoning)`: an approved template, its variables (list of text), the send time and a short reasoning. Terminal.
- `goal_complete(reasoning)`: every checklist row is settled; the system sends the fixed closing message. Terminal.
- `client_declined(reasoning)`: the client refused the WhatsApp collection in words; the system sends the fixed acknowledgement. Terminal.
- `wait(reason)`: the agent writes nothing now; no message is sent and nothing is scheduled, until the client writes or the office acts. `reason` is one short sentence in the agent's own words, shown to the accountant. Terminal.
- `mark_collected(document_id)`: a required-document row the client provided without a file in this thread (claimed).
- `tie_file(file_id, document_id, evidence_message_id, evidence_quote)`: a received file is this required document; the evidence pair is empty when code can confirm the match itself. The result is the verification verdict.
- `set_required(document_id, resolution, evidence_message_id, evidence_quote)`: `resolution` one of `required`, `not_required`; the evidence is the client's own words.
- `add_instance(anchor_document_id, name, description, already_provided, file_ids, paper_key, evidence_message_id, evidence_quote, proven_by_file_id)`: one concrete item under a catalog row; `paper_key` one of the catalog papers or empty; exactly one of the evidence pair or `proven_by_file_id` is non-empty. The result names the created row's id; with `file_ids` it also carries each file's verdict.
- `state_cost(document_id, instance_name, amount, currency, evidence_message_id, evidence_quote)`: a purchase cost the client stated in the chat, for an existing item (`document_id` set, `instance_name` empty) or for an item added in the same turn (`document_id` empty, `instance_name` equal to that `add_instance` call's `name`); an item added in an earlier turn is named by the id its result returned.
- `state_vehicle`, `retire_document`, `set_company`, `ask_team(question, reason)`, `document_fetch(action, provider, document_keys)`: parameters unchanged. The annual report type SHALL differ in three tools: its `send_whatsapp_text` and `send_whatsapp_template` have no `send_at`, and these two and `wait` carry `next_reminder`, `next_reminder_reason` and `only_office_question_left` (capability `annual-report-agent`).

#### Scenario: Cost of a new item in the same turn
- **WHEN** the model calls `add_instance(anchor_document_id: R, name: "דירה ברחוב הרצל", ..., paper_key: "cost_declaration")` and `state_cost(document_id: "", instance_name: "דירה ברחוב הרצל", ...)` in the same turn
- **THEN** the item is created with that stated cost, as before

#### Scenario: Cost of an item added in an earlier turn
- **WHEN** an earlier turn's `add_instance` result returned the new row's id N and a later turn calls `state_cost(document_id: N, instance_name: "", ...)`
- **THEN** the cost is stated on row N

#### Scenario: Attestation is called
- **WHEN** the model calls a tool named `attestation`
- **THEN** the call fails the `tool_calls` check and its result says the tool does not exist

#### Scenario: Conclude is called
- **WHEN** the model calls a tool named `conclude`
- **THEN** the call fails the `tool_calls` check and its result says the tool does not exist and names the five terminal tools

#### Scenario: Cost of a new item in the same answer
- **WHEN** the model calls add_instance and state_cost for the same new item in one turn, naming it by instance_name
- **THEN** the item is created with that stated cost, as it was in one answer before this change

#### Scenario: Stated cost names an unknown item
- **WHEN** the model calls state_cost with an empty document_id and an instance_name that no add_instance call of the same turn uses
- **THEN** the call is refused with a result naming the instance name and saying that an item added in an earlier turn is named by the id its result returned

#### Scenario: Empty value instead of null
- **WHEN** the model calls tie_file with an empty evidence_message_id and an empty evidence_quote for a file whose company code confirms
- **THEN** the call is read as "no evidence given" and the match is accepted on code evidence alone

### Requirement: The agent may end a run waiting
The planner SHALL be able to end a run with `wait(reason)`: no message is written, nothing is scheduled, and the agent sends the client nothing by itself until a later run decides otherwise. The wait SHALL be a general decision of the agent: code SHALL NOT require an open question to the team or any other state of the client, and SHALL NOT judge the reason beyond requiring a non-empty text. The wait SHALL have no end date: the system SHALL NOT start a planner run because time passed. The next run SHALL start only from the triggers that exist today (the client wrote, a question to the team was closed, a resume, a manual redraft, a fetch delivery), and the collection due date SHALL still pause the client and hand it to the accountant. The wait SHALL be the choice of that one run and SHALL NOT lock the conversation: every later planner run SHALL decide again between an immediate reply, a future follow-up and waiting again.

The system SHALL refuse a `wait` call, answering the call with the reason, and the run goes on after a refusal, when:

- the run already ended;
- the reason is empty;
- the same run asked the team (the client must first be told that the office is being consulted);
- the same run tied a file, marked a document collected, changed the checklist or set a document-fetch step (the client must be told the result);
- the accountant started the run with the manual redraft (a message was asked for).

The agent's instructions SHALL say when to wait: a message now would tell the client nothing new and ask for nothing useful, because the next step is in someone else's hands and the client is not waiting for a reply. They SHALL name the reasons the agent may use, as examples and not as a closed list: everything left depends on an open question to the team; the client asked not to be reminded and said they will write when they have the missing items. They SHALL say when not to wait: a message can still move the collection forward; the client asked or sent something; the client named a time ("remind me next week"), which is a scheduled message. A bare acknowledgement ("ok", "thanks") SHALL NOT need a reply.

An accepted wait SHALL be recorded on the client's trace as a `wait` step with the reason, and SHALL mark the client as waiting, with the reason, until the next planner run starts.

For an annual report client, `wait` SHALL mean only that the client's last message needs no answer. It SHALL NOT stop the weekly reminder (capability `weekly-reminder`), unless the call also says that an open question to the office is the only thing left; it may move the next reminder for a specific reason. The instructions of that type SHALL name no other reason to hold the reminders.

#### Scenario: Waiting for the team
- **WHEN** a question to the team is open, the client was told the office is being consulted, the holding message was delivered, everything left depends on the answer, and the planner runs again
- **THEN** the run ends with `wait`, its reason says the agent waits for the team's answer, and no message is scheduled

#### Scenario: Waiting without a team question
- **WHEN** no question to the team is open and the client wrote "stop reminding me, I will send the papers when I have them", the agent confirmed, and the planner runs after the confirmation was delivered
- **THEN** the run ends with `wait`, its reason says the client asked for no reminders and will write, and the call is accepted

#### Scenario: The client acknowledges
- **WHEN** the agent's last run ended with `wait` and the client writes "ok"
- **THEN** the run ends with `wait` again and no reply is sent to the acknowledgement

#### Scenario: The client asks something during the wait
- **WHEN** the agent is waiting and the client asks whether a photo of a bank confirmation is acceptable
- **THEN** the run ends with a message that answers the question, sent as soon as possible; after it is delivered the next run decides again and may end with `wait`

#### Scenario: The client asks for a reminder during the wait
- **WHEN** the agent is waiting and the client writes that he remembered another bank account and asks to be reminded tomorrow to send its confirmation
- **THEN** the item is added on his words, the run ends with a message that confirms, the next run schedules tomorrow's reminder for that item, and the agent waits again only when no message can move the collection forward

#### Scenario: Nothing special, items missing
- **WHEN** no question to the team is open, the client asked for nothing, and two documents are still missing
- **THEN** the run ends with a scheduled reminder, as today, and not with `wait`

#### Scenario: Time passes during the wait
- **WHEN** the agent's last run ended with `wait` and five days pass with no client message and no office action
- **THEN** no planner run starts and the client receives nothing

#### Scenario: Due date during the wait
- **WHEN** the agent's last run ended with `wait` and the collection due date passes
- **THEN** the client is paused and handed to the accountant, as for any client

#### Scenario: Wait in the run that asked the team
- **WHEN** the model calls `ask_team` and `wait` in the same run
- **THEN** the question is stored and the `wait` call is refused with a result saying the client must first be told that the office is being consulted

#### Scenario: Wait after a file
- **WHEN** the model ties a received file in a run and then calls `wait`
- **THEN** the tie stands and the `wait` call is refused with a result saying the client must be told the result of the file

#### Scenario: Wait after the accountant asked for a message
- **WHEN** the accountant presses the control that makes a waiting agent write now, and the model calls `wait`
- **THEN** the call is refused with a result saying the accountant asked for a message, and the run ends with a message

#### Scenario: Annual report client acknowledges
- **WHEN** an annual report client with two missing documents writes "ok" and the run ends with `wait`
- **THEN** no answer is sent, and the weekly reminder is scheduled for 7 days later

#### Scenario: Annual report client during an office question
- **WHEN** the office question is the only thing left, the client writes "ok", and the run ends with `wait` that says so
- **THEN** no answer is sent, no reminder is scheduled, and the workspace shows that the agent waits for the office
