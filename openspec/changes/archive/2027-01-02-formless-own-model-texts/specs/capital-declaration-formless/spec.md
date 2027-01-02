## MODIFIED Requirements

### Requirement: The type shares the capital declaration's documents, tools and checks
The type SHALL use the capital declaration's document catalog, its fifteen planner tools under the same names, in the same order and with the same parameters, the same way of judging the calls of one step, the same limit of 12 model steps per run, the same file reading (splitting, classification, extraction, per-type checks, the 31.12 valuation date rule), the same company clarification, the same facts a client may state in the chat (a property's cost, a vehicle's details), the same questions to the office team and the same website downloads. The description of a tool SHALL be the capital declaration's description, read from one place, except a description that names a questionnaire: for such a tool the type SHALL have its own description, which differs from the capital declaration's only where the questionnaire is named. Every code check of a planner answer that applies to the capital declaration type SHALL apply to this type, and no check of the questionnaire mapping stage SHALL be listed for it. A download site that keeps only capital declaration files SHALL keep only those files for a client of this type too. The type SHALL NOT change one character of the capital declaration planner's system instructions or tool list.

#### Scenario: The same tool list
- **WHEN** a planner request of the type is built
- **THEN** it offers the same fifteen tools, with the same names, order and parameters, as a capital declaration request, and every description that names no questionnaire is the same text

#### Scenario: The vehicle tool has its own description
- **WHEN** the description of the vehicle tool of the type is read
- **THEN** it says that the car's name in the item name is not a quote, holds no mention of a questionnaire, and is the capital declaration's description in every other word

#### Scenario: A shared description changes once
- **WHEN** the description of a tool that names no questionnaire is changed for the capital declaration
- **THEN** the type offers the tool with the new description

#### Scenario: An own description that falls behind
- **WHEN** the capital declaration's description of the vehicle tool is changed and the type's own description is not
- **THEN** a test fails and names the tool

#### Scenario: A file of the wrong date
- **WHEN** a client of the type sends a bank confirmation dated 30.06 for a declaration as of 31.12.2025
- **THEN** the file is rejected by the same check and with the same reason as for a capital declaration client

#### Scenario: The capital declaration is untouched
- **WHEN** the tests that pin the capital declaration's system instructions and tool list run after the change
- **THEN** they pass with their stored files unchanged

### Requirement: The type has its own instructions, and they never speak of a form
The planner of the type SHALL run on its own system instructions template. The template SHALL hold one section on how the agent runs the interview (the rules of "The agent finds out in the conversation which documents the client needs" and "After each answer the agent chooses between the next question and a document request"). No section of the template SHALL say that the client filled a questionnaire, that a line was decided from one, or that answers of one are shown in the input. A section whose text does not differ from the capital declaration's SHALL be the same text for both types, read from one place, so a change of it reaches both. A block of the system instructions that every agent type shares and that names a questionnaire SHALL have an own text for the type, which differs from the shared text only where the questionnaire is named. The planner's input for a client of the type SHALL NOT hold a submitted questionnaire section, and the instructions SHALL NOT name one.

#### Scenario: No word of a questionnaire
- **WHEN** the system instructions of the type are built for any declaration year
- **THEN** no block of them (the template, the scheduling rules, the input-safety rule, the calendar) holds a mention of a questionnaire

#### Scenario: The input-safety rule of the type
- **WHEN** the input-safety rule of the type is read
- **THEN** its list of the kinds of client content holds the messages, file names, file contents, labels, sheet rows and documents, and no questionnaire answers

#### Scenario: A shared section changes once
- **WHEN** the text of a section that both types share is changed
- **THEN** the system instructions of both types carry the new text

#### Scenario: No questionnaire in the input
- **WHEN** a planner request is built for a client of the type
- **THEN** the input opens with the document type requirements section, not with a submitted questionnaire

## ADDED Requirements

### Requirement: No text the model of the type receives names a questionnaire
Every text that a model receives in a call made for a client of the type SHALL hold no mention of a questionnaire or of form answers: the system instructions, the tool names, descriptions and parameter descriptions, the texts the code writes into the planner input, the instructions of the security screen, of the file stages and of the message judge, and the text a code check returns to the planner when it refuses a call. Where such a text is shared with another agent type and names a questionnaire, the type SHALL receive its own text, and the other agent types SHALL receive the text they received before. Words the client or the office wrote (a message, a file, a board cell) are not texts of the platform and are not covered.

#### Scenario: The marital status names its real source
- **WHEN** the planner input is built for a client of the type whose CRM card says married
- **THEN** the CLIENT IDENTITY block reads that the client is married (CRM card)

#### Scenario: A spouse of a test client
- **WHEN** an admin creates a test client of the type with a spouse name
- **THEN** the spouse is stored with the CRM card as the source of the name, and the CLIENT IDENTITY block reads "name from CRM card"

#### Scenario: The security screen of a message
- **WHEN** a message of a client of the type is sent to the text security screen
- **THEN** the instructions of the screen say that the text is a chat message an outside user typed, and do not name form answers

#### Scenario: The other agent types are untouched
- **WHEN** the same texts are built for a client of the capital declaration type or of the annual report type
- **THEN** each is, character for character, the text that type received before the change

#### Scenario: A new text that names a questionnaire
- **WHEN** a text that reaches the model of the type gains the word "שאלון", "questionnaire" or "תשובות טופס"
- **THEN** a test fails and names the text

#### Scenario: A refusal that speaks of a questionnaire cannot reach the type
- **WHEN** the planner of the type calls a tool that changes the document list
- **THEN** the call is not refused for a missing questionnaire
