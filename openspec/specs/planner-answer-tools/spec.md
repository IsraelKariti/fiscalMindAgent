# planner-answer-tools Specification

## Purpose
How the conversation planner answers: a set of small tools, each with a flat parameter list, that the model calls in one turn; which tools are offered for a given call; how the calls are assembled into one planning decision; and the shape limits every tool keeps so that every model provider accepts the request.

## Requirements

### Requirement: The planner answers with tool calls
The `generate_message` stage SHALL offer the model a set of tools and SHALL run a tool loop on every model provider the admin can select for this stage (Gemini, Anthropic, OpenAI): the system sends the prompt; the model answers with zero or more tool calls and optional text; the system judges and executes every call of the turn and sends each call its real result text; the model answers again. The loop SHALL end when a turn contains a terminal call (`send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`) that was accepted, when a turn contains no call (see "A run ends with exactly one ending"), or when the turn cap is reached. The tool choice SHALL be left to the model (not forced), so a turn may be text only. The calls of all turns, in order, with their results, SHALL form one planner run and one LLM call record with the summed token usage. On Anthropic and Gemini the turn's results SHALL be sent as that provider's tool-result messages; on OpenAI as function-call outputs continuing the previous response. Text the model writes in a turn SHALL be stored on the call record and SHALL NOT be sent to the client. For the annual report type, the tool names, the rule for a terminal call and the turn cap are those of the capability `annual-report-planner-tools`; the scenarios below that send a message in the same turn as another call, or name twelve turns, are about the capital declaration type.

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

This list is the one of the capital declaration type. The annual report type SHALL be offered the tools of the capability `annual-report-planner-tools` instead, under the same shape rules.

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

### Requirement: Every planner request offers the full tool set
Every planner request SHALL carry the full tool set of "The tool set and its parameters", in one fixed order: the five terminal tools (`send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`), `ask_team`, `mark_collected`, `tie_file`, the six checklist tools (`set_required`, `add_instance`, `state_cost`, `state_vehicle`, `retire_document`, `set_company`), `document_fetch`. No tool SHALL be dropped or reordered because of the client, the client's state or the kind of run. There SHALL be no reduced set for a run after a verification batch.

A call to a tool that does not apply to the client at that moment SHALL fail the `tool_calls` check and SHALL be answered with a result that names the tool and says why it does not apply: `document_fetch` when no website download is offered to the client; a checklist tool when the client has no questionnaire. Such a call SHALL change nothing, and the run SHALL go on like after any other refused call. A call naming a tool that does not exist SHALL fail the `tool_calls` check and SHALL be answered with a result saying so.

#### Scenario: Run after a fetch delivery
- **WHEN** the planner runs after a website fetch delivered and verified documents
- **THEN** the request carries `tie_file` and `mark_collected` like any other run, and the FILE CONTENT VERIFICATION RESULTS section of the prompt lists the fetched documents' verdicts

#### Scenario: Capital declaration without a fetch offer
- **WHEN** the planner runs for a capital-declaration client to whom no website download is offered
- **THEN** the request carries all 15 tools, `document_fetch` included, in the fixed order

#### Scenario: A website download becomes available between two runs
- **WHEN** the planner runs for a client with no website download offered, a download becomes available, and the planner runs again
- **THEN** both requests carry the same 15 tools in the same order

#### Scenario: document_fetch is called with no website download offered
- **WHEN** the model calls `document_fetch` for a client to whom no website download is offered
- **THEN** the call fails the `tool_calls` check, its result says that no website download is offered to this client now, no fetch starts, and the model answers again

#### Scenario: A checklist tool is called for a client with no questionnaire
- **WHEN** the model calls `set_required` for a client who has no questionnaire
- **THEN** the call fails the `tool_calls` check, its result says that the checklist tools need the client's questionnaire, and the checklist does not change

#### Scenario: After-verification cycle
- **WHEN** the planner runs after a fetch-delivery batch was verified
- **THEN** the request carries the same tool set as any other run, including mark_collected and tie_file

