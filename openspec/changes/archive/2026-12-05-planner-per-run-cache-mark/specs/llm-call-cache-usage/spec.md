## MODIFIED Requirements

### Requirement: Anthropic requests ask for prompt caching
Every request sent to an Anthropic model that has system instructions SHALL ask the provider to cache the fixed start of the request: the tool definitions and the system instructions. The request SHALL ask for the cache lifetime that the admin setting holds at the time of the call (see `llm-model-settings`). A request with no system instructions SHALL be sent without a cache request.

A request of a stage that answers in a tool loop (the planner) SHALL also ask the provider to cache its input:

- When the stage's input declares cache boundaries (the end of the planner's old conversation and the end of the planner's stable sections, see `planner-prompt-caching`), the request SHALL mark each declared boundary with the admin setting's lifetime. A stage SHALL declare at most two boundaries. A boundary that is the end of the whole input SHALL NOT be marked.
- Every turn of the loop SHALL mark the end of the newest message of the request (on the first turn the end of the input; on later turns the end of the newest tool results or corrective note) with a 5-minute lifetime.

A request of any other stage SHALL keep its per-call input outside the cached part, as before. A request SHALL never carry more than the provider's maximum number of marks (four), and a mark with a longer lifetime SHALL never come after a mark with a shorter one. Requests to other providers SHALL carry no mark. The copy of the request stored on the call SHALL list every mark that was sent, in request order.

#### Scenario: Two planner calls three minutes apart
- **WHEN** the planner runs on an Anthropic model for a client and runs again three minutes later for another client with the same tool set
- **THEN** the second call's recorded cached tokens cover the tool definitions and system instructions

#### Scenario: First call after the cache expired
- **WHEN** an Anthropic call runs and no call with the same fixed start ran within the cache lifetime
- **THEN** the call's recorded cached tokens are 0 and its recorded cache-write tokens cover at least the tool definitions and system instructions

#### Scenario: Fixed start below the provider's minimum
- **WHEN** an Anthropic call's tool definitions and system instructions are shorter than the provider's minimum cacheable size
- **THEN** the call succeeds

#### Scenario: Second turn of a planner run
- **WHEN** a planner run on an Anthropic model takes two turns
- **THEN** the second turn's cached tokens cover the tools, the instructions and the whole input of the first turn, and its cache-write tokens cover only what the first turn added (the model's answer and the tool results)

#### Scenario: Setting is 1 hour
- **WHEN** the admin setting is 1 hour and the planner runs for a client with an old conversation
- **THEN** the request carries four marks: the instructions, the old conversation and the stable sections with 1 hour, and the end of the newest message with 5 minutes

#### Scenario: Setting is 5 minutes
- **WHEN** the admin setting is 5 minutes
- **THEN** every mark of the request asks for 5 minutes

#### Scenario: Client with no old conversation
- **WHEN** the planner runs for a client to whom the agent has not delivered any message
- **THEN** the request carries three marks: the instructions and the stable sections with the admin setting's lifetime, and the end of the newest message with 5 minutes

#### Scenario: Single-answer stage
- **WHEN** a stage that answers with one JSON object (for example file classification) runs on an Anthropic model
- **THEN** its request carries only the mark on the system instructions
