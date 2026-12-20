## MODIFIED Requirements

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