#### Scenario: Wait is always offered
- **WHEN** the planner runs for any client, with or without an open question to the team
- **THEN** the request carries `wait`

### Requirement: Calls are assembled into one decision before the business rules
The system SHALL judge every call of a turn against the rules that apply to that call alone (offered tool and parameter shape, evidence quotes from stored inbound messages, instance caps and paper checks, the window and template rules, the open team question, the live checklist state) and SHALL execute an accepted call at once, before the model's next turn. The result text returned to the model SHALL say what happened in plain words: for a checklist change, the rows created, changed or retired with their ids and names, or why nothing changed; for a tie or collection, the verdict (see the next requirement); for a message, that it is scheduled and for when; for a refused call, that it was refused and the reason, in the same words the gate note uses. Within one turn the system SHALL execute the calls in the fixed safe order (checklist changes, ties and collections, team question, terminal call) and SHALL return every call its own result. A refused call SHALL NOT end the run and SHALL NOT undo the other calls of its turn. For the annual report type every call is judged alone and a terminal call is refused when it is not the only call of its turn (capability `annual-report-planner-tools`); the scenarios below with a resolution and its instances, and with two message calls, are about the capital declaration type.

#### Scenario: Tie refused for a company mismatch
- **WHEN** the model calls `tie_file(F, D)` and the file's company differs from the row's company
- **THEN** the call is refused, its result says the companies differ and names both, nothing is tied, and the model's next turn may ask the client or tie another row

#### Scenario: Free text outside the window
- **WHEN** the window is closed and the model calls `send_whatsapp_text`
- **THEN** the call is refused with a result saying only a template may be sent outside the window, the run does not end, and the model's next turn may call `send_whatsapp_template`

#### Scenario: Attestation request too early
- **WHEN** the model calls `attestation(action: "request")`, with rows pending or with every row settled
- **THEN** the call fails the `tool_calls` check, its result says the tool does not exist, and the run goes on

#### Scenario: Two conclude calls
- **WHEN** the model calls a tool named conclude, once or twice
- **THEN** each such call fails the tool_calls check and is answered with a result saying the tool does not exist and naming the four terminal tools

#### Scenario: Follow-up without a message
- **WHEN** a turn resolves a row and makes no terminal call
- **THEN** the resolution is applied and answered, no message is scheduled, and the run continues to the next turn

#### Scenario: Both message tools called
- **WHEN** the model calls send_whatsapp_text and send_whatsapp_template in the same turn
- **THEN** the first in execution order is accepted and ends the run, and the second is refused with a result saying one message per run

#### Scenario: Instances under a row resolved in the same answer
- **WHEN** the model calls set_required(R, required, quote) and two add_instance(anchor_document_id: R) calls in one turn
- **THEN** the resolution runs first, the two instances are created under R, and each call is answered with the row ids it created

### Requirement: A follow-up answer carries one WhatsApp message and no channel choice
There SHALL be no channel tool or email tool; the code derives the channel (always WhatsApp) and the message kind from which send tool was called, and the planner prompt SHALL NOT describe the email channel. A planner run SHALL end with exactly one accepted terminal call: one message (`send_whatsapp_text` or `send_whatsapp_template`), or `goal_complete`, or `client_declined`, or `wait`. After an accepted terminal call the loop stops; any further call in the same turn SHALL be refused and recorded. A second message call in the same turn SHALL be refused with a result saying one message per run. For the annual report type a turn with a terminal call and any other call ends nothing: the terminal call is refused (capability `annual-report-planner-tools`). When a turn contains no call and no terminal call was accepted yet, the system SHALL send the model one corrective turn stating that the run has no ending yet, that its text is not sent to the client, and naming the five terminal tools; the corrective turn SHALL say that a run without a message is valid only as `wait` with its reason, and that a message which can still move the collection forward is scheduled instead. If the next turn still ends without an accepted terminal call, the run SHALL fail and the failure SHALL be recorded. `goal_complete` SHALL be accepted only when every row is settled (otherwise refused with the reason, as the premature decision was). `client_declined` SHALL be refused when the same run already tied a file, changed the checklist or scheduled a message. `wait` SHALL be accepted or refused under the rules of "The agent may end a run waiting".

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

