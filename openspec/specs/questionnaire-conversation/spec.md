# questionnaire-conversation Specification

## Purpose
How the annual report agent runs the office's fixed questionnaire on WhatsApp before it collects documents: one question per message with buttons, a list or a form, answers by tap or in free text, follow-up questions, corrections, the summary the client approves, and the passage to the documents.

## Requirements

### Requirement: Code asks the questions, one per message
While an annual report client's questionnaire is open, code SHALL send the questions of the capability `intake-questions` in their order and in their fixed wording, with the client's tax year filled in. One message SHALL hold one question. The next question SHALL be the first one that is due and has no stored answer. A question that is not due (a spouse question for a client who is not married, a follow-up question whose main question was not answered "yes") SHALL NOT be asked. A question that already has an answer SHALL NOT be asked again, unless the client's reply to it was not clear.

The questionnaire SHALL be open from the client's enrollment until the client approves the summary.

#### Scenario: The first question
- **WHEN** the client taps "בוא נתחיל" on the intro
- **THEN** the client receives the family status question with its list, and no planner call is recorded

#### Scenario: Client who is not married
- **WHEN** the client chooses "רווק/ה"
- **THEN** no spouse question is ever sent, and the questions about the household do not mention a spouse

#### Scenario: Follow-up questions
- **WHEN** the client answers "כן" to the rental income question
- **THEN** the next two questions are the number of rented apartments and whether the client lives in rent, and after them the securities question

#### Scenario: No follow-up after "no"
- **WHEN** the client answers "לא" to the rental income question
- **THEN** the next question is the securities question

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

### Requirement: A tap is recorded by code and the next question leaves at once
When the client taps a button, chooses a list row or sends a form, code SHALL store the answer of the question the control belongs to, and SHALL send the next message of the questionnaire at once, on any day and at any hour, without an AI call. A typed message whose whole text equals one of the offered answers of the question asked last SHALL count as a tap. A message with a file SHALL never count as a tap.

A tap on the control of an earlier question SHALL replace the answer of that question, and code SHALL then send the message that is due now. The same tap delivered twice SHALL change nothing and send nothing. When a free-text message of the client still waits for the planner, a tap SHALL store its answer and SHALL send nothing: the planner's run sends the next question.

A form that marks "none of these" together with another option SHALL store no answer, and code SHALL ask the same question again with one sentence that says so.

#### Scenario: Tap on "no"
- **WHEN** the client taps "לא" on the life insurance question
- **THEN** the answer is stored, the rental income question is sent within seconds, and no AI call is recorded

#### Scenario: Typed answer
- **WHEN** the client writes "כן" instead of tapping
- **THEN** it is stored exactly as a tap, and no AI call is recorded

#### Scenario: Client changes an earlier tap
- **WHEN** the client, now at the foreign income question, taps "כן" on the older rental income question
- **THEN** the rental answer becomes "כן", and the next message asks how many apartments were rented

#### Scenario: Conflicting marks
- **WHEN** the client marks "מילואים" and "לא קיבלתי" in the form
- **THEN** nothing is stored and the question is asked again with a sentence that explains the conflict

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

### Requirement: A question in the middle is answered and the questionnaire goes on
When the client asks something instead of answering, the planner SHALL answer shortly, and the same message SHALL end with the open question and its control. A question about documents SHALL be answered by saying that the list of documents comes after the questions. A professional tax question SHALL go to the office under the existing rules of `team-questions`, and the questionnaire SHALL go on meanwhile. The agent SHALL NOT ask for a document while the questionnaire is open.

#### Scenario: Client asks about documents
- **WHEN** the client writes "איזה מסמכים אתם צריכים?" at the securities question
- **THEN** one message says the document list comes after the questions and asks the securities question with its buttons

#### Scenario: Client sends a file early
- **WHEN** the client sends a Form 106 at the third question
- **THEN** the file is stored and read as today, the message says it was received and will be handled after the questions, and the third question is asked

#### Scenario: Password or identity card
- **WHEN** the client writes a password or sends a photo of an identity card
- **THEN** the reply asks not to send such things, does not repeat the password, and goes on to the open question

### Requirement: The client can stop and continue later
Answers SHALL be kept when the client stops. A client who taps "אחר כך" on the intro, or writes that the time is not good, SHALL receive one short confirmation with no question, and the reminder rules of `weekly-reminder` SHALL apply. When the client writes again, the questionnaire SHALL go on from the first open question.

