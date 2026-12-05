## RENAMED Requirements

- FROM: `### Requirement: Only the tools this call can use are offered`
- TO: `### Requirement: Every planner request offers the full tool set`

## MODIFIED Requirements

### Requirement: Every planner request offers the full tool set
Every planner request SHALL carry the full tool set of "The tool set and its parameters", in one fixed order: the five terminal tools (`send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`), `ask_team`, `mark_collected`, `tie_file`, the six checklist tools (`set_required`, `add_instance`, `state_cost`, `state_vehicle`, `retire_document`, `set_company`), `document_fetch`. No tool SHALL be dropped or reordered because of the client, the client's state or the kind of run. There SHALL be no reduced set for a run after a verification batch.

A call to a tool that does not apply to the client at that moment SHALL fail the `tool_calls` check and SHALL be answered with a result that names the tool and says why it does not apply: `document_fetch` when no website download is offered to the client; a checklist tool when the client has no questionnaire. Such a call SHALL change nothing, and the run SHALL go on like after any other refused call. A call naming a tool that does not exist SHALL fail the `tool_calls` check and SHALL be answered with a result saying so.

#### Scenario: Run after a fetch delivery
- **WHEN** the planner runs after a website fetch delivered and verified documents
- **THEN** the request carries `tie_file` and `mark_collected` like any other run, and the VERIFICATION RESULTS section of the prompt lists the fetched documents' verdicts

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