### Requirement: Every tool stays flat and every provider accepts the set
Each tool's parameter schema SHALL contain zero nullable parameters, zero optional parameters, and no object or list-of-objects parameter. A unit test SHALL assert these three facts on the real tool set of every offered context and SHALL fail when a tool breaks them. The full tool set for a capital-declaration client without a fetch offer SHALL be accepted by the Anthropic structured-output compiler (no "grammar too large" refusal) and by OpenAI strict mode; this SHALL be verified once against the live Anthropic API before the change is archived and recorded in the change's tasks.

#### Scenario: A developer nests a parameter
- **WHEN** a tool gains a parameter whose type is an object or a list of objects
- **THEN** the shape test fails and names the tool and the parameter

#### Scenario: A developer adds a nullable parameter
- **WHEN** a tool gains a parameter that admits null or may be omitted
- **THEN** the shape test fails and names the tool and the parameter

### Requirement: The corrective retry quotes the rejected calls
There SHALL be no whole-answer retry: a refused call is answered with its refusal and the model corrects it in its next turn. The only corrective turn is the one of "A run ends with exactly one ending", and it SHALL quote nothing but the ending rule.

#### Scenario: Refused call corrected next turn
- **WHEN** `send_whatsapp_text` is refused because `send_at` is in the past
- **THEN** the result says so, and the model's next turn calls `send_whatsapp_text` again with a future time or `asap`

#### Scenario: Rejected answer is retried
- **WHEN** a turn is text only and no terminal call was accepted yet
- **THEN** the next request carries one user turn stating the ending rule and naming the four terminal tools, and the model answers again with the same tools offered

### Requirement: The trace shows tools and calls
An LLM call record of this stage SHALL store the offered tools and the loop rule (the terminal tools, the turn cap and the corrective note sent after a turn without calls) in the request, and as the response the list of calls, each with its tool name, parameters, the turn that made it and the result text it was answered with, plus the text the model wrote per turn. The admin call modal SHALL show the tool list where it shows the response schema for other stages, SHALL state the loop rule, SHALL show each call as one box whose top line is the tool name, and SHALL show the number of turns in the title of the answer box and in the heading of every turn. A call SHALL NOT carry a "turn N of M" mark of its own. The box of a call SHALL be closed when the modal opens: only the tool name shows. A click on the tool name SHALL open the box and show the parameters of the call, and under them the result of the call where the layout shows the result under its call. A second click SHALL close it. The top line of the box SHALL carry a copy button that copies the tool name and the parameters of the call, whether the box is open or closed, and a click on that button SHALL NOT open or close the box. Text the model wrote in a turn is not a call: it SHALL be shown as it is, with no box to open. The `#/llm-stages` page SHALL list the stage's tools and state the loop rule.

For a call of more than one turn, the admin call modal SHALL show the turns in order, and for every turn first the query that turn received and then the answer that turn gave. The prompt SHALL be shown once, in the query box of the modal, above the answer box, and SHALL NOT be shown again inside turn 1. Turn 1 SHALL show no query part at all: no label of a query and no line that points to the query box. Its heading SHALL be followed directly by its answer. The query of a later turn SHALL be what was sent back after the turn before it: the result text of every call of that turn, each labelled with its tool name and in call order, or the corrective note when that turn made no call. The answer of a turn SHALL be its calls with their parameters and the text the model wrote in that turn. The results of the last turn SHALL stay under their calls and SHALL be marked as not sent back to the model. The system instruction and the tool list SHALL appear once, above the turns. A call of one turn SHALL look as it did before this change. A record that does not store the corrective note SHALL show, as the query after a turn without calls, a fixed line saying that the note was sent and its text was not recorded.

