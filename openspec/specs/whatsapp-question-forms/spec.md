# whatsapp-question-forms Specification

## Purpose
The WhatsApp forms with checkboxes that let a client mark several answers and send once: which questions use one, how an admin registers a form for a WhatsApp Business Account, and how the same question is asked where no form is registered.

## Requirements

### Requirement: Three forms serve the questions with several answers
The system SHALL define three forms, each with one screen, one group of checkboxes and one send button: National Insurance payments (used for the client's question and for the spouse's question), tax credits, and grants. The options of a form SHALL be the options of its question, in the same order and with the same texts. The form's definition, in the format Meta accepts, SHALL be produced from the question list, so the two cannot differ.

#### Scenario: One form, two questions
- **WHEN** the National Insurance form is sent for the client and later for the spouse
- **THEN** both messages open the same form, and each reply is stored on its own question

#### Scenario: An option is added to a question
- **WHEN** an option is added to the tax credits question in the code
- **THEN** the produced form definition holds it, and the admin page shows that the registered form is out of date

### Requirement: An admin registers the forms per WhatsApp Business Account
A form exists in Meta under one WhatsApp Business Account. The admin page of the annual report agent SHALL show one card per form with: the form's definition to copy, and for every WhatsApp Business Account in use (the platform's and each accountant's own) the registered form id, or that none is registered. The admin SHALL be able to enter, change and remove an id. An accountant or a staff viewer SHALL NOT see this page. Every change SHALL be written to the audit trail.

#### Scenario: Register a form
- **WHEN** the admin enters a form id for the platform's account on the tax credits card
- **THEN** the next tax credits question of a client under that account is sent as a form

#### Scenario: Not an admin
- **WHEN** an accountant calls the registration endpoint
- **THEN** the request is refused and nothing changes

### Requirement: Without a form the question is sent as a numbered text
When no form is registered for the client's WhatsApp Business Account, when the registered form is out of date, or when WhatsApp refuses the form, the question SHALL be sent as a text with its options numbered and one sentence that says the client may answer with numbers or in words. A reply that holds only option numbers SHALL be stored by code, like a tap. Any other reply SHALL be read by the planner, like every free text. The questionnaire SHALL NOT stop because a form is missing.

#### Scenario: Numbers
- **WHEN** the National Insurance question was sent as a numbered text and the client writes "1, 3"
- **THEN** the first and the third options are stored, the next question is sent, and no AI call is recorded

#### Scenario: Words
- **WHEN** the client writes "מילואים ולידה" to the same message
- **THEN** the two options are stored with the client's words as the quote

#### Scenario: A number that is not an option
- **WHEN** the client writes "9" to a question with five options
- **THEN** nothing is stored by code, and the message goes to the planner as free text

### Requirement: A form reply is read only as an answer to its question
The system SHALL accept from a form reply only option ids that the question defines, and only for a question the client was sent. Anything else in the reply SHALL be ignored and recorded in the log. The stored message SHALL show the chosen options in Hebrew, so the conversation reads as the client meant it.

#### Scenario: Readable reply
- **WHEN** the client marks "מילואים" and "דמי לידה" and sends the form
- **THEN** the conversation shows the client's message "מילואים, דמי לידה"

#### Scenario: Form sent again after the approval
- **WHEN** a client in the document stage opens an old form and sends it, or taps an old button
- **THEN** the message goes to the planner with the topic of its question before the chosen options, so the planner knows what was answered

#### Scenario: Unknown option id
- **WHEN** a reply holds an option id the question does not define
- **THEN** that id is not stored, and when no known id is left the question is asked again
