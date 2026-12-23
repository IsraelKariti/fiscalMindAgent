## MODIFIED Requirements

### Requirement: A client's document cost
A client's total cost SHALL be the sum of the recorded cost of every LLM call recorded for the client since the client was created (unpriced calls as zero, failed calls and calls of discarded drafts included; nothing recomputed from today's prices). The tab SHALL derive, per client:
- **cost per document with a file** = total cost ÷ documents with a file;
- **cost per settled item** = total cost ÷ settled items (documents with a file + items closed from the questionnaire + items closed in the conversation + items marked by hand);
- **file-reading cost** = the sum of the recorded cost of the client's calls that are tied to a file (classification, extraction, verification, splitting, and the injection screen of a file), and **conversation cost** = the rest.
A quotient whose divisor is zero SHALL read as undefined (`—`), never as zero or infinity. Costs SHALL be formatted as the cost tab formats a cost (`$0.0042`, `$0` when zero), with a `+` suffix when any counted call is unpriced.

A file screen call recorded before it recorded its file is not rewritten, and SHALL stay counted in the conversation cost.

#### Scenario: Two averages
- **WHEN** a client's calls recorded 1.20 USD in total and the client has 4 documents with a file and 2 items closed in the conversation
- **THEN** the client reads `$0.30` per document with a file and `$0.20` per settled item

#### Scenario: Nothing settled yet
- **WHEN** a client's calls recorded 0.05 USD and no item is settled
- **THEN** the client's total reads `$0.05` and both per-item costs read `—`

#### Scenario: Unpriced call
- **WHEN** one of a client's calls recorded no cost
- **THEN** every cost of that client carries the `+` suffix and the instance totals carry it too

#### Scenario: File screen call
- **WHEN** a client's calls are one file screen call of 0.16 USD that recorded its file, one classification call of 0.02 USD and one planner call of 0.05 USD
- **THEN** the client's file-reading cost reads `$0.18` and the conversation cost reads `$0.05`
