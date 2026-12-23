## ADDED Requirements

### Requirement: The screen call of a client message records the message
The `injection_detection_llm` call that reads the text of a message the client sent SHALL record that message on the call's record, as the same call on a file records its file. The call on a file SHALL keep recording its file and no message. The call on the answers of the intake form SHALL record neither. The conversation data an admin receives SHALL name the message of each call that recorded one. Calls recorded before this requirement existed are not rewritten and keep no message.

#### Scenario: Text message
- **WHEN** a client sends a WhatsApp text and the screen's LLM call runs on it
- **THEN** the call's record names that message

#### Scenario: Screen after a provider outage
- **WHEN** a message waited because the screen's provider was held, and the recovery screens it later
- **THEN** the call's record names that message

#### Scenario: File
- **WHEN** the screen's LLM call reads the file "harel.pdf"
- **THEN** the call's record names the file and no message

#### Scenario: Old call
- **WHEN** an admin opens a conversation whose screen calls were recorded before this change
- **THEN** those calls name no message

### Requirement: The code steps of a planner run record the run
Every code step written while a planner run executes SHALL record the id of that run. The id SHALL be the id the run's `planner` call and the run's draft already carry. This covers the `validate_message` step of every turn, every tool-call step (accepted or refused), every state change the run wrote (for example `document.collected`, `document.claimed`, `document.retired`, `goal.completed`), the steps of an email the run started (for example the team question email), and the `conclude` step. A step written outside a planner run SHALL record no run: the screen of a message, the reading of a received file before a run, the sending of a scheduled message, and every action of an admin or an accountant.

What each step records in its details SHALL NOT change, and the step detail modal SHALL NOT change. Which calls record a run SHALL NOT change: the `planner` calls only, as today. Steps recorded before this requirement existed are not rewritten and keep no run.

#### Scenario: Collect run
- **WHEN** a run ties a file, marks a document collected and schedules a message
- **THEN** its `validate_message`, `tie_file`, `mark_collected`, `document.collected`, `send_whatsapp_text` and `conclude` steps all record the same run id as the run's `planner` call

#### Scenario: Team question
- **WHEN** a run asks the team a question and the email to the team member is sent while the run goes on
- **THEN** the `ask_team` step and the email's step record that run

#### Scenario: Message sent later
- **WHEN** the message a run scheduled is sent ten minutes after the run ended
- **THEN** the `wa.text_sent` step records no run

#### Scenario: Screen before the run
- **WHEN** a client message is screened and the planner runs after it
- **THEN** the `injection_detection_regex` and `validate_injection_scan` steps record no run

#### Scenario: Cost screens
- **WHEN** a run reads a file's content during a tie
- **THEN** the `file_content_extraction` call records no run, and the cost of the run's draft is the same as before this change

#### Scenario: Old step
- **WHEN** an admin opens a `conclude` step recorded before this change
- **THEN** the step has no run

### Requirement: The adapter steps record their LLM call
Each code step that the call path records around one LLM call SHALL record the id of the LLM call it belongs to:
- a `translate_request` step and a `restore_answer` step record the call whose request and answer they describe;
- an `api_key_switch` step records the call during which the key changed;
- a `fallback_model` step records the call that the backup model served.

A planner call of several turns is one call: its adapter steps record that one call. The id a step records SHALL be the id of the call's record, so the conversation data an admin receives can match the two. What each step records in its details and as its target SHALL NOT change. A call that records no steps today (a provider whose adapter changes nothing, the evals harness, a call with no client) SHALL record none. Steps recorded before this requirement existed are not rewritten and keep no call.

#### Scenario: Injection screen on a provider that translates
- **WHEN** the injection screen of a message runs on a provider whose adapter changes the request and the answer
- **THEN** the `translate_request` step recorded before the call and the `restore_answer` step recorded after it both record the id of that call's record

#### Scenario: Backup after a failed primary
- **WHEN** a call fails on the primary model and the backup model answers
- **THEN** the `translate_request` step of the primary records the failed primary call, and the `fallback_model` step and the backup's own adapter steps record the backup call

#### Scenario: Primary provider held
- **WHEN** the primary's provider is under an outage hold, so the request goes straight to the backup
- **THEN** the `fallback_model` step records the backup call

#### Scenario: Planner call of two turns
- **WHEN** a planner call takes two turns
- **THEN** its `translate_request` step and its `restore_answer` step record the one planner call

#### Scenario: Old step
- **WHEN** an admin opens a `restore_answer` step recorded before this change
- **THEN** the step has no call

## MODIFIED Requirements

### Requirement: Adapter translations are code steps in the trace
For every LLM call that a provider adapter translated, the trace SHALL show two code steps under the code-steps toggle: a request-translation step recorded before the call, and an answer-restore step recorded after it, each attributed to the client of the call and each opening the step detail modal like every other code step. A call whose adapter sent the request exactly as declared and changed nothing in the answer SHALL record no such steps.

Where the two steps show SHALL follow the grouped toggle: with the toggle on they are held under the row of their call (capability `conversation-step-blocks`); with the toggle off they are rows of the list in time order, as the scenarios below describe.

The request-translation step SHALL list, as labelled rows: the provider, the stage, the fields that lost their null option (by path), the fields removed from the required list, the schema keywords stripped (by keyword and path), the request fields left out, and whether the tools were marked strict. A translation that changed nothing in the schema but left out request fields SHALL still be recorded and SHALL say the schema is unchanged.

The answer-restore step SHALL list the nullable fields the adapter filled with null because the model left them out (by path), or say that nothing was filled. The step SHALL NOT alter the answer; it reports what the adapter did.

Both steps carry no result badge and no checks; they are informational and never fail a call.

#### Scenario: Anthropic injection screen
- **WHEN** the injection screen runs on an Anthropic model and the model leaves `evidence` out, and the grouped toggle is off
- **THEN** the trace shows, in time order, the translation step ("null removed: evidence; removed from required: evidence; left out: temperature"), the `Injection Screen` call chip, the restore step ("filled with null: evidence"), then the `validate_injection_scan` gate row

#### Scenario: Grouped
- **WHEN** the same injection screen is shown with the grouped toggle on
- **THEN** the translation step and the restore step show under the `Injection Screen` call's row when the admin opens the call's adapter control, and not as rows of the list

#### Scenario: Anthropic answer that holds text in a nullable field
- **WHEN** the model writes the text `"null"` into `evidence` instead of leaving the field out
- **THEN** the restore step says nothing was filled, and the following gate row shows the failed check as today

#### Scenario: OpenAI planner
- **WHEN** the planner runs on an OpenAI model
- **THEN** the translation step says the tools were marked strict and `temperature` was left out, and the restore step is not recorded because the adapter changes nothing in the answer

#### Scenario: Gemini
- **WHEN** any stage runs on a Gemini model
- **THEN** no translation or restore step is recorded

#### Scenario: Accountant
- **WHEN** an accountant opens their own client's conversation tab
- **THEN** the two steps are not shown, like every other code step
