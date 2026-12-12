## MODIFIED Requirements

### Requirement: Cost by call type
The tab SHALL show a card "cost by call type" with one row per call type (the recorded purpose, labeled as the admin call browser labels it: "Planner", "Extract Document", ...), sorted by cost descending, with: number of calls, number of failed calls, cost, share of the total cost in percent, and average cost per call. A donut chart beside the table SHALL show the cost share by type with the total in its centre. A type whose calls are all unpriced SHALL show `$0` and a 0% share.

#### Scenario: Two types
- **WHEN** a client has 3 planner calls costing 0.0300 USD in total and 1 file_content_extraction call costing 0.0100 USD
- **THEN** the table shows "Planner" with 3 calls, `$0.0300`, 75%, `$0.0100` per call, then "Extract Document" with 1 call, `$0.0100`, 25%, `$0.0100` per call

#### Scenario: Failed calls in a type
- **WHEN** one of the planner calls failed
- **THEN** the Planner row shows 1 failed call and keeps its cost
