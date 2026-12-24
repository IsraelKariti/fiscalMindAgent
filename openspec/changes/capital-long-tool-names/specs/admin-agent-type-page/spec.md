## ADDED Requirements

### Requirement: The tools tab names a tool as the model is offered it
A card of the tools tab SHALL show the name the model is offered the tool under. When that name differs from the shared name of the tool, the card SHALL also show the shared name, in small text, as the name the code and the code checks use. This SHALL hold for both agent types. The address of a card SHALL use the name the model is offered. An address that names a tool of this agent type by its shared name SHALL open the card of that tool.

#### Scenario: A card of the declaration of capital
- **WHEN** the admin opens the tools tab of the declaration of capital agent type
- **THEN** one card is titled `decide_if_document_type_is_required` and shows `set_required` as its shared name, and no card is titled `set_required`

#### Scenario: An old address
- **WHEN** the admin opens `#/agents/declaration_of_capital/tools/set_required`
- **THEN** the card of `decide_if_document_type_is_required` is open and marked
