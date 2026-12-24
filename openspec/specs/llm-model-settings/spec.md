# llm-model-settings Specification

## Purpose

Which language model each LLM stage of the pipeline runs on: the admin-chosen primary model per stage, an optional backup model on another provider, and when a call falls back from the primary to the backup.

## Requirements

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

### Requirement: A call falls back to the backup when the primary does not answer
When a stage has a backup model, a call on its primary model SHALL get one attempt and, on a transient failure (rate limit, server error, overload, timeout or network failure), one retry; no more. When that retry fails too, or when the provider rejects the request outright with an API error, the system SHALL send the same request (same instructions, same contents, same answer schema or tools, same temperature) to the backup model and SHALL use the backup's answer exactly as it would have used the primary's: the same code gate checks it, the same usage accounting applies, with the backup model and its provider recorded as the model that served the call. The backup call SHALL get the full retry loop of a normal call (five attempts today). If the backup fails too, the stage fails with the backup's error. A stage with no backup SHALL keep the full retry loop on its primary, as today.

The system SHALL NOT fall back when: the stage has no usable backup; the call was refused by the daily spend cap (the budget stop is not a provider failure); the primary answered but with an empty or refused answer (the model did answer); or the caller pinned the model explicitly (the evals harness), in which case the pinned model is the only one tried.

#### Scenario: Primary times out twice, backup answers
- **WHEN** a file-classification call on the primary Gemini model times out on its first attempt and again on its one retry, and the stage's backup is an OpenAI model
- **THEN** no third attempt goes to Gemini; the same file and prompt are sent to the OpenAI model, its answer goes through the classification gate, and the call is accounted to the OpenAI model

#### Scenario: Primary recovers on its retry
- **WHEN** a call on the primary fails once with a 503 and the one retry succeeds
- **THEN** the primary's answer is used and the backup is not called

#### Scenario: No backup keeps the full retry loop
- **WHEN** a stage has no backup and its primary fails with a 503
- **THEN** the primary is retried up to the full attempt count as today before the stage fails

#### Scenario: Primary rejects the request
- **WHEN** the primary provider answers an extraction call with an API error (for example 400 or 401) and a backup is set
- **THEN** the request is sent once to the backup model and its answer is used

#### Scenario: Both fail
- **WHEN** the primary and then the backup both fail
- **THEN** the stage fails with the backup's error, and both failures are recorded

#### Scenario: Spend cap reached
- **WHEN** the daily spend cap refuses a call before it is sent and the stage has a backup
- **THEN** no call is sent to either model and the refusal stands

#### Scenario: Harness pins a model
- **WHEN** the evals harness runs a stage with an explicit model
- **THEN** only that model is tried, whatever backup the admin set

#### Scenario: Planner on OpenAI falls back mid-continuation
- **WHEN** the planner's primary is an OpenAI model whose continuation turns fail before the closing tool call and the backup is a Gemini model
- **THEN** the whole planner request is sent fresh to the Gemini model and only the Gemini answer's tool calls reach the gate (no tool call of the failed OpenAI turns is kept)

### Requirement: A fallback is visible in the records
The failed primary call and the backup call SHALL each be recorded as their own LLM call row (the primary with its error, the backup with its answer), so the admin call browser and the client's trace show both, in order. The backup call's row SHALL carry a fallback mark naming the primary model it replaced, that model's provider, and the reason the primary did not serve the call (the status, "timeout", "network", or "provider held" when the primary's provider was held and the backup took the call without a primary attempt). A row of a call that was not a fallback SHALL carry no mark. The mark SHALL be written for every backup call, whether or not the call belongs to a client. For a call made for a client, the trace SHALL also carry one code step between the two call rows, named as a model fallback, stating the stage, the primary model and its provider, the reason the primary failed (the status, "timeout" or "network", with the error text), and the backup model and its provider. The step SHALL follow the existing trace rules: visible to admins only, with its own step link and copyable details. The admin call browser's call modal SHALL show, on a marked row, one line "fallback for <primary model> (<reason>)". The server log SHALL also note every fallback at warning level.

#### Scenario: Trace after a fallback
- **WHEN** an admin opens, with the LLM calls and code steps toggles on, the trace of a client whose planner call fell back from Gemini to Claude
- **THEN** the timeline shows the failed Gemini call row (status error), then the fallback step naming both models and the reason, then the Claude call row with the answer

#### Scenario: Backup row carries the mark
- **WHEN** a planner call on `claude-opus-5` fails with status 400 and the backup `gpt-6-astra` answers
- **THEN** the `gpt-6-astra` call row records fallback from `claude-opus-5` (anthropic), reason "status 400", and the `claude-opus-5` error row carries no mark

#### Scenario: Call modal of a backup row
- **WHEN** an admin opens that `gpt-6-astra` call in the call browser
- **THEN** the modal shows "fallback for claude-opus-5 (status 400)" next to the model

#### Scenario: Client-less backup call
- **WHEN** a call with no client (for example the questionnaire mapping of an instance) falls back
- **THEN** no trace step is written, but the backup row still carries the mark

#### Scenario: Accountant view
- **WHEN** an accountant views the same conversation
- **THEN** no call row and no fallback step is shown, as for every trace row today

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

### Requirement: The stage that reads the content of a file is named file_content_extraction
The LLM stage that reads one file and returns the content of that file as fields SHALL be named `file_content_extraction`. Every call of the stage SHALL be stored under that name, and every screen that names the stage of a call SHALL show the label "File Content Extraction". The name `extract_document` SHALL NOT be used for a new call.

Every call of the stage that was stored under the name `extract_document` SHALL be shown, counted and filtered under `file_content_extraction`, together with the new calls, as one stage.

The primary model and the backup model that the admin chose for the stage, for each agent type, SHALL stay as they were before the rename, and the models tab SHALL show them under the stage `file_content_extraction`.

The request that the stage sends to the model SHALL NOT change because of the rename. A trace step that was stored before the rename SHALL keep the stage name it was stored with.

#### Scenario: A new call of the stage
- **WHEN** a file is tied to a document and the stage reads the file
- **THEN** the stored call has the stage `file_content_extraction`, and the conversation trace shows it with the label "File Content Extraction"

#### Scenario: Calls stored before the rename
- **WHEN** a client has 4 calls of the stage that were stored under `extract_document`, and 1 call stored after the rename
- **THEN** the cost tab shows one line for the stage, "File Content Extraction", with 5 calls

#### Scenario: The chosen models are kept
- **WHEN** the admin had chosen a primary model and a backup model for the stage of the capital declaration agent type before the rename
- **THEN** the models tab of that agent type shows the same two models for the stage `file_content_extraction`, and the next call of the stage runs on that primary model

#### Scenario: An agent type with no chosen model for the stage
- **WHEN** no model was ever chosen for the stage of an agent type
- **THEN** after the rename the stage of that agent type still runs on the default model of the stage

#### Scenario: A trace step stored before the rename
- **WHEN** the admin opens a `translate_request` step that was stored for a call of the stage before the rename
- **THEN** the step shows the stage name `extract_document`, as it was stored

#### Scenario: The evals stage
- **WHEN** the owner runs the evals with `--stages file_content_extraction`
- **THEN** the cases of the stage run, and the report names the stage `file_content_extraction`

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
