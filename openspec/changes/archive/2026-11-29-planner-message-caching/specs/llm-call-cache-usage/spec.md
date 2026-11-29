## MODIFIED Requirements

### Requirement: Anthropic requests ask for prompt caching
Every request sent to an Anthropic model that has system instructions SHALL ask the provider to cache the fixed start of the request: the tool definitions and the system instructions. The request SHALL ask for the cache lifetime that the admin setting holds at the time of the call (see `llm-model-settings`). A request with no system instructions SHALL be sent without a cache request.

A request of a stage that answers in a tool loop (the planner) SHALL also ask the provider to cache its input:

- When the stage's input declares a cache boundary (the end of the planner's old conversation, see `planner-prompt-caching`), the request SHALL mark that boundary with the admin setting's lifetime.
- Every turn of the loop SHALL mark the end of the newest message of the request (on the first turn the end of the input; on later turns the end of the newest tool results or corrective note) with a 5-minute lifetime.

A request of any other stage SHALL keep its per-call input outside the cached part, as before. A request SHALL never carry more than the provider's maximum number of marks, and a mark with a longer lifetime SHALL never come after a mark with a shorter one. Requests to other providers SHALL carry no mark.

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
- **THEN** the request marks the instructions and the old conversation with 1 hour and the end of the newest message with 5 minutes

#### Scenario: Setting is 5 minutes
- **WHEN** the admin setting is 5 minutes
- **THEN** every mark of the request asks for 5 minutes

#### Scenario: Single-answer stage
- **WHEN** a stage that answers with one JSON object (for example file classification) runs on an Anthropic model
- **THEN** its request carries only the mark on the system instructions

### Requirement: A call records cache-write tokens and their price
Every LLM call row SHALL record the number of tokens the call wrote into the provider's prompt cache, separately for each cache lifetime (5 minutes, 1 hour), and the price per token that applied to each lifetime at the time of the call. The row's cache-write total SHALL be the sum of the two. Cache-write tokens SHALL be counted inside the row's input tokens, the same way cached (cache-read) tokens are. A call on a provider that has no cache-write charge, a failed call, and a row recorded before cache writes were recorded SHALL carry 0 cache-write tokens. A row recorded before this change SHALL be read as having written all of its cache-write tokens with the lifetime it recorded. When the price list has no cache-write price for the model, the system SHALL use the provider's published multiple of the input price for each lifetime (Anthropic: 1.25 times for 5 minutes, 2 times for 1 hour).

#### Scenario: Anthropic call that writes the cache
- **WHEN** an Anthropic call returns 45,000 cache-creation tokens with a 1-hour lifetime, 7,000 other input tokens and 0 cache-read tokens
- **THEN** the row records 52,000 input tokens, 45,000 cache-write tokens for 1 hour, 0 for 5 minutes, and 0 cached tokens

#### Scenario: OpenAI or Gemini call
- **WHEN** a call runs on an OpenAI or Gemini model
- **THEN** the row records 0 cache-write tokens for both lifetimes

#### Scenario: Planner run with several model turns
- **WHEN** one planner call takes two model turns, the first writing 45,000 tokens into the cache and the second reading them
- **THEN** the row records 45,000 cache-write tokens and 45,000 cached tokens, each the sum over the turns

#### Scenario: Both lifetimes in one call
- **WHEN** a planner call writes 45,000 tokens with a 1-hour lifetime (tools and instructions) and 11,000 tokens with a 5-minute lifetime (the per-run input)
- **THEN** the row records 45,000 for 1 hour, 11,000 for 5 minutes, a total of 56,000, and the price of each lifetime

#### Scenario: Row recorded before this change
- **WHEN** a row from before this change recorded 45,000 cache-write tokens and the lifetime "1 hour"
- **THEN** it reads as 45,000 for 1 hour and 0 for 5 minutes, and its cost is unchanged

### Requirement: The call page shows cache-write tokens, the cache lifetime and the raw usage
The admin call page (`#/llm-calls/<id>`) SHALL show a "cache-write tokens" tile in the token tiles row, after the cached-tokens tile and before the total cost. The tile SHALL be shown on every call, with 0 when the call wrote nothing. The tile SHALL show the total cache-write tokens and their total cost, and one line for each lifetime the call wrote with ("5 minutes", "1 hour"), holding that lifetime's token count and its price per million tokens. A call that wrote nothing SHALL show the lifetime the call asked for on its instructions, and a dash when the call carried no cache request. The page SHALL show the raw usage as a copyable JSON section, one block per turn, and SHALL say that none was recorded when the row has none. The admin API that serves a call SHALL return the per-lifetime counts and prices, the lifetime asked for, and the raw usage. The "copy details" text of a call and the `npm run call` output SHALL include them. The per-turn tiles rows SHALL follow the same rule for their cache-write tile.

#### Scenario: Call that wrote the cache with a 1-hour lifetime
- **WHEN** an admin opens a `claude-opus-5` call that wrote 45,000 tokens into the cache with a 1-hour lifetime and nothing with 5 minutes
- **THEN** the cache-write tile shows 45,000 and one line "1 hour — 45,000 at $10.000 / million tokens"

#### Scenario: Call that wrote with both lifetimes
- **WHEN** an admin opens a `claude-opus-5` call that wrote 45,000 tokens with 1 hour and 11,000 with 5 minutes
- **THEN** the tile shows 56,000, the line "1 hour — 45,000 at $10.000 / million tokens", the line "5 minutes — 11,000 at $6.250 / million tokens", and the cost $0.5188

#### Scenario: Tiles still explain the cost
- **WHEN** an admin opens any priced call
- **THEN** the sum of the five tile costs equals the total cost shown, up to rounding of the displayed figures

#### Scenario: Call on a provider with no cache request
- **WHEN** an admin opens a Gemini call
- **THEN** the cache-write tile shows 0 and a dash for the lifetime

#### Scenario: Raw usage section
- **WHEN** an admin opens a two-turn Anthropic planner call
- **THEN** the page shows two raw usage JSON blocks, each with the provider's own field names, and each can be copied

#### Scenario: Row recorded before this change
- **WHEN** an admin opens a call recorded before cache writes were recorded
- **THEN** the cache-write tile shows 0, the lifetime shows a dash, and the raw usage section says none was recorded
