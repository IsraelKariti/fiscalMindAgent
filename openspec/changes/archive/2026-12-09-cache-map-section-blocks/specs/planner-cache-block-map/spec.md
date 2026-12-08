## ADDED Requirements

### Requirement: Existing cache maps gain the token numbers without any manual step
After this change is deployed, the platform SHALL work out again, by itself, the cache map of every call whose recorded map holds no token numbers per part. No admin action SHALL be needed. The rules of the first run over old calls apply: the work is safe to start again, a call is not worked out twice, and a new call is handled before the waiting old calls. Until a call is worked out again, its page SHALL keep showing the map it has, with no token numbers.

#### Scenario: Call with a map from before this change
- **WHEN** the change is deployed and a planner call has a cache map with no token numbers
- **THEN** the call gets a map with a token number for every part, without any admin action

#### Scenario: Restart in the middle
- **WHEN** the platform restarts after half of those calls were worked out again
- **THEN** the calls that have token numbers are not worked out again, and the others get theirs

#### Scenario: Before the call is worked out again
- **WHEN** an admin opens a call whose map has no token numbers yet
- **THEN** the page shows the map with its statuses and names, and a dash in place of each token number

## MODIFIED Requirements

### Requirement: Count requests are spent only when the usage report does not give the answer
The platform SHALL count, with the provider's token-counting endpoint, the tokens of every start of the first turn's request that ends at a block border: the tools and the instructions alone, and the tools, the instructions and input blocks 1 to N for every N. Each count SHALL use the call's own model, tools and instructions.

A count SHALL be stored and reused: a request start that was counted once, for this call or for any earlier call on the same model, SHALL NOT be counted again. A call SHALL therefore send count requests only for the starts that are new. The count requests of one call SHALL be sent one at a time.

The end of the read SHALL still come from the usage report alone when the report gives it: a first turn that read 0 tokens (nothing was read); a first turn that stored 0 tokens (the read ended at the last cache mark of the request); and a first turn whose cache marks before the newest message all ask for the 1-hour lifetime, that stored 0 tokens with the 1-hour lifetime, and whose last 1-hour mark is on the block right before the newest-message mark (the read ended at that 1-hour mark). For every other call the end of the read SHALL be the border, among those the usage report allows, whose counted tokens are nearest to the reported cache-read tokens.

#### Scenario: First call of a client
- **WHEN** the first planner call of a client has 20 input blocks and none of its request starts was counted before
- **THEN** the platform sends 21 count requests, one for each border, one at a time

#### Scenario: Later call of the same client
- **WHEN** a later call of that client has the same tools, instructions and first 18 blocks, and 4 new blocks after them
- **THEN** the platform sends 4 count requests and reuses the 19 stored counts

#### Scenario: Two calls with identical requests
- **WHEN** two calls have the same model, tools, instructions and input blocks
- **THEN** the second call sends no count request

#### Scenario: Call that read everything it could
- **WHEN** a first turn with 1-hour marks on the instructions and on input blocks 71 and 72 reports 73,781 cache-read tokens and 0 tokens stored for 1 hour
- **THEN** the cache map says the read ended after input block 72, whatever the counts are

#### Scenario: Call whose read ended early
- **WHEN** a first turn with 150 input blocks reports cache-read tokens and 4,097 tokens stored for 1 hour
- **THEN** the cache map says the read ended at the border before the last 1-hour mark whose counted tokens are nearest to the reported cache-read tokens

#### Scenario: 5-minute lifetime
- **WHEN** the admin cache lifetime is 5 minutes and a first turn reports cache-read tokens above 0 and tokens stored for 5 minutes
- **THEN** the end of the read is the border before the last mark whose counted tokens are nearest to the reported cache-read tokens

#### Scenario: A count fails in the middle
- **WHEN** the 9th of 21 count requests of a call fails and the call is tried again later
- **THEN** the second try reuses the 8 stored counts and sends count requests only for the others

