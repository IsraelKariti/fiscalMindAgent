## MODIFIED Requirements

### Requirement: Each LLM stage has a primary model and an optional backup model
Every LLM stage (today: the conversation planner, the questionnaire mapping, the injection screen, file splitting, file classification and document extraction) SHALL run on one primary model, chosen by an admin per agent type and per stage: the capital declaration agent and the annual report agent each have their own model for the same stage. A call SHALL use the models of the agent type its agent instance belongs to. A stage of an agent type with no chosen model SHALL follow the platform-wide model, and that one the server's default. Each stage of an agent type MAY also have one backup model. The backup model MUST be served by a different provider (Gemini, OpenAI or Anthropic) than the stage's primary model; a backup from the same provider SHALL be refused. A stage with no backup SHALL behave as today: when the primary model fails, the stage fails. Both settings SHALL apply to every accountant and every client of that agent type and to no other agent type, and a change SHALL take effect from the next call without a restart. Only models whose provider the deployment can call (its API key is set) SHALL be offered or accepted, for the primary and for the backup alike. When this change is deployed, every agent type SHALL start with the models that were saved for the platform before, so no call changes its model until an admin changes one.

#### Scenario: Two agent types, two planner models
- **WHEN** an admin sets the planner of the annual report agent to a Claude model while the planner of the capital declaration agent is a GPT model
- **THEN** the next planner call of an annual report client runs on the Claude model and the next planner call of a capital declaration client still runs on the GPT model

#### Scenario: Models carried over at deploy
- **WHEN** the platform had file classification on a Gemini model with a Claude backup before this change is deployed
- **THEN** after the deploy both agent types show file classification on that Gemini model with that Claude backup

#### Scenario: Agent type with no saved model
- **WHEN** a stage of an agent type has no saved model
- **THEN** its calls run on the platform-wide model

#### Scenario: Backup from another provider accepted
- **WHEN** the planner stage of an agent type runs on a Gemini model and an admin sets its backup to an Anthropic model
- **THEN** the setting is saved and the next planner call of that agent type that the Gemini model does not answer runs on the Anthropic model

#### Scenario: Backup from the same provider refused
- **WHEN** the planner stage of an agent type runs on a Gemini model and an admin tries to set its backup to another Gemini model
- **THEN** the save is refused with an error saying the backup must be from a different provider, and the stage keeps its previous backup

#### Scenario: Primary change that collides with the backup refused
- **WHEN** a stage of an agent type has an Anthropic backup and an admin tries to change its primary to an Anthropic model
- **THEN** the save is refused with an error naming the stage and saying the primary and the backup would share a provider; the admin changes or clears the backup first

#### Scenario: Backup cleared
- **WHEN** an admin sets a stage's backup to "none"
- **THEN** the stage has no backup for that agent type and a failed primary call fails the stage as before

#### Scenario: Backup whose provider became unavailable
- **WHEN** a stage's saved backup is an OpenAI model and the deployment no longer has an OpenAI key
- **THEN** the stage behaves as if it had no backup, and the models tab shows the backup as "none"

### Requirement: Admin settings show and edit both models per stage
The models tab of the agent type screen SHALL show, for each stage this agent type runs, the primary model picker and below it a backup model picker; a stage the agent type does not run SHALL NOT be shown. The backup picker SHALL offer "none" and only the available models of providers other than the current primary's provider; when the admin changes the primary, the backup picker's options SHALL follow the new provider. A refused save SHALL show the server's error on the tab and leave the pickers on the saved values. The general settings screen (`#/settings`) SHALL NOT show model pickers. The admin stages page (`#/llm-stages`) SHALL show, for each stage, the primary model and the backup model (or "none") with their providers, once per agent type that runs the stage.

#### Scenario: Backup options follow the primary's provider
- **WHEN** an admin changes a stage's primary from a Gemini model to a GPT model on the models tab
- **THEN** that stage's backup picker now lists Gemini and Claude models (and "none"), not GPT models

#### Scenario: Refused save shown
- **WHEN** a save is refused because primary and backup would share a provider
- **THEN** the models tab shows the error text and the pickers show the values that are actually saved

#### Scenario: Stage the agent type does not run
- **WHEN** an admin opens the models tab of the annual report agent
- **THEN** the questionnaire mapping stage is not listed

#### Scenario: Settings screen
- **WHEN** an admin opens `#/settings`
- **THEN** no "language model" section is shown

#### Scenario: Stages page
- **WHEN** an admin opens `#/llm-stages` and the planner runs on a GPT model for the capital declaration agent and on a Claude model with a Gemini backup for the annual report agent
- **THEN** the planner stage shows one model line per agent type, each with its primary, its backup or "none", and the providers

### Requirement: Admin chooses the Anthropic cache lifetime
The models tab of the agent type screen SHALL show one "Anthropic cache lifetime" picker with exactly two options, "5 minutes" and "1 hour", and a short line under it stating the trade-off: writing the cache costs 1.25 times the input price for 5 minutes and 2 times for 1 hour, and reading it costs about a tenth. The setting SHALL be one value per agent type that applies to every stage, every accountant and every client of that agent type. With nothing saved, the value SHALL be "5 minutes"; at the deploy of this change every agent type SHALL start with the platform value saved before. A change SHALL take effect from the next Anthropic call of that agent type without a restart. The server SHALL refuse any other value. Only admins SHALL read or change it. The picker SHALL be shown only when the deployment can call Anthropic (its API key is set).

#### Scenario: Default
- **WHEN** no lifetime was ever saved for an agent type and one of its Anthropic calls runs
- **THEN** the call asks for a 5-minute cache and the picker shows "5 minutes"

#### Scenario: Admin switches to 1 hour
- **WHEN** an admin picks "1 hour" on the models tab of the annual report agent and saves
- **THEN** the next Anthropic call of an annual report client asks for a 1-hour cache and its call row records "1 hour", with no restart, and a capital declaration call keeps its own lifetime

#### Scenario: Invalid value refused
- **WHEN** a save request carries a lifetime other than the two options
- **THEN** the server refuses it and the saved value does not change

#### Scenario: No Anthropic key
- **WHEN** the deployment has no Anthropic API key
- **THEN** the picker is not shown