#### Scenario: Later
- **WHEN** the client taps "אחר כך"
- **THEN** the client receives one short sentence, no planner call is recorded, and the weekly reminder is scheduled for a week later

#### Scenario: Back after ten days
- **WHEN** a client who answered six questions ten days ago replies "היי, אפשר להמשיך" to the weekly reminder
- **THEN** the next message is the seventh question, and the six answers are unchanged

### Requirement: The client approves a summary
When every due question has an answer, code SHALL send a summary: the family status and every question answered "yes", and nothing about questions answered "no". A question with offered answers SHALL be shown by its chosen options only: text that was added to such an answer (an employer, a fund, an amount) SHALL NOT appear in the summary. A question with no offered answers SHALL be shown by its text, under the topic of the question that opened it, and a long text SHALL be shortened in the summary. Leaving a text out of the summary, or shortening it, SHALL NOT change the stored answer, which keeps the whole text. The summary SHALL have two buttons, "הכל נכון" and "צריך לתקן".

After "צריך לתקן" code SHALL ask "מה לתקן?" and the client SHALL answer in free text. After a correction code SHALL send the questions that became due, if any, and then a new summary. A correction written directly in reply to the summary SHALL work the same way. An approval in words ("הכל טוב") SHALL count as "הכל נכון".

#### Scenario: Short summary
- **WHEN** a married client answered "yes" only to the client's work and to securities
- **THEN** the summary names the family status, the work and the securities, and no other topic

#### Scenario: Added detail stays out of the summary
- **WHEN** the client answered the work question with "כן, אני שכיר באינטל ובטבע" and the stored answer holds "כן" with the added text "אינטל, טבע"
- **THEN** the summary line of the work topic says "כן" and names no employer, and the stored answer still holds "אינטל, טבע"

#### Scenario: Several chosen options with an added detail
- **WHEN** the client chose the donations and the finished degree in the tax credits question, and the stored answer holds an added text about them
- **THEN** the summary line of the tax credits names the two chosen credits and nothing more

#### Scenario: A free-text answer is shown
- **WHEN** the client answered "כן" to other income and then wrote "זכיתי בפיס"
- **THEN** the summary shows "זכיתי בפיס" under the other income topic

#### Scenario: Correction that opens a question
- **WHEN** the client replies to the summary with "טעיתי, כן השכרנו דירה אחת"
- **THEN** the rental answer and the number of apartments are stored, the question whether the client lives in rent is asked, and a new summary follows

#### Scenario: Correction to family status
- **WHEN** the client corrects "נשוי/אה" to "גרוש/ה"
- **THEN** the spouse questions and their answers no longer appear in the new summary

### Requirement: The approval opens the document stage
When the client approves the summary, the system SHALL store the time of the approval, SHALL send one fixed thank-you message, and SHALL then let the planner go on with the documents in the same chat. The message SHALL say that the answers were received, SHALL give the name and the email of the client's tax advisor, and SHALL give the advisor's WhatsApp number when monday holds one. A missing detail SHALL be left out. The approval SHALL happen once: a later correction changes the stored answer and the document list, and does not open the questionnaire again.

#### Scenario: Approved
- **WHEN** the client taps "הכל נכון"
- **THEN** the thank-you message is sent with the advisor's details, and a few seconds later the agent asks about the first documents the answers call for

#### Scenario: Advisor without a phone in monday
- **WHEN** the advisor's monday user has no phone number
- **THEN** the thank-you message gives the name and the email only

#### Scenario: Correction after the approval
- **WHEN** a client in the document stage writes "שכחתי, תרמתי השנה לעמותה"
- **THEN** the tax credits answer holds the donations, a donation receipt is added to the document list, and no summary is sent

### Requirement: Every questionnaire step is visible in the trace
Each question sent by code, each answer code stored, the summary and the approval SHALL appear in the conversation trace as steps with the question and the answer. A question that could not be sent SHALL show the client in the failed state with the existing retry, and the retry SHALL send the message that is due.

#### Scenario: Admin reads the trace
- **WHEN** the client taps "לא" on the securities question
- **THEN** the trace shows one step with the stored answer and one step with the next question sent

#### Scenario: Send failed
- **WHEN** WhatsApp refuses the next question
- **THEN** the stored answer stays, the client shows the failed state, and the retry sends the same question
