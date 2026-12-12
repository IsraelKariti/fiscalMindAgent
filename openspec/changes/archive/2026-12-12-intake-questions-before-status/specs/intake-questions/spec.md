## MODIFIED Requirements

### Requirement: The planner sees every question and its state
The planner input of a type with intake questions SHALL hold a section that lists every question in order with its key, its text, the document types it decides and its state: unanswered, or answered with the stored answer. The section SHALL sit among the stable sections of the input, directly after the client identity section and directly before the intake status section, so it stands before the team questions and before the document list.

#### Scenario: Partly answered
- **WHEN** a client answered three of seven questions
- **THEN** the section lists seven questions, three with their stored answers and four marked unanswered

#### Scenario: The questions stand before the status and the document list
- **WHEN** the planner input of an annual report client that has every stable section is built
- **THEN** the stable sections are, in order: CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS

#### Scenario: A type without questions is unchanged
- **WHEN** the planner input of a declaration of capital client is built
- **THEN** the input holds no intake questions section, and its stable sections are in the same order as before this change
