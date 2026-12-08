# client-answers-tab Specification

## Purpose

The client tab that shows the predefined intake questions of an agent type and the answers the client gave in the chat, so the office reads them in one place instead of searching the conversation.

## Requirements

### Requirement: An annual report client has an answers tab and no questionnaire tab
Every annual report client view SHALL show a client tab labeled "תשובות הלקוח" after the details tab. The accountant, a staff viewer and an admin viewing as the accountant SHALL all see it. An annual report client view SHALL NOT show the admin-only "שאלון" tab. A capital declaration client view SHALL NOT show the answers tab and SHALL keep its questionnaire tab unchanged.

#### Scenario: Accountant opens an annual report client
- **WHEN** the accountant opens an annual report client
- **THEN** the tabs are conversation, dashboard, documents, questions, details and answers

#### Scenario: Admin viewing as
- **WHEN** an admin viewing as the accountant opens the same client
- **THEN** the tabs are the same six, followed by the admin-only cost and cost graph tabs, and no questionnaire tab

#### Scenario: Capital declaration client
- **WHEN** anyone opens a capital declaration client
- **THEN** no answers tab is shown

### Requirement: The tab lists every question with its answer
The answers tab SHALL show one card per predefined question of the client's agent type, in the question list's order: the question text (with the client's tax year filled in) as the card title, and beneath it the stored answer, the client's quoted words and the date the answer was recorded. A question with no stored answer SHALL show "not answered yet" in place of the answer. Answers and quotes SHALL be rendered as plain text; no part of them SHALL be interpreted as markup or a link. A header line SHALL say how many of the questions are answered.

#### Scenario: Partly answered
- **WHEN** a client answered three of seven questions
- **THEN** the tab shows seven cards in order, three with an answer, a quote and a date, four with "not answered yet", and the header says 3 of 7

#### Scenario: Nothing answered
- **WHEN** a client was just enrolled
- **THEN** the tab shows seven cards, all "not answered yet", and the header says 0 of 7

#### Scenario: Answer that looks like markup
- **WHEN** a stored quote contains "<b>כן</b>" or a URL
- **THEN** the card shows the characters literally

### Requirement: The quote opens the message it came from
Each answered card SHALL offer a control that shows the Conversation tab scrolled to the inbound message the quote was found in, highlighted briefly. When that message cannot be found, the card SHALL show no such control.

#### Scenario: Jump to the message
- **WHEN** the viewer uses the control on the employment card
- **THEN** the Conversation tab opens at the client's message that holds the quote

### Requirement: The tab is read-only and stays current
The answers tab SHALL offer no control to edit, delete or add an answer. It SHALL show answers recorded while the client page is open without a manual reload. A soft-deleted client's answers SHALL be readable by an admin viewing as, like the client's other tabs.

#### Scenario: Answer recorded while the page is open
- **WHEN** the tab is open and the agent records a new answer
- **THEN** the card of that question shows the answer without a page reload

#### Scenario: Deleted client
- **WHEN** an admin viewing as opens a soft-deleted annual report client
- **THEN** the answers tab shows the stored answers
