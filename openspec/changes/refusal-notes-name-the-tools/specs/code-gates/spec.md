## ADDED Requirements

### Requirement: A refusal text of the planner stage uses only names the model was given

The text a failed code check of the `planner` stage returns to the model SHALL name a tool only by the name the client's agent type offers it under, and SHALL name a parameter only by its name in the definition of that tool.

The text SHALL NOT use a field name of the retired answer form: `resolved_documents`, `added_instances`, `stated_costs`, `stated_vehicles`, `retired_documents`, `follow_up`, `whatsapp_text` or `whatsapp_template` as fields, and `message_id` or `quote` as evidence fields. The text SHALL NOT tell the model to leave a field null or empty, or to merge entries.

A unit test SHALL fail when a planner check file writes, in the text of a failure, a word with an underscore that is not a tool name, a parameter name or a fixed value in the tool definitions of an agent type. The codes of a refused file attach are the only exception.

This requirement changes no decision: a call that was refused before is refused now, by the same check, with the same check id.

#### Scenario: A decision call names the same row twice

- **WHEN** the planner of a declaration of capital client sends two `decide_if_document_type_is_required` calls for the same row in one turn
- **THEN** the refusal text starts with `decide_if_document_type_is_required` and does not hold the word `resolved_documents`

#### Scenario: A message with no client quote

- **WHEN** a call that needs the client's words is sent with an empty `evidence_message_id` and an empty `evidence_quote`
- **THEN** the refusal text names `evidence_message_id` and `evidence_quote`, and does not hold `{message_id, quote}`

#### Scenario: A free text outside the 24 hour window

- **WHEN** the planner sends a free WhatsApp text and the 24 hour window is closed
- **THEN** the refusal text names the free text tool of the agent type and the template tool to use instead, and does not hold the word `follow_up`

#### Scenario: A new check file with a name of the old form

- **WHEN** a planner check file is added whose failure text holds `added_instances`
- **THEN** `tests/codeChecks.test.ts` fails and names that file and that word

### Requirement: A refusal that another call fixes names that call

When the code refuses a decision call with resolution `required` because it holds no item, the refusal text SHALL say that the call was not applied, and that the model must send it again in one turn together with one call of the add tool per concrete item, with `anchor_document_id` set to that row. The text SHALL name both tools by their offered names.

When the code refuses a call of the add tool because its anchor row is not marked required yet (the row is unresolved or not required), the refusal text SHALL say so, and SHALL say that the decision call with resolution `required` for that row must be in the same turn as the add calls. The text SHALL name both tools by their offered names.

When the anchor of an add call is not a document type row of this client at all, the refusal text SHALL say that, and SHALL NOT advise a decision call.

#### Scenario: A required decision with no item

- **WHEN** the planner of a declaration of capital client calls `decide_if_document_type_is_required` with resolution `required` for the bank balance row and sends no `add_required_document_to_client_list` call in that turn
- **THEN** the call is refused by `instances_at_least_one`, and the text says the call was not applied and must be sent again in the same turn as one `add_required_document_to_client_list` call per item with `anchor_document_id` of that row

#### Scenario: Items added under a row that is not decided

- **WHEN** in the next turn the planner sends two `add_required_document_to_client_list` calls under the bank balance row, which is still unresolved, and no decision call
- **THEN** both calls are refused by `add_instance_anchor_is_resolved_row`, and the text says the row is not marked required yet and that `decide_if_document_type_is_required` with resolution `required` for that row must be sent in the same turn as these calls

#### Scenario: Both calls in one turn

- **WHEN** the planner sends the decision call with resolution `required` and one add call under the same row in one turn, with a client quote
- **THEN** both calls are accepted, as today

#### Scenario: An anchor that is no row of the client

- **WHEN** the planner sends an add call whose `anchor_document_id` is not a document type row of this client
- **THEN** the call is refused by `add_instance_anchor_is_resolved_row`, and the text says the id is not a document type row of this client's list, with no advice to send a decision call

### Requirement: A refused file attach says why in a sentence

The text the model receives for a file attach that the checks refused SHALL hold the code of the refusal and, after it, one fixed sentence for that code that says what is wrong and what the model can do. Each of the ten codes (`unknown_file`, `row_not_pending`, `split_parent`, `not_verified_legible`, `already_attached`, `type_differs`, `paper_differs`, `file_already_taken`, `companies_differ`, `company_unidentified_no_client_quote`) SHALL have its sentence.

The step of the refused attach SHALL keep the code alone as its `refusal`, so the check that refused it is found as before and the stored codes do not change.

#### Scenario: A file of another company

- **WHEN** the planner attaches a file of one company to a row of another company
- **THEN** the text the model receives starts with `refused: companies_differ` and continues with the sentence of that code, and the step holds `refusal` = `companies_differ` and `refusedBy` = `tie_companies_agree`

#### Scenario: A code without a sentence

- **WHEN** a new refusal code of a file attach is added with no sentence
- **THEN** the typecheck fails
