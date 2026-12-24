## ADDED Requirements

### Requirement: The message judge is a stage with its own models
The message judge SHALL be one more LLM stage, `message_judge`, with the same model settings as every other stage: one primary model per agent type, an optional backup model of a different provider, shown and edited on the models tab of the agent type. A `message_judge` call SHALL use the models of the agent type of its client. When this change is deployed, the primary model of the stage on both agent types SHALL be Claude Haiku 5.5 when the deployment can call it, and otherwise the server's default model, with no backup. A fallback of the judge to its backup model SHALL be recorded as the fallback of any other stage.

#### Scenario: The judge on the models tab
- **WHEN** the admin opens the models tab of the annual report agent
- **THEN** the message judge is listed as a stage, with a picker for its primary model and a picker for its backup model

#### Scenario: Two agent types, two judge models
- **WHEN** the admin sets the judge of the capital declaration agent to a Claude model and the judge of the annual report agent to a Gemini model
- **THEN** a `message_judge` call of a capital declaration client runs on the Claude model and a `message_judge` call of an annual report client runs on the Gemini model

#### Scenario: The judge falls back
- **WHEN** the primary model of the judge does not answer and the stage has a backup model
- **THEN** the judge call runs on the backup model and the fallback is recorded