### Requirement: The map records how exact the result is
The provider's token count is an estimate. The platform SHALL record on the map the counted tokens of every border of the first turn's request, the reported cache-read tokens, whether the end of the read came from the usage report or from the counts, and the number of count requests this call sent. The counted tokens of the border where the read ended and the reported cache-read tokens SHALL both be shown, so a difference is visible.

#### Scenario: Count differs slightly from the usage report
- **WHEN** a first turn reports 68,514 cache-read tokens, the border after input block 63 counts 68,509 tokens and the border after input block 64 counts 72,712 tokens
- **THEN** the cache map says the read ended after input block 63 and records 68,509 counted tokens against 68,514 reported

#### Scenario: Map from the usage report alone
- **WHEN** the usage report alone gives the end of a call's read
- **THEN** the map records that the end came from the usage report, and still records the counted tokens of every border

#### Scenario: Every count was reused
- **WHEN** every request start of a call was counted before
- **THEN** the map records 0 count requests and the counted tokens of every border

### Requirement: The call page shows the cache map of the first turn
The admin call page (`#/llm-calls/<id>`) SHALL show a cache map section for every Anthropic planner call. The section SHALL list the parts of the first turn's request in the order the provider reads them: the tools, the instructions, then every input block. Each part SHALL carry one status:

- read from the cache;
- stored for 1 hour;
- stored for 5 minutes;
- sent without storing (a part after the last cache mark).

The status of a part that was not read SHALL come from the cache marks of the request: a part up to the last 1-hour mark is stored for 1 hour, a part after it and up to the last 5-minute mark is stored for 5 minutes, and a part after the last mark is sent without storing. Each status SHALL have its own colour, and the status SHALL also be written as text.

Each input block SHALL show its number and its name. The name SHALL be the name of the section the block holds, as written in the section's opening line, without the dashes and without the client's section code. The rules for the name:

- A block that holds one message of a message thread section SHALL be named by that section and the message number, for example `MESSAGE THREAD - EARLIER MESSAGES #2`. This holds also when the block carries the opening line of the section, and when it carries no opening line because the section was opened in an earlier block.
- A block that holds several messages of one section SHALL be named by the section and the range of the message numbers, for example `MESSAGE THREAD - NEW MESSAGES #55–#56`.
- A block that holds several sections (a call recorded before each section was its own block) SHALL be named by all of them, in order, joined by ` + `.
- A line that closes a section SHALL never name a block.
- A block in which no section and no message is found SHALL show its first line.

Each part that carries a cache mark SHALL show a visible sign of the mark with its lifetime (1 hour or 5 minutes), apart from the status. A part with no mark SHALL show no sign.

Each input block SHALL show the number of tokens it holds: the counted tokens of the request start that ends with the block, minus those of the start that ends before it. The tools and the instructions SHALL show one number together, shown on the instructions, with a note that it covers both; the provider counts them together. A part whose count is not recorded SHALL show a dash.

Above the list the section SHALL say in one line where the read ended and name the first part that was not read, by its number and its name. When nothing was read, the line SHALL say that the miss started in the tools or the instructions and that the provider does not tell the two apart. The section SHALL show the reported cache-read tokens, the counted tokens of the border where the read ended and the number of count requests.

When the map is not recorded yet the section SHALL say that it is being worked out. When the map could not be worked out the section SHALL say so and show the error. A planner call that gets no cache map (another provider, no stored request body, no raw usage) SHALL show no cache map section.

#### Scenario: The conversation grew between two runs
- **WHEN** an admin opens a call whose read ended after input block 74 of 76, with 1-hour marks on blocks 75 and 76 and a 5-minute mark on the newest message
- **THEN** the section shows the tools, the instructions and blocks 1 to 74 as read from the cache, blocks 75 and 76 as stored for 1 hour, and the line names block 75 with its name as the first part that was not read

#### Scenario: The tool list changed
- **WHEN** an admin opens a call whose first turn read 0 tokens
- **THEN** the section shows every part as stored, and the line says the miss started in the tools or the instructions

