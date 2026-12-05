## ADDED Requirements

### Requirement: The tool definitions are identical in every planner request
The tool definitions of a planner request SHALL be byte-identical in every planner request of one deployed version: the same tools, in the same order, with the same descriptions and the same parameter schemas, whichever client the request is for and whatever that client's state is. Nothing that differs between clients or between calls SHALL add, remove, reorder or reword a tool.

#### Scenario: A website download becomes available
- **WHEN** the planner runs for a client on an Anthropic model, a website download becomes available for that client, and the planner runs again within the cache lifetime
- **THEN** the tool definitions of the two requests are identical, and the second call's recorded cached tokens cover at least the tools and the fixed instructions

#### Scenario: Two clients in different states
- **WHEN** the planner runs for a client with a website download offered and for a client with none
- **THEN** the tool definitions of the two requests are identical

## MODIFIED Requirements

### Requirement: Cache hits on consecutive OpenAI planner calls
When two planner calls run on an OpenAI model within the provider's cache lifetime, the second call's recorded cached tokens SHALL cover the fixed instructions and tool definitions (at least 15,000 tokens with the current prompt), whichever client each call is for and whatever each client's state is.

#### Scenario: Two client messages a minute apart
- **WHEN** a client's message triggers a planner call and a second message a minute later triggers another
- **THEN** the second call's `cached_tokens` is at least the size of the fixed instructions plus tools

#### Scenario: Different clients back to back
- **WHEN** the planner runs for one client and, a minute later, for another client
- **THEN** the second call's `cached_tokens` is at least the size of the fixed instructions plus tools