#### Scenario: Admin opens a run of three turns
- **WHEN** an admin opens the call modal of a planner run that tied a file, then asked the team, then sent
- **THEN** the modal shows three turns, each under its heading "turn N of 3", no call carries a turn mark of its own, and the verdict text the model was given for the `tie_file` call is shown as the query of turn 2

#### Scenario: Every turn shows its query
- **WHEN** an admin opens a call whose turn 1 called `state_vehicle` and was refused, whose turn 2 called `state_vehicle` again and was accepted, and whose turn 3 called `send_whatsapp_text`
- **THEN** the query box shows the prompt, and the answer box shows, in this order: the turn 1 heading, the turn 1 call, the turn 2 query (the refusal text, labelled `state_vehicle`), the turn 2 call, the turn 3 query (the "stated" text, labelled `state_vehicle`), the turn 3 call, and the result of `send_whatsapp_text` under that call, marked as not sent back to the model

#### Scenario: The prompt is not inside the answer
- **WHEN** an admin opens a call of three turns and opens the answer box
- **THEN** turn 1 shows no text of the prompt, and the prompt is in the query box above the answer box

#### Scenario: A turn of several calls
- **WHEN** turn 1 of a call made two calls and turn 2 followed
- **THEN** the turn 2 query shows two result texts, in the order of the calls, each labelled with its tool name

#### Scenario: A turn without calls
- **WHEN** turn 1 of a call recorded after this change wrote text only and turn 2 followed
- **THEN** the turn 1 answer shows that text, and the turn 2 query shows the corrective note the model was sent

#### Scenario: A turn without calls in an older record
- **WHEN** an admin opens a call recorded before this change whose turn 1 wrote text only
- **THEN** the turn 2 query shows the fixed line saying the corrective note was sent and its text was not recorded

#### Scenario: A call of one turn
- **WHEN** an admin opens a call that ended in its first turn, or a call of a stage that answers with a form
- **THEN** the modal shows one query pane and the answer, with no turn sections, as before this change

#### Scenario: Old call records
- **WHEN** an admin opens a planner call recorded before this change
- **THEN** the modal still shows its calls with the `conclude` call and no results, as before

#### Scenario: Admin opens a continued OpenAI call
- **WHEN** an admin opens the LLM call modal of a planner run that an OpenAI model answered in three turns
- **THEN** the modal says three turns, each turn has the heading "turn N of 3", each result text is shown as the query of the next turn, and the request pane states the loop rule: the run ends on a terminal tool, twelve turns at most

#### Scenario: Admin opens a planner call
- **WHEN** an admin opens the LLM call modal of a planner run made after this change
- **THEN** the request pane lists the offered tools and the response lists the calls the model made, each by its tool name, and an opened call shows its parameters and the result it was given

#### Scenario: A call is closed until its name is clicked
- **WHEN** an admin opens the answer box of a planner call whose turn 1 called `set_required`
- **THEN** turn 1 shows one box with the name `set_required` and no parameters, and after a click on the name the box shows the parameters of the call

#### Scenario: Copy from a closed call
- **WHEN** the admin clicks the copy button of the closed `set_required` box
- **THEN** the clipboard holds the tool name `set_required` and the parameters of the call, and the box stays closed

#### Scenario: Turn 1 has no query part
- **WHEN** an admin opens the answer box of a call of four turns
- **THEN** under the heading of turn 1 there is no label "what the model received in this turn" and no sentence about the query, and turn 2 still shows that label with the results it received

### Requirement: A file tie is verified before the model continues
When an accepted `tie_file`, `mark_collected` with a proving file, or `add_instance` with accepted `file_ids` ties a file to a row, the system SHALL verify that document before answering the call, inside the same planner run and under the same client lock, and SHALL return the verdict as the call's result: approved (with the facts the check read that matter for the reply, such as the balance and the as-of date); rejected, with every failure reason in Hebrew and the row reopened; claimed (no file, waits for the accountant); or could not verify (error or kill switch), in which case the result SHALL say the file is received and not yet checked. Several ties of one turn SHALL be verified together as one batch and each call answered with its own verdict. The reply the model then writes SHALL report a rejected file as rejected with its reason and SHALL NOT describe it as received or still being checked.

