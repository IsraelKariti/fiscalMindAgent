## MODIFIED Requirements

### Requirement: The platform registers a formless capital declaration agent type
The platform SHALL register a third agent type with the id `capital_declaration_formless`, beside `declaration_of_capital` and `annual_report_assistant`. It is a flavour of the capital declaration group (capability `agent-type-groups`): its Hebrew default name is the name of the group, "הצהרת הון", and its flavour name, shown to admins only, is "ללא שאלון". An admin SHALL be able to enable it for an accountant from the admin panel in the same way as the other two types, and an accountant MAY have it together with `annual_report_assistant`, each with its own client list, WhatsApp number and settings. An accountant SHALL NOT have it turned on together with `declaration_of_capital`. No instance SHALL be switched on by the deploy itself. The deploy SHALL NOT change any instance, client, setting or template of the two existing types, and SHALL NOT move any client to the new type.

#### Scenario: Admin enables the type
- **WHEN** an admin opens the agent activation of an accountant
- **THEN** "הצהרת הון · ללא שאלון" is offered beside "הצהרת הון · עם שאלון" and "דוח שנתי", and enabling it gives that accountant one instance of type `capital_declaration_formless` named "הצהרת הון"

#### Scenario: Two capital declaration agents for one accountant
- **WHEN** an admin asks to enable the type for an accountant whose `declaration_of_capital` agent is turned on
- **THEN** the request is refused, and the accountant still has one capital declaration agent

#### Scenario: Nothing switches on by itself
- **WHEN** the change is deployed
- **THEN** no accountant has an instance of the new type, and every capital declaration and annual report client is exactly as before
