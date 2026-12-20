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
The answers tab SHALL show one card per due question of the client's agent type, in the question list's order: the question as the client was asked it (with the tax year filled in) as the card title, and beneath it the chosen options, the free text when there is one, the client's own words when the answer was read from free text, how the answer was given (a tap, or read from the client's text) and the date. A follow-up question SHALL stand under its main question. A question that is not due SHALL NOT be shown. A due question with no stored answer SHALL show "not answered yet". A stored answer to a question that is no longer in the list SHALL NOT be shown. Answers and quotes SHALL be rendered as plain text; no part of them SHALL be interpreted as markup or a link. A header line SHALL say how many of the due questions are answered, and the state of the questionnaire: not started, in progress, waiting for the client's approval, or approved with the date.

#### Scenario: Partly answered
- **WHEN** a single client answered three questions with no follow-up
- **THEN** the tab shows fourteen cards in order, three with an answer and a date, eleven with "not answered yet", and the header says 3 of 14 and "in progress"

#### Scenario: Nothing answered
- **WHEN** a client was just enrolled
- **THEN** the tab shows the questions that are always due, all "not answered yet", and the header says "not started"

#### Scenario: Work and pension are two cards
- **WHEN** a single client tapped "כן" on the work question and "לא" on the pension question
- **THEN** the tab shows one card for the work question with "כן" and one card for the pension question with "לא"

#### Scenario: Old answer to the combined question
- **WHEN** a client has a stored answer to the combined work-or-pension question from before the split
- **THEN** the tab shows no card for it, and the cards of the work question and of the pension question say "not answered yet"

#### Scenario: Answer by tap
- **WHEN** the client tapped "לא" on the securities question
- **THEN** the card shows "לא", the date and that it was a tap, and no quote

#### Scenario: Answer from free text
- **WHEN** the client wrote "סיימתי תואר ואני משלם מזונות"
- **THEN** the tax credits card shows "סיום תואר" and "משלם/ת מזונות", the client's words as a quote, and that the answer was read from the client's text

#### Scenario: Approved
- **WHEN** the client approved the summary on 2027-01-12
- **THEN** the header shows that the client approved the answers on that date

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

### Requirement: The tab offers the questionnaire as a PDF
The header of the answers tab SHALL show a button "הורדת PDF" once at least one question is answered. Using it SHALL download the questionnaire PDF of this client (capability `questionnaire-pdf`) and SHALL leave the tab as it was. The accountant, a staff viewer and an admin viewing as the accountant SHALL all have it. While no question is answered the button SHALL NOT be shown.

#### Scenario: Download
- **WHEN** the accountant clicks "הורדת PDF" in the tab of a client who approved the answers
- **THEN** the browser saves one PDF file and the tab stays open

#### Scenario: Nothing answered yet
- **WHEN** the client has not answered any question
- **THEN** the tab shows no download button

#### Scenario: Staff viewer
- **WHEN** a staff viewer opens the tab of a client with answers
- **THEN** the button is shown and works
