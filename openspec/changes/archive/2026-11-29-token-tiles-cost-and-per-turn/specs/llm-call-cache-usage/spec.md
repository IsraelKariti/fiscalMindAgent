## ADDED Requirements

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
