## MODIFIED Requirements

### Requirement: Each entry shows a health badge
Each card SHALL show a health badge computed from that entry's finished accesses, newest first. A finished access is a session in status `delivered` or `failed`; `expired` and `cancelled` sessions are abandoned by the client and SHALL be ignored for health. A `failed` session whose error says the site listed no documents SHALL count as a successful login for health, because the site was reached and answered. A `failed` session whose error says the site refused the login because the details do not match its records SHALL count as a success for health in the same way, because the site was reached and answered and the cause is the client's details. The badge SHALL be:
- "no data yet" when the entry has no finished access;
- "healthy" when the most recent finished access succeeded;
- "warning" when the most recent finished access failed but the one before it succeeded or does not exist;
- "failing" when the two most recent finished accesses both failed.

A built entry SHALL also show the time of its last access and its outcome, and when that access failed, the stored error text. A details-mismatch access SHALL show its own outcome label, distinct from "failed".

#### Scenario: Last login worked
- **WHEN** Harel's finished accesses, newest first, are delivered, failed, delivered
- **THEN** the "Harel — study fund" card reads "healthy"

#### Scenario: One recent failure
- **WHEN** Harel's finished accesses, newest first, are failed, delivered
- **THEN** the card reads "warning" and shows the failure's error text

#### Scenario: Two failures in a row
- **WHEN** Harel's finished accesses, newest first, are failed, failed, delivered
- **THEN** the card reads "failing"

#### Scenario: No documents on the site
- **WHEN** the newest finished access failed with the "no documents found on the site" error
- **THEN** it counts as a successful login and the card reads "healthy"

#### Scenario: The site refused the details
- **WHEN** the newest finished access of "Altshuler Shaham — pension" failed with the "details mismatch" reason
- **THEN** it counts as a success for health, the card reads "healthy", and the last outcome shows the details-mismatch label

#### Scenario: Only abandoned sessions
- **WHEN** an entry's only sessions expired while waiting for the one-time code
- **THEN** the counts include them but the health reads "no data yet"