#### Scenario: Approved
- **WHEN** the model ties a study-fund report and the check approves it
- **THEN** the result says the document is approved and gives the balance and date it read, and the reply confirms it

#### Scenario: Rejected
- **WHEN** the model ties a bank certificate whose as-of date is not 31.12 of the declaration year
- **THEN** the result says the document was rejected and gives the as-of date reason, the row is pending again, and the reply asks for a corrected document with that reason

#### Scenario: Check could not run
- **WHEN** the verification of a tied file throws an error
- **THEN** the result says the file was received and could not be checked yet, the error is logged, and the run goes on to the message

### Requirement: The turn cap
A planner run SHALL make at most the number of model turns its agent type allows: 12 for the capital declaration type, 50 for the annual report type. When the cap is reached without an accepted terminal call, the run SHALL fail and the failure SHALL be recorded with the calls made. The call record, the admin call modal and the LLM stages page SHALL state the cap of the type the call belongs to.

#### Scenario: Cap reached
- **WHEN** a model makes 12 turns of checklist calls for a capital declaration client and never sends
- **THEN** the run fails after the twelfth turn, the applied calls stand, and the trace records the failure

#### Scenario: Long annual report run
- **WHEN** the model makes 30 turns of one call each for an annual report client and then sends a message
- **THEN** the message is scheduled, the run ends, and the call modal says 50 turns at most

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

For an annual report client, `wait` SHALL mean only that the client's last message needs no answer. It SHALL NOT stop the weekly reminder (capability `weekly-reminder`); only `stop_weekly_reminders` does. A `wait` SHALL be accepted in a run that called a reminder tool.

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
- **WHEN** the office question is the only thing left, the client writes "ok", and the run calls `stop_weekly_reminders` and ends with `wait`
- **THEN** no answer is sent, no reminder is scheduled, and the workspace shows that the agent waits for the office

### Requirement: Every turn of the tool loop gives the model the system instructions
On every model provider, every request of a planner run SHALL give the model the system instructions of that run: the first turn, every turn that answers tool results, and the turn that answers the corrective note. The instructions of a later turn SHALL be the same text as the instructions of the first turn of the run, character for character.

On OpenAI, where a later turn continues the previous response, the request of the later turn SHALL itself carry the system instructions, because the provider does not keep them from one response to the next. The later turn SHALL still continue the previous response and SHALL still send only the new results (or the corrective note) as its input.

The copy of each turn's request that the call record stores SHALL show the system instructions of that turn.

A stage that sends no system instructions SHALL send none on a later turn either.

#### Scenario: Second turn on OpenAI
- **WHEN** the planner runs on an OpenAI model and the model's first turn is one tool call
- **THEN** the second request names the previous response, carries the result of the call as its input, and carries the same system instructions as the first request

#### Scenario: Corrective turn on OpenAI
- **WHEN** an OpenAI model answers a turn with text only and the system sends the corrective note
- **THEN** the request that carries the note also carries the same system instructions as the first request

#### Scenario: The provider counts the instructions on the second turn
- **WHEN** a planner run on an OpenAI model takes two turns
- **THEN** the input token count the provider reports for the second turn is not smaller than the count it reports for the first turn

#### Scenario: Stored copy of a later turn
- **WHEN** an admin opens the sent request of the second turn of an OpenAI planner call
- **THEN** it shows the system instructions, the same text as in the sent request of the first turn

#### Scenario: Anthropic and Gemini
- **WHEN** the planner runs on an Anthropic or a Gemini model and takes two turns
- **THEN** the second request carries the system instructions, the input of the first turn, the model's first answer and the results, as before this change

#### Scenario: Stage without system instructions
- **WHEN** a tool-loop request with no system instructions reaches a later turn on an OpenAI model
- **THEN** the later request carries no instructions field

