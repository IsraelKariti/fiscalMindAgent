# llm-call-cache-usage Specification

## Purpose

What an LLM call records and shows about token usage and prompt caching: the provider's raw usage report, the tokens written into the provider's prompt cache and their price, the cache lifetime the call asked for, how these enter the call's cost, and when a request asks the provider to cache.

## Requirements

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

### Requirement: The call's cost includes cache-write tokens at their own rate
The cost stored on a call row SHALL be: input tokens that are neither cached nor cache-write at the input price, cached tokens at the cached price, cache-write tokens at the cache-write price, output tokens at the output price, and thinking tokens at the thinking price. A row with 0 cache-write tokens SHALL cost exactly what it costs today.

#### Scenario: Cache-write call on claude-opus-5 with a 5-minute lifetime
- **WHEN** a call has 52,000 input tokens of which 45,000 are cache-write, 600 output tokens, input price $5 per million, cache-write price $6.25 per million and output price $25 per million
- **THEN** the stored cost is 7,000 × $5/M + 45,000 × $6.25/M + 600 × $25/M = $0.33125

#### Scenario: Call with no cache-write tokens
- **WHEN** a call has 0 cache-write tokens
- **THEN** its stored cost equals the cost computed by the rule in force before this change

### Requirement: A call records the cache lifetime it asked for
Every LLM call row SHALL record the cache lifetime its request asked the provider for: "5 minutes", "1 hour", or none when the request carried no cache request. The value SHALL come from the request that was sent, so a later change of the admin setting does not change old rows.

#### Scenario: Setting changed after the call
- **WHEN** a call ran while the setting was 5 minutes and the admin then sets 1 hour
- **THEN** the old call's row still says 5 minutes and the next Anthropic call's row says 1 hour

#### Scenario: Call with no cache request
- **WHEN** a call runs on an OpenAI or Gemini model
- **THEN** its row records no cache lifetime

### Requirement: A call records the provider's raw usage report
Every successful LLM call row SHALL store the usage block(s) the provider returned, unchanged: every field and value as received, with no renaming, no summing and no dropped fields. A call that took several model turns SHALL store one block per turn, in turn order. A failed call, and a row recorded before this change, SHALL store none. Raw usage carries token counts only; prices are never part of it.

#### Scenario: Anthropic single-turn call
- **WHEN** an Anthropic call returns a usage block with `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens` and a nested cache-creation breakdown
- **THEN** the row stores that block with all of those fields and values

#### Scenario: Two-turn planner call
- **WHEN** a planner call takes two model turns
- **THEN** the row stores two usage blocks, the first turn's first

#### Scenario: Failed call
- **WHEN** a call fails on every attempt
- **THEN** the row stores no raw usage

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

### Requirement: Usage totals count cache-write tokens at their own rate
The stored usage totals (per day, accountant, agent instance and model, and the lifetime totals per accountant and model) SHALL add up cache-write tokens separately for each cache lifetime (5 minutes, 1 hour), from every call counted after this change. The cost that the admin usage page (`#/usage`) and the per-accountant usage totals show SHALL price those tokens at the model's cache-write rate for their lifetime, with the same rule as a single call's cost, so that for calls made at unchanged prices a day's cost equals the sum of its calls' costs. Totals counted before this change SHALL carry 0 cache-write tokens and keep their cost. The usage page's table SHALL show a "cache-write" token column, next to the cached column, holding the sum of both lifetimes.

#### Scenario: A day with one cache-write call
- **WHEN** the only call of a day on `claude-opus-5` has 52,000 input tokens of which 45,000 are cache-write with a 5-minute lifetime, and 600 output tokens
- **THEN** the usage page shows 45,000 in the cache-write column for that day and model, and the cost $0.33125, the same as the call page

#### Scenario: Both lifetimes on one day
- **WHEN** one call of a day writes 10,000 tokens with a 5-minute lifetime and a later call, after the admin changed the setting, writes 10,000 tokens with a 1-hour lifetime
- **THEN** the cache-write column shows 20,000 and the cost prices 10,000 at the 5-minute rate and 10,000 at the 1-hour rate

#### Scenario: Days before this change
- **WHEN** an admin views a day counted before this change
- **THEN** the cache-write column shows 0 and the day's cost is what it was before

