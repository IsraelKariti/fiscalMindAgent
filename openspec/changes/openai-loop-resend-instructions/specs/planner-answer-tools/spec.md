## ADDED Requirements

### Requirement: Every turn of the tool loop gives the model the system instructions
On every model provider, every request of a planner run SHALL give the model the system instructions of that run: the first turn, every turn that answers tool results, and the turn that answers the corrective note. The instructions of a later turn SHALL be the same text as the instructions of the first turn of the run, character for character.

On OpenAI, where a later turn continues the previous response, the request of the later turn SHALL itself carry the system instructions, because the provider does not keep them from one response to the next. The later turn SHALL still continue the previous response and SHALL still send only the new results (or the corrective note) as its input.

The copy of each turn's request that the call record stores SHALL show the system instructions of that turn.

A stage that sends no system instructions SHALL send none on a later turn either.

#### Scenario: Second turn on OpenAI
- **WHEN** the planner runs on an OpenAI model and the model's first turn is one tool call
- **THEN** the second request names the previous response, carries the result of the call as its input, and carries the same system instructions as the first request

#### Scenario: Corrective turn on OpenAI
- **WHEN** an OpenAI model answers a turn with text only and the system sends the corrective note
- **THEN** the request that carries the note also carries the same system instructions as the first request

#### Scenario: The provider counts the instructions on the second turn
- **WHEN** a planner run on an OpenAI model takes two turns
- **THEN** the input token count the provider reports for the second turn is not smaller than the count it reports for the first turn

#### Scenario: Stored copy of a later turn
- **WHEN** an admin opens the sent request of the second turn of an OpenAI planner call
- **THEN** it shows the system instructions, the same text as in the sent request of the first turn

#### Scenario: Anthropic and Gemini
- **WHEN** the planner runs on an Anthropic or a Gemini model and takes two turns
- **THEN** the second request carries the system instructions, the input of the first turn, the model's first answer and the results, as before this change

#### Scenario: Stage without system instructions
- **WHEN** a tool-loop request with no system instructions reaches a later turn on an OpenAI model
- **THEN** the later request carries no instructions field
