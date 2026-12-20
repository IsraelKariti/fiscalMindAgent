## MODIFIED Requirements

### Requirement: Each question carries the fitting answer control
A question with up to three answers SHALL be sent with one button per answer. A question with one answer out of four SHALL be sent as a list. A question that allows several answers SHALL be sent as a WhatsApp form with checkboxes (capability `whatsapp-question-forms`). A question that asks the client to write SHALL be sent as plain text. The conversation timeline SHALL show, under the question, the answers the client was offered.

A message whose whole text is longer than WhatsApp allows with a control (1,024 characters) SHALL be sent as a plain text with the offered answers numbered under it, and the client SHALL be able to answer with the number or with the text of an answer. This holds for the summary too. The reply the agent writes before the summary SHALL be short enough for the whole text to fit a plain WhatsApp message (1,600 characters).

#### Scenario: Yes or no
- **WHEN** the securities question is sent
- **THEN** it has two buttons, "כן" and "לא"

#### Scenario: Several answers
- **WHEN** the National Insurance question is sent and the form is registered
- **THEN** the message has one button that opens a form, where the client can mark both "מילואים" and "דמי לידה" and send once

#### Scenario: The office reads the conversation
- **WHEN** the accountant opens the conversation
- **THEN** the securities question shows the two offered answers, and the client's tap shows as the message "לא"

#### Scenario: A summary that fits
- **WHEN** a married client answered "כן" to every question with one option each, and the summary has 801 characters
- **THEN** the summary is sent with the two buttons "הכל נכון" and "צריך לתקן"

#### Scenario: A summary too long for buttons
- **WHEN** a married client marked every option of every question, and the summary has more than 1,024 characters
- **THEN** the summary is sent as a plain text that ends with "1. הכל נכון" and "2. צריך לתקן" and a line that says the client may answer with the number or in words

#### Scenario: The client answers a numbered summary
- **WHEN** the summary was sent as a numbered text and the client writes "1"
- **THEN** the summary is approved exactly as after a tap on "הכל נכון", and no AI call is recorded

### Requirement: Free text is always a valid answer
The client SHALL be able to answer any question in their own words, whatever control it was sent with. A message that is not a tap SHALL go to the planner, after the same safety screening as every client message. The planner SHALL record every answer the text holds, for the question asked last and for any other due question, by the question's own options, with an exact quote of the client's words. An answer that fits no option SHALL be recorded only where the question allows free text. Code SHALL then send the next open question with its control.

When the text does not answer clearly, the planner SHALL record nothing for that question, and the same question SHALL be sent again with its control and one short sentence that says what was not clear. The planner SHALL NOT guess.

#### Scenario: Several marks in words
- **WHEN** the tax credits question was asked and the client writes "סיימתי תואר ואני משלם מזונות"
- **THEN** the stored answer holds the options "סיום תואר" and "משלם/ת מזונות" with the client's words, and the next question is sent

#### Scenario: Several questions in one message
- **WHEN** the family status question was asked and the client writes "נשוי, שנינו שכירים, ואין לנו שום עסק"
- **THEN** five answers are stored (family status, the client's work, the spouse's work, the client's business, the spouse's business) and the next question is the question about the client's pension

#### Scenario: Work and pension in one message
- **WHEN** the work question was asked and a single client writes "אני שכיר באינטל, ואני גם מקבל פנסיה ממבטחים"
- **THEN** two answers are stored, "כן" for the work question and "כן" for the pension question, each with its own quote, and the next question is the business question

#### Scenario: Unclear answer
- **WHEN** the securities question was asked and the client writes "אולי, צריך לבדוק"
- **THEN** no answer is stored, and the client receives one short sentence and the same question with "כן" and "לא"

#### Scenario: Numbers written in words
- **WHEN** the client is asked how many apartments were rented and writes "חמש"
- **THEN** the stored option is "4 ומעלה", with the client's word as the quote