### Requirement: A figure shown as input tokens counts only tokens billed at the input price
Every figure the app labels or presents as "input tokens" SHALL be the full-price input tokens: the recorded input tokens minus the cached (cache-read) tokens minus the cache-write tokens, never below 0. This holds for a single call and for any sum or average over calls or usage totals. The recorded row keeps its input total unchanged (cached and cache-write tokens stay counted inside it); only what is shown changes. No cost figure changes.

The rule SHALL apply on:
- the call page (`#/llm-calls/<id>`) input tokens tile;
- the admin call list tokens column, which SHALL read input / output / thinking / cached / cache-write;
- the call line of the conversation trace and of the admin conversations card (input / output);
- the client cost tab tokens tile context (see `admin-cost-tab`);
- the usage page (`#/usage`) input tokens column;
- the accountant page per-model usage table, which SHALL also show a cached column and a cache-write column;
- the versions page (see `cost-per-version`).

A figure that shows the total tokens of a call or of a group of calls (the cost tab tokens tile, the cost graph "tokens" measure and its bucket list, the usage page "tokens" measure) SHALL count every token of the call: full-price input, cached, cache-write, output and thinking.

The "copy details" text of a call and the `npm run call` output SHALL carry the full-price input token count as its own field, next to the recorded input total.

#### Scenario: Call that read the cache
- **WHEN** an admin opens a call that recorded 54,193 input tokens, of which 42,768 are cached and 0 are cache-write
- **THEN** the input tokens tile shows 11,425 with the input price, and the cached tile shows 42,768 with the cached price

#### Scenario: Call that wrote the cache
- **WHEN** an admin opens a call that recorded 52,000 input tokens, of which 45,000 are cache-write and 0 are cached
- **THEN** the input tokens tile shows 7,000 and the cache-write tile shows 45,000

#### Scenario: Two-turn call
- **WHEN** a planner call took two turns and recorded 107,138 input tokens, of which 85,536 are cached
- **THEN** the input tokens tile shows 21,602

#### Scenario: Tiles explain the cost
- **WHEN** an admin opens any priced call
- **THEN** the sum of each tile's token count times that tile's price equals the total cost shown

#### Scenario: Call list row
- **WHEN** the call list shows a call with 54,193 recorded input tokens, 42,768 cached, 0 cache-write, 727 output and 0 thinking tokens
- **THEN** its tokens cell reads `11,425 / 727 / 0 / 42,768 / 0`

#### Scenario: Usage page day
- **WHEN** the only call of a day recorded 52,000 input tokens of which 45,000 are cache-write
- **THEN** the usage table shows 7,000 in the input column and 45,000 in the cache-write column for that day

#### Scenario: Total tokens keep every token
- **WHEN** a client's only call recorded 54,193 input tokens (42,768 cached), 727 output tokens and 0 thinking tokens
- **THEN** the cost tab tokens tile and the cost graph "tokens" measure show 54,920

#### Scenario: Provider with no cache
- **WHEN** a call recorded 9,000 input tokens with 0 cached and 0 cache-write tokens
- **THEN** every screen shows 9,000 input tokens for it

#### Scenario: Copy details
- **WHEN** an admin presses "copy details" on a call with 54,193 recorded input tokens of which 42,768 are cached
- **THEN** the copied JSON holds the recorded total 54,193 and a full-price input count of 11,425

### Requirement: Each token tile shows the cost of its tokens
On the admin call page (`#/llm-calls/<id>`), each of the five token tiles (input, output, thinking, cached, cache-write) SHALL show the dollar cost of its tokens, in addition to the token count and the price per million tokens. The cost SHALL be the token count the tile shows times the price the tile shows. A tile with 0 tokens SHALL show a cost of $0. A tile whose price was not recorded SHALL show a dash for the cost. The total-cost tile is unchanged.

#### Scenario: Call that read the cache
- **WHEN** an admin opens a call whose tiles show 20,997 input tokens at $5 per million, 1,111 output tokens at $25 per million and 90,206 cached tokens at $0.50 per million
- **THEN** the input tile shows the cost $0.1050, the output tile $0.0278 and the cached tile $0.0451

