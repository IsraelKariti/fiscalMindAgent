## ADDED Requirements

### Requirement: The fixed document-fetch rules are part of the instructions
The rules of the document fetch that do not depend on the client or on the call SHALL be part of the planner's system instructions: the meaning of each fetch action (`client_agreed`, `start_login`, `cancel`), the rule for several documents at one site, the rule that the client passes the code on WhatsApp, and the rule for continuing a conversation on WhatsApp. The instructions SHALL state that these rules apply only when a DOCUMENT FETCH section appears in the input. The DOCUMENT FETCH section of the input SHALL carry only per-client state: for each site its documents and their status, the fetch status, where the site sends the code, the note for the current status, and the actions allowed now. The section SHALL NOT repeat the fixed rules, and it SHALL be absent when no site applies to the client.

#### Scenario: Client with a fetch site
- **WHEN** the planner runs for a client who has one site available for fetching
- **THEN** the input's DOCUMENT FETCH section holds that site's block and no explanation of what the fetch actions mean, and the system instructions hold that explanation

#### Scenario: Client with no fetch site
- **WHEN** the planner runs for a client with no site available and no fetch in progress
- **THEN** the input has no DOCUMENT FETCH section, and the system instructions are identical to those of a client who has one

#### Scenario: Fetch behavior is unchanged
- **WHEN** a client with a fetch site agrees to the fetch and is active on WhatsApp
- **THEN** the planner answers with the same fetch action and the same kind of message as before the rules moved