### Requirement: The decision tool says that its items come in the same turn

The description of the tool that decides whether a document type is required (`set_required`, offered to the declaration of capital agent as `decide_if_document_type_is_required`) SHALL say that a decision of `required` is sent in the same turn as one call of the add tool for each concrete item, and that a `required` decision without an item in its turn is refused. The description SHALL NOT present the items as a later step (no "then").

The prompt section of the clarify action of the declaration of capital agent SHALL say the same: the decision call and the add calls of its items are sent together, in one turn.

This requirement changes no rule of the code: the checks that accept or refuse these calls stay as they are.

#### Scenario: The description of the tool

- **WHEN** the declaration of capital planner receives its tools
- **THEN** the description of `decide_if_document_type_is_required` holds the words "in the same turn" and the name `add_required_document_to_client_list`, and does not hold "(then "

#### Scenario: The prompt section

- **WHEN** the system instructions of the declaration of capital planner are built
- **THEN** the clarify action says that the `required` decision and the calls of `add_required_document_to_client_list` for its items are sent in the same turn

### Requirement: A list change is known to the next turn, and an add call names its row

After a turn of the declaration of capital planner changed the list (a row decided, an item added, a row removed, a company set, a cost or vehicle details recorded), the checks of the next turn SHALL read the list as it is then, whether or not the turn attached a file.

The result of an accepted add call SHALL name the id of the row it created, whether or not the call named a file and whether or not the turn attached a file, and the call SHALL have its own step in the trace. An add call the checks refused SHALL keep its refusal as its result and its step.

#### Scenario: A second item one turn after the decision

- **WHEN** turn 1 holds a `required` decision of the bank row with one item, and turn 2 holds one more add call under the same row
- **THEN** the add call of turn 2 is accepted and its result names the id of the new row

#### Scenario: An add call that names no file

- **WHEN** a turn holds a `required` decision and one add call with no file, and no file attach
- **THEN** the result of the add call is `created "<name>" — document id <id>`, and the trace holds a step of the add call

#### Scenario: An item that code names after the company of its file

- **WHEN** a turn holds a `required` decision that cites a file that proves its own item, and one add call that gives the item another name than the one code builds from the file
- **THEN** the result of the add call names the row that was made and the outcome of the file check, and never says that no row was created

### Requirement: The AI tests of the declaration of capital planner judge a run turn by turn

The AI tests of the declaration of capital planner SHALL judge the calls of every turn with the same checks the app uses, before the model's next turn, and SHALL answer each call with the real result text or the real refusal text. An accepted change SHALL be visible to the checks of the next turns: a row decided as required, an item added, a row removed, a company set, a cost or vehicle details recorded, a file attached. Only the outcome of a file check MAY be a fixed text of the test case (approved unless the case says otherwise); a test case that sets a fixed result for a tool SHALL be refused when the cases are loaded. The message judge, a model, does not run in the AI tests.

A test case SHALL be judged on the state at the end of the run: the ending, the list, the files attached, the message. A refusal that the model puts right later in the run SHALL NOT fail the case; it SHALL be counted as a corrected refusal and shown with the case in the report. A refusal that is not put right SHALL fail the case. A test case MAY set the highest number of corrected refusals it accepts, and SHALL fail above it.

A stored answer that is judged again SHALL be judged the same way: its calls are played again turn by turn through the same checks.

#### Scenario: The decision and its item in two turns

- **WHEN** the model sends `decide_if_document_type_is_required` with resolution `required` alone in turn 1
- **THEN** the test answers that call with the refusal text of `instances_at_least_one`, as the app does, and not with a fixed "resolved"

#### Scenario: The model puts the refusal right

- **WHEN** after that refusal the model sends the decision and `add_required_document_to_client_list` together in turn 2, and then a message
- **THEN** the row is required with one item at the end of the run, the case passes its list checks, and the report shows one corrected refusal

#### Scenario: A case that accepts no corrected refusal

- **WHEN** the same run belongs to a case that accepts zero corrected refusals
- **THEN** the case fails on that check