#### Scenario: Tile with no tokens
- **WHEN** an admin opens a call with 0 cache-write tokens and a recorded cache-write price
- **THEN** the cache-write tile shows 0 tokens and a cost of $0

#### Scenario: Price not recorded
- **WHEN** an admin opens a call whose row has no recorded price for a kind of token
- **THEN** that tile shows a dash for the price and a dash for the cost

#### Scenario: Tile costs add up to the total
- **WHEN** an admin opens any priced call
- **THEN** the sum of the five tile costs equals the total cost shown, up to rounding of the displayed figures

### Requirement: The six tiles of a tiles row sit on one line
On the admin call page, a tiles row (the row for the whole call, and each turn row) SHALL show its six tiles on one line: the five token tiles and the cost tile. The cost tile SHALL be the last tile of that line and SHALL NOT drop to a line of its own on a desktop-width window. On a window too narrow to hold six tiles, the row MAY wrap.

#### Scenario: Whole-call row on a desktop window
- **WHEN** an admin opens a call on a desktop-width window
- **THEN** the input, output, thinking, cached, cache-write and total-cost tiles are on one line, with the total-cost tile last

#### Scenario: Turn row on a desktop window
- **WHEN** an admin opens a two-turn call on a desktop-width window
- **THEN** each turn row shows its five token tiles and its turn-cost tile on one line

#### Scenario: Narrow window
- **WHEN** an admin opens a call on a phone-width window
- **THEN** the tiles wrap onto more lines and no tile text is cut

### Requirement: A multi-turn call shows a row of token tiles for each turn
When a call took more than one model turn, the admin call page SHALL show, below the existing tiles row, one row of tiles for each turn, in turn order, each row labelled with its turn number. A turn row SHALL hold the same five token tiles as the existing row (input, output, thinking, cached, cache-write), each with that turn's token count, the price per million tokens and the cost, plus a tile with that turn's cost. The turn's input tile SHALL count only the tokens billed at the input price, the same rule as the existing input tile. The existing tiles row SHALL stay and keep showing the sum over all turns and the call's total cost. A call that took one turn SHALL show no turn rows.

The per-turn counts SHALL come from the provider's raw usage report stored on the call, so a multi-turn call recorded before this change shows turn rows too. A call with no stored raw usage (a failed call, or a row older than the raw usage report) SHALL show no turn rows. For each kind of token, the per-turn counts SHALL add up to the count on the existing tile.

The admin API that serves one call SHALL return the per-turn token counts, in turn order. The "copy details" text of a call and the `npm run call` output SHALL include them.

#### Scenario: Two-turn Anthropic planner call
- **WHEN** an admin opens a call on a model priced at $5 per million input, $25 per million output and $0.50 per million cached, whose first turn used 10,089 input tokens, 813 output tokens and 45,103 cached tokens, and whose second turn used 10,908 input tokens, 298 output tokens and 45,103 cached tokens
- **THEN** the existing row shows 20,997 input, 1,111 output and 90,206 cached tokens, the row "turn 1" shows 10,089 input ($0.0504), 813 output ($0.0203), 45,103 cached ($0.0226) and the turn cost $0.0933, and the row "turn 2" shows 10,908 input, 298 output and 45,103 cached with their costs

#### Scenario: Turn that wrote the cache
- **WHEN** an admin opens a two-turn call whose first turn wrote 45,000 tokens into the cache and whose second turn read them
- **THEN** the "turn 1" row shows 45,000 on the cache-write tile and 0 on the cached tile, and the "turn 2" row shows 0 on the cache-write tile and 45,000 on the cached tile

#### Scenario: Single-turn call
- **WHEN** an admin opens a call that took one model turn
- **THEN** the page shows only the existing tiles row

#### Scenario: Call with no raw usage
- **WHEN** an admin opens a failed call or a call recorded before raw usage was stored
- **THEN** the page shows only the existing tiles row

#### Scenario: Turn rows add up
- **WHEN** an admin opens any multi-turn call with stored raw usage
- **THEN** for each of the five kinds of token, the sum of the turn rows equals the existing tile

#### Scenario: Copy details
- **WHEN** an admin presses "copy details" on a two-turn call
- **THEN** the copied JSON holds two per-turn entries, the first turn's first, each with its five token counts
