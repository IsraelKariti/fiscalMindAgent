## ADDED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show tabs: a "prompt" tab and a "models" tab. The prompt tab SHALL hold everything the screen showed before this change (variables, tools, system blocks, input blocks, cache marks, intake questions, document types). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on both.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Open the models tab
- **WHEN** the admin clicks the models tab on the screen of the annual report agent
- **THEN** the model pickers of the annual report agent are shown, the prompt blocks are not, and the address is `#/agents/annual_report_assistant/models`

#### Scenario: Refresh on the models tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/models`
- **THEN** the screen of the annual report agent opens again on the models tab

#### Scenario: Header on both tabs
- **WHEN** the admin switches between the tabs
- **THEN** the header of the agent type (name, id, description) stays in place

## MODIFIED Requirements

### Requirement: The screen marks where the cache marks sit
The screen SHALL show, with an icon and one line of text, each place where an Anthropic request carries a cache mark: after the last block of the system instructions, after the earlier messages, after the last stable input block, and after the new messages. The text of a mark SHALL say only that the content is saved to the cache and for how long: 5 minutes or one hour. The mark after the new messages is always 5 minutes; the other marks show the lifetime currently set for this agent type on its models tab. Each mark SHALL show its number among the marks of the request, counted in the order the request is sent, starting at 1.

#### Scenario: Lifetime of one hour
- **WHEN** the cache lifetime of this agent type is one hour
- **THEN** the marks after the calendar, the earlier messages and COLLECTION DEADLINE say one hour, and the mark after the new messages says 5 minutes

#### Scenario: Lifetime differs per agent type
- **WHEN** the cache lifetime is one hour for the capital declaration agent and 5 minutes for the annual report agent
- **THEN** the marks on the annual report screen all say 5 minutes

#### Scenario: Four marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** a cache mark is shown after the calendar, after MESSAGE THREAD - EARLIER MESSAGES, after COLLECTION DEADLINE and after MESSAGE THREAD - NEW MESSAGES, and after no other block

#### Scenario: Numbered marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** the mark after the calendar shows 1, the mark after MESSAGE THREAD - EARLIER MESSAGES shows 2, the mark after COLLECTION DEADLINE shows 3 and the mark after MESSAGE THREAD - NEW MESSAGES shows 4

### Requirement: The screen is read-only and admin-only
The prompt tab SHALL NOT offer any control that changes the agent type or its prompt. The only controls on the screen that change something SHALL be the model pickers and the cache lifetime picker on the models tab. The data of the screen SHALL be served to admins only, and only admins SHALL save a change. A request for an agent type the platform does not know SHALL be answered as not found, for reading and for saving alike.

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the data or the models of an agent type, or tries to save a model
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the data or the models of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: Prompt tab has no edit control
- **WHEN** an admin opens the prompt tab
- **THEN** no block, tool, question or document type can be changed there