#### Scenario: A change of turn 1 is known in turn 2

- **WHEN** the model decides a row as required with one item in turn 1, and adds a second item under the same row in turn 2
- **THEN** the second add call is accepted, because the row is a decided row for the checks of turn 2

#### Scenario: A refusal that is never put right

- **WHEN** the model sends an add call under a row that is not decided, and never sends the decision
- **THEN** the case fails, and the report shows the refusal text

#### Scenario: A stored run is judged again

- **WHEN** a stored run that held the decision in turn 1 and its item in turn 2 is judged again
- **THEN** both calls are refused in the replay and the case fails, where it passed before

### Requirement: The declaration of capital planner offers its tools under names that say what they do
The planner of the declaration of capital agent SHALL offer its fifteen tools under the names of this table, in the order of the table. Every other requirement of this capability names a tool by its shared name; for a declaration of capital client that tool is the one offered under the name of the same row. The parameters of every tool, their order and their meaning SHALL NOT change. A name SHALL have at most 64 characters. A tool that the annual report agent also offers SHALL have the same name in both agent types.

| Name the model calls | Shared name | In the annual report agent |
| --- | --- | --- |
| `send_free_text_whatsapp_message_to_client` | `send_whatsapp_text` | the same name |
| `send_approved_whatsapp_template_to_client` | `send_whatsapp_template` | the same name |
| `finish_collection_because_everything_is_settled` | `goal_complete` | the same name |
| `stop_collection_because_client_declined` | `client_declined` | the same name |
| `end_run_without_sending_a_message` | `wait` | the same name |
| `ask_office_team_a_question` | `ask_team` | the same name |
| `mark_document_as_received_outside_whatsapp` | `mark_collected` | the same name |
| `attach_received_file_to_required_document` | `tie_file` | the same name |
| `decide_if_document_type_is_required` | `set_required` | not offered under this name |
| `add_required_document_to_client_list` | `add_instance` | the same name |
| `record_property_purchase_cost_stated_by_client` | `state_cost` | not offered under this name |
| `record_vehicle_details_stated_by_client` | `state_vehicle` | not offered under this name |
| `remove_document_from_client_list` | `retire_document` | the same name |
| `set_managing_company_of_document` | `set_company` | the same name |
| `run_website_download_step` | `document_fetch` | the same name |

The code SHALL keep deciding what a call does by the shared name: the checks, the order of execution, the ending rule and the list of code checks do not change.

Every text the model of this agent type reads SHALL name a tool by the name it is offered under, never by the shared name: the system instructions, the description of every tool, the loop rule and its corrective note, the result of every call and the text of every refusal.

A call that uses a shared name where the tool is offered under another name SHALL be refused by the `tool_calls` check as a tool that is not offered, and the refusal SHALL name the offered tools.

#### Scenario: The request names the tools by their long names
- **WHEN** the planner request of a declaration of capital client is built
- **THEN** the tool list holds `decide_if_document_type_is_required` and `add_required_document_to_client_list`, holds no tool named `set_required` or `add_instance`, and no sentence of the system instructions or of a tool description names a tool by a shared name

#### Scenario: A call by the long name runs the shared tool
- **WHEN** the model calls `decide_if_document_type_is_required` with the parameters of `set_required`
- **THEN** the call is checked and carried out exactly as a `set_required` call was before this change

#### Scenario: A refusal names the long name
- **WHEN** the model calls `decide_if_document_type_is_required` with the resolution "required" and adds no item
- **THEN** the result of the call says that the row needs at least one item and names `add_required_document_to_client_list`, and it names no shared name

#### Scenario: A call by the old name
- **WHEN** the model of a declaration of capital client calls `set_required`
- **THEN** the `tool_calls` check fails for that call and the result says the tool is not offered

#### Scenario: The annual report agent is not changed
- **WHEN** the planner request of an annual report client is built
- **THEN** its tools, their names, their descriptions and their order are the same as before this change, character for character
