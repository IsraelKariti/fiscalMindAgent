## ADDED Requirements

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