#### Scenario: Second call of a new client
- **WHEN** an admin opens a call whose read ended after the instructions
- **THEN** the section shows the tools and the instructions as read from the cache, every input block as stored, and the line names input block 1 with its name as the first part that was not read

#### Scenario: Names of a call with one section per block
- **WHEN** an admin opens a call whose blocks are the questionnaire, the type requirements, old messages 1 to 3, client identity, required documents, collection deadline, run context and the new messages section with message 4
- **THEN** the blocks are named `SUBMITTED QUESTIONNAIRE`, `DOCUMENT TYPE REQUIREMENTS`, `MESSAGE THREAD - EARLIER MESSAGES #1`, `MESSAGE THREAD - EARLIER MESSAGES #2`, `MESSAGE THREAD - EARLIER MESSAGES #3`, `CLIENT IDENTITY`, `REQUIRED DOCUMENTS`, `COLLECTION DEADLINE`, `RUN CONTEXT` and `MESSAGE THREAD - NEW MESSAGES #4`

#### Scenario: Names of an older call
- **WHEN** an admin opens a call recorded before each section was its own block, whose block 57 starts with the line that closes the old conversation and then holds client identity, intake status, team questions, required documents and website downloads
- **THEN** block 57 is named `CLIENT IDENTITY + INTAKE STATUS + TEAM QUESTIONS + REQUIRED DOCUMENTS + WEBSITE DOWNLOADS`

#### Scenario: Cache marks are visible
- **WHEN** an admin opens a call with 1-hour marks on the instructions and on blocks 12 and 17, and a 5-minute mark on block 21
- **THEN** the instructions and blocks 12 and 17 show the sign of a 1-hour mark, block 21 shows the sign of a 5-minute mark, and no other part shows a sign

#### Scenario: Tokens per part
- **WHEN** an admin opens a call whose counted tokens are 47,558 after the instructions, 48,900 after block 1 and 54,400 after block 2
- **THEN** the instructions show 47,558 tokens for the tools and the instructions together, block 1 shows 1,342 tokens and block 2 shows 5,500 tokens

#### Scenario: The token numbers explain the read
- **WHEN** an admin opens a call whose read ended after input block 63
- **THEN** the token numbers of the tools and instructions and of blocks 1 to 63 add up to the counted tokens shown for the end of the read

#### Scenario: Map not recorded yet
- **WHEN** an admin opens an Anthropic planner call a few seconds after it finished, before its map is recorded
- **THEN** the section says the cache map is being worked out

#### Scenario: Map could not be worked out
- **WHEN** an admin opens a call whose 5 tries all failed
- **THEN** the section says the cache map could not be worked out and shows the last error

#### Scenario: Old call still waiting
- **WHEN** an admin opens an old Anthropic planner call with a stored request body shortly after the deploy, before its map is recorded
- **THEN** the section says the cache map is being worked out

#### Scenario: Old call after the one-time run
- **WHEN** an admin opens an Anthropic planner call recorded before this change, with a stored request body and raw usage, after the old calls were worked out
- **THEN** the section shows its cache map, the same way as for a new call

#### Scenario: Call with no stored request body
- **WHEN** an admin opens a planner call recorded before request bodies were kept
- **THEN** the page shows no cache map section

### Requirement: The cache map is part of the call's data everywhere the call is read
The admin API that serves one call SHALL return the cache map: its state (worked out, being worked out, could not be worked out), where the read ended, the first part that was not read, the reported and counted tokens, the number of count requests, and the list of parts. Each part SHALL carry its status, its name, the lifetime of its cache mark when it has one, and its token number when it is recorded. The "copy details" text of a call and the `npm run call` output SHALL include the same data.

#### Scenario: Copy details
- **WHEN** an admin presses "copy details" on a call with a cache map
- **THEN** the copied JSON holds where the read ended, the first part that was not read, and for every part its status, its name, its cache mark and its tokens

#### Scenario: npm run call
- **WHEN** `npm run call` reads a local call with a cache map
- **THEN** its output holds the same cache map data as the admin API
