## MODIFIED Requirements

### Requirement: The planner answers with tool calls
The `generate_message` stage SHALL offer the model a set of tools and SHALL run a tool loop on every model provider the admin can select for this stage (Gemini, Anthropic, OpenAI): the system sends the prompt; the model answers with zero or more tool calls and optional text; the system judges and executes every call of the turn and sends each call its real result text; the model answers again. The loop SHALL end when a turn contains a terminal call (`send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`) that was accepted, when a turn contains no call (see "A run ends with exactly one ending"), or when the turn cap is reached. The tool choice SHALL be left to the model (not forced), so a turn may be text only. The calls of all turns, in order, with their results, SHALL form one planner run and one LLM call record with the summed token usage. On Anthropic and Gemini the turn's results SHALL be sent as that provider's tool-result messages; on OpenAI as function-call outputs continuing the previous response. Text the model writes in a turn SHALL be stored on the call record and SHALL NOT be sent to the client.

#### Scenario: A file is tied and answered in one run
- **WHEN** the client sends one file and the model's first turn is `tie_file(F, D)`
- **THEN** the system ties the file, verifies it, answers the call with the verdict text, and the model's next turn calls `send_whatsapp_text` with a reply that reflects the verdict; the run ends there and the trace shows one planner run

#### Scenario: Several calls in one turn on Anthropic
- **WHEN** an Anthropic model answers one turn with `set_required(...)`, `tie_file(F1, D1)` and `tie_file(F2, D2)`
- **THEN** the system executes the three calls in that turn, verifies both files, and returns three results in one tool-result message before the model's next turn

#### Scenario: One call per turn on OpenAI
- **WHEN** an OpenAI reasoning model answers `tie_file(F, D)` alone, then `send_whatsapp_text(...)` alone
- **THEN** the first turn's result is the verdict of F, the second turn ends the run, and the two turns form one call record with two turns

#### Scenario: OpenAI reaches conclude on a later turn
- **WHEN** an OpenAI model answers the first turn with set_required only, the second turn with tie_file only and the third turn with send_whatsapp_text
- **THEN** each turn is answered with its calls real results (the resolution outcome, then the verdict), the third turn ends the run, and the three turns form one planner run

#### Scenario: OpenAI never concludes
- **WHEN** an OpenAI model makes twelve turns and none of them is an accepted terminal call
- **THEN** the system stops asking, the run fails, and the failure is recorded with the calls made

#### Scenario: Follow-up answer with a message
- **WHEN** the model answers with the single call send_whatsapp_text(text, send_at: "asap", reasoning)
- **THEN** the call is accepted, the stored draft is a WhatsApp free-form message with that text sent as soon as possible, and the run ends

#### Scenario: Collecting answer in one turn
- **WHEN** the model answers one turn with tie_file(F, D) and set_required(R, not_required, quote) and no message
- **THEN** both calls are applied in that turn, the tie is verified and its verdict returned with the resolution outcome, and the model writes the message in its next turn

#### Scenario: Model answers in text only
- **WHEN** the model returns no tool call and no terminal call was accepted yet
- **THEN** the system sends one corrective turn naming the five terminal tools; a second text-only turn fails the run

#### Scenario: Run ends waiting
- **WHEN** the model answers with the single call `wait(reason)`
- **THEN** the call is accepted, no draft is stored and nothing is scheduled, and the run ends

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
- `state_vehicle`, `retire_document`, `set_company`, `ask_team(question, reason)`, `document_fetch(action, provider, document_keys)`: parameters unchanged.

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

### Requirement: Only the tools this call can use are offered
Before each planner run the system SHALL build the tool set from the full set minus the tools the client cannot use: the checklist tools (`set_required`, `add_instance`, `state_cost`, `state_vehicle`, `retire_document`, `set_company`) when the agent has no intake; `document_fetch` when no fetch provider is offered. The five terminal tools, `mark_collected`, `tie_file` and `ask_team` SHALL always be offered. There SHALL be no reduced set for a run after a verification batch. A call naming a tool that was not offered SHALL fail the `tool_calls` check and SHALL be answered with a result saying so.

#### Scenario: Run after a fetch delivery
- **WHEN** the planner runs after a website fetch delivered and verified documents
- **THEN** the request carries `tie_file` and `mark_collected` like any other run, and the VERIFICATION RESULTS section of the prompt lists the fetched documents' verdicts

#### Scenario: Capital declaration without a fetch offer
- **WHEN** the planner runs for a capital-declaration client to whom no fetch provider is offered
- **THEN** the request carries every tool except document_fetch

#### Scenario: After-verification cycle
- **WHEN** the planner runs after a fetch-delivery batch was verified
- **THEN** the request carries the same tool set as any other run, including mark_collected and tie_file

#### Scenario: Wait is always offered
- **WHEN** the planner runs for any client, with or without an open question to the team
- **THEN** the request carries `wait`

### Requirement: A follow-up answer carries one WhatsApp message and no channel choice
There SHALL be no channel tool or email tool; the code derives the channel (always WhatsApp) and the message kind from which send tool was called, and the planner prompt SHALL NOT describe the email channel. A planner run SHALL end with exactly one accepted terminal call: one message (`send_whatsapp_text` or `send_whatsapp_template`), or `goal_complete`, or `client_declined`, or `wait`. After an accepted terminal call the loop stops; any further call in the same turn SHALL be refused and recorded. A second message call in the same turn SHALL be refused with a result saying one message per run. When a turn contains no call and no terminal call was accepted yet, the system SHALL send the model one corrective turn stating that the run has no ending yet, that its text is not sent to the client, and naming the five terminal tools; the corrective turn SHALL say that a run without a message is valid only as `wait` with its reason, and that a message which can still move the collection forward is scheduled instead. If the next turn still ends without an accepted terminal call, the run SHALL fail and the failure SHALL be recorded. `goal_complete` SHALL be accepted only when every row is settled (otherwise refused with the reason, as the premature decision was). `client_declined` SHALL be refused when the same run already tied a file, changed the checklist or scheduled a message. `wait` SHALL be accepted or refused under the rules of "The agent may end a run waiting".

#### Scenario: Message written as text
- **WHEN** the model's turn is text only, holding what looks like the WhatsApp message, and no terminal call was accepted
- **THEN** the system answers with the corrective turn, and the model's next turn calls `send_whatsapp_text` with that text

#### Scenario: Two text-only turns
- **WHEN** the model answers text only twice in a row
- **THEN** the run fails, the `validate_message` row of the last turn has `ending` failed, and no message is scheduled

#### Scenario: Goal complete too early
- **WHEN** the model calls `goal_complete` while a row is still pending
- **THEN** the call is refused with a result naming the pending row, and the run goes on

#### Scenario: Goal complete on a settled list
- **WHEN** every row is approved, stated, not required or retired, the client was never asked to confirm the list, and the model calls `goal_complete`
- **THEN** the call is accepted, the goal is complete and the run ends

#### Scenario: Template message outside the window
- **WHEN** the window is closed and the model calls send_whatsapp_template naming an approved template with the right number of variables
- **THEN** the call is accepted, the scheduled draft is a WhatsApp template message rendered from that template, and the run ends

#### Scenario: Free text outside the window
- **WHEN** the window is closed and the model calls send_whatsapp_text
- **THEN** the call is refused with a result saying only a template may be sent outside the window, and the run goes on

#### Scenario: Wait refused, then a message
- **WHEN** the model ties a received file, calls `wait`, and after the refusal calls `send_whatsapp_text` with the result of the file
- **THEN** the `wait` call is recorded as refused, the message is scheduled, and the run ends on the message

## ADDED Requirements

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
