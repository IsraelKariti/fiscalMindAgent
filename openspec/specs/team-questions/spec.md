# team-questions Specification

## Purpose

How the agent asks the client's team member a question it cannot answer itself, how that person answers inside the app, and how the agent carries the answer back to the client: the question record, the email, the questions tab on the client's page, the sidebar badge and chip, the planner's rules for asking and relaying, and the trace steps.

## Requirements

### Requirement: The planner may ask the team one question
In a planner run the planner SHALL be able to ask the client's team one question, giving the question text and a short reason, before the run's message. The run SHALL still end with its one WhatsApp message to the client, which tells the client that the office is being consulted and will come back to them; that message's send time SHALL be "as soon as possible". The system SHALL refuse an `ask_team` call, answering the call with the reason, when a question for that client is still open, when the run already asked once, when the question is empty, or when the run already scheduled its message or ended on `goal_complete` or `client_declined`; the run goes on after a refusal. A question SHALL be asked only for something the client raised that the agent cannot settle from its instructions and the client's file: the office's practice, an unusual document, a tax or accounting judgement. A clarification question about a checklist item, a question answered in the agent's own knowledge base, and small talk SHALL NOT be sent to the team. An accepted ask SHALL be recorded on the client's trace as an `ask_team` step with the question, the reason, the addressee and the question's id.

#### Scenario: Client asks about the office's practice
- **WHEN** the client writes that his previous capital declaration was prepared by another office and asks whether the office needs it, and the agent's instructions do not settle it
- **THEN** the run asks the team that question with the client's words as the reason, the call's result names the addressee, and the run ends with a short message saying it will check with the office and come back; the trace shows the `ask_team` step before the message step

#### Scenario: Question already open
- **WHEN** a question for the client is still unanswered and the model calls `ask_team` again
- **THEN** the call is refused with a result naming the open question, and the model's message tells the client the office is still checking without asking again

#### Scenario: Ask without a message
- **WHEN** the model calls `ask_team` and then ends the run on `goal_complete`, or calls `ask_team` in the same turn after an accepted `send_whatsapp_text`
- **THEN** the `goal_complete` is refused while a question was just asked (the client must be told), and the late `ask_team` is refused because the run already ended

#### Scenario: Answered in the knowledge base
- **WHEN** the client asks why a bank balance must be as of 31 December
- **THEN** the planner answers from its instructions and asks the team nothing

### Requirement: The question is addressed to the client's team member
A question SHALL be addressed to the client's stored tax advisor when that advisor is matched to the accountant or to a staff entry; when the client has no stored advisor, or the advisor is unmatched, the question SHALL be addressed to the accountant. The record SHALL keep the addressee's name and email address, the time asked, and the question and reason text. The addressee SHALL receive one generic email: it SHALL name the client, say that the agent has a question it cannot answer itself, say that the question and the answer box are in the questions tab of the client's page in the app, say that a reply to the email is not read, and carry a link to the app. The email SHALL NOT carry the question text or the agent's reason. It SHALL be sent from the platform's no-reply address and recorded on the client's trace with the kind `team_question`, the recipient, the subject, the body and the provider id, or a warning step with the error when the send fails. A failed email SHALL NOT fail the planning cycle and SHALL NOT remove the question: the question stays open and answerable in the app.

#### Scenario: Advisor is a staff member
- **WHEN** the client's advisor is matched to a staff entry and the planner asks the team
- **THEN** the question is addressed to that staff member's email and name, and the email goes to that address

#### Scenario: Advisor unmatched
- **WHEN** the client's advisor is stored as "not on the staff list"
- **THEN** the question is addressed to the accountant and the email goes to the accountant's sign-in address

#### Scenario: No advisor
- **WHEN** the client was enrolled from a board without an advisor column
- **THEN** the question is addressed to the accountant

#### Scenario: Email carries no question text
- **WHEN** the planner asks the team "does the office hold the previous declaration?" with the reason "the client asks"
- **THEN** the email names the client in the subject and body, points to the questions tab and the app link, says a reply to the email is not read, and contains neither the question nor the reason

#### Scenario: Email fails
- **WHEN** the mail provider rejects the send
- **THEN** the trace holds a warning step with the error, the question is open in the app, and the client's holding message is still sent

### Requirement: The client's page has a questions tab
The client's page SHALL have a "questions" tab next to the conversation and documents tabs, shown to the accountant, to a staff viewer and to an admin viewing as the accountant, on the standalone app and in the monday custom object. While the client has an open question the tab label SHALL carry a count badge. The tab SHALL list the client's questions newest first; each card SHALL show the question, the reason, the client's quoted message when the question rests on one (with a link that opens that message in the conversation tab), the addressee's name, the time asked, and, once closed, either the answer with the answerer's name and the time, or "answered the client directly" with the closer's name, the time and the note when one was written. An open question SHALL show an answer box with a send control, and a second control "I answered the client myself" that opens an optional note field and a confirm control; a blank answer SHALL NOT be sendable through the first control. When the client has no questions the tab SHALL show a short empty-state line. The questions SHALL NOT appear in the WhatsApp thread and SHALL NOT be sent to the client. The tab SHALL refresh when the client's state changes, like the chat.

#### Scenario: Open question
- **WHEN** a staff viewer opens a client whose agent asked a question an hour ago
- **THEN** the questions tab label shows a badge with 1, and the tab shows one card: the question, the reason, the client's quoted message, the viewer's name as the addressee, the time, and an answer box

#### Scenario: Quoted message link
- **WHEN** the viewer presses the quoted message on the card
- **THEN** the conversation tab opens scrolled to that message

#### Scenario: Answered question
- **WHEN** the accountant opens a client whose question was answered yesterday by a staff member
- **THEN** the tab label carries no badge, and the card shows the question and the answer with the staff member's name and the time, and no answer box

#### Scenario: Question handled on the phone
- **WHEN** the accountant opens a client whose question a staff member closed as "answered the client directly" with the note "told him we have the 2019 declaration"
- **THEN** the card shows the question, "answered the client directly" with the staff member's name and the time, the note, and no controls

#### Scenario: No questions
- **WHEN** the accountant opens the questions tab of a client the agent never asked about
- **THEN** the tab shows the empty-state line and no cards

### Requirement: Closing a question wakes the agent
A question SHALL be closed in one of two ways: by an answer for the agent to relay (the answer text is required), or as "answered the client directly" when the team member already spoke to the client by phone or in person (a note of what was said is optional). Closing SHALL store the way, the text, the closing user and the time. The request SHALL be accepted from the accountant, from a staff viewer of that accountant and from an admin viewing as the accountant; it SHALL be refused with a clear error when the question is already closed, when an answer is blank, or when the question does not belong to the client named in the request. On success the system SHALL record a `team_question.closed` audit step with the acting user as the actor and the question id, the way, the text length and the closer's name in the detail, SHALL publish the client's update so open pages refresh, and SHALL run one planner cycle for the client. When the client is paused the closing SHALL be stored and the cycle SHALL run on the next resume, as any re-plan does for a paused client. A second closing of the same question SHALL be refused; the first stands.

#### Scenario: Staff member answers
- **WHEN** a staff viewer types an answer and sends it
- **THEN** the card shows the answer with the viewer's name, the trace shows a `team_question.closed` step with the viewer as the actor and the way "answered", and a planner cycle starts for the client

#### Scenario: Staff member spoke to the client
- **WHEN** a staff viewer presses "I answered the client myself", writes "told him we have the 2019 declaration" and confirms
- **THEN** the card shows "answered the client directly" with the note and the viewer's name, the trace shows a `team_question.closed` step with the way "handled outside", and a planner cycle starts for the client

#### Scenario: Blank answer
- **WHEN** the answer box is empty and the send control is pressed
- **THEN** nothing is sent and the control stays disabled

#### Scenario: Already closed
- **WHEN** two people close the same question and the second request arrives after the first was stored
- **THEN** the second request is refused with a message saying the question was already closed, and the card shows the first closing

#### Scenario: Paused client
- **WHEN** a staff member answers a question of a paused client
- **THEN** the answer is stored and shown, no message is scheduled, and the next resume plans with the answer

### Requirement: The planner relays the answer and respects an open question
The planner's input SHALL carry a QUESTIONS TO THE TEAM section listing the client's questions, newest first: for each, the question, the reason, the addressee's name, the time asked, and one of: "open"; the answer with the answerer's name and time; or "<name> answered the client directly" with the time and the note when one was written. The name of the section SHALL be `QUESTIONS TO THE TEAM`: it says that the agent asked and the team answers. The agent's instructions and the description of the `ask_team` tool SHALL name the section by this name. The section SHALL be the last of the stable sections of the input, after the website downloads section when one is present. The agent's instructions SHALL say: a typed answer is office knowledge to be relayed to the client in plain, friendly words in the reply (without naming the colleague unless it helps); after a question answered directly, the office's answer is not repeated and the collection simply continues; an open question must not be asked again and the agent must not answer that one topic itself; the agent must not ask the client for a document or a fact that the open question covers; documents, clarifications and reminders about items that do not depend on the open question go on as usual; when everything left depends on the answer, the run ends with `wait` (the `planner-answer-tools` capability, "The agent may end a run waiting") instead of a message, in a run after the one that told the client the office is being consulted; the agent SHALL NOT send, on its own initiative, a message whose only content is that the office is still checking; a client who asks about the open topic again is told the office is still checking; a client whose words show the office already settled the topic (a document for it, "I spoke with the office", "as agreed with Dana") is not told "still checking" and the collection continues. The planner SHALL be run once after a question is closed; after a typed answer the reply of that cycle SHALL relay it. When the 24-hour WhatsApp window is closed at that time, the reply SHALL be an approved template, as any reply outside the window. For an annual report client the reminders are the fixed weekly ones: they go on while anything besides the open question is left, and the agent stops them with `stop_weekly_reminders` when only the open question is left (capability `weekly-reminder`); the agent SHALL call it already in the run that asked the office, when it applies, because no planner run follows the delivered message.

#### Scenario: Answer relayed
- **WHEN** the staff member answered "we have the 2019 declaration on file, the client needs to send nothing" and the planner runs
- **THEN** the reply tells the client the office already holds the earlier declaration and nothing more is needed on that point, and the checklist is left as it was

#### Scenario: Handled on the phone
- **WHEN** the staff member closed the question as "answered the client directly" with the note "told him we have the 2019 declaration" and the planner runs
- **THEN** the reply does not repeat that answer and continues with the next missing document

#### Scenario: Client writes while open
- **WHEN** the client writes "did you find out?" while the question is open
- **THEN** the reply says the office is still checking and the planner does not ask the team again

#### Scenario: Client continues after the call
- **WHEN** the question is still open and the client writes "I spoke with Dana, here is the bank confirmation" with a file
- **THEN** the planner ties the file as usual, does not say the office is still checking, and does not ask the team again

#### Scenario: Other items go on
- **WHEN** a question about one old loan is open and the bank confirmation is still missing
- **THEN** the run ends with a message about the bank confirmation, as it would without the question, and not with `wait`

#### Scenario: Window closed
- **WHEN** the answer arrives two days after the client's last message
- **THEN** the relaying reply is sent as the approved reopen template

#### Scenario: Everything depends on the answer
- **WHEN** the client said the office already holds all his documents, the agent asked the team what arrived and told the client so, the holding message was delivered, and the planner runs again with the question still open
- **THEN** the run ends with `wait`, whose reason says the agent waits for the team's answer, and the client receives nothing until the client writes or the team answers

#### Scenario: No update without news
- **WHEN** a day passed since the holding message, the question is still open, the client wrote nothing and every missing item depends on the answer
- **THEN** the client receives no "still waiting" message and no reopen template

#### Scenario: Covered document is not requested
- **WHEN** the open question asks which of the client's documents the office already received, and the client writes about something else
- **THEN** the reply answers the client and does not ask for any of the documents the question covers

#### Scenario: The team answers during the wait
- **WHEN** the agent's last run ended with `wait` and the staff member types an answer
- **THEN** one planner run starts, its reply relays the answer, and the following runs schedule follow-ups as for any client

#### Scenario: The name and the place of the section
- **WHEN** the planner runs for a client with a website download and one open question
- **THEN** the input holds a section named QUESTIONS TO THE TEAM directly after WEBSITE DOWNLOADS and before the first section that changes on most runs, the section holds the same lines as before this change, and the input holds no section named TEAM QUESTIONS

#### Scenario: The instructions use the new name
- **WHEN** the planner builds a request for either agent type
- **THEN** the instructions and the description of `ask_team` name the section QUESTIONS TO THE TEAM, and the name TEAM QUESTIONS appears nowhere in the request

#### Scenario: Annual report: the last item is asked about
- **WHEN** an annual report client has one item left and the agent asks the office about it
- **THEN** the same run calls `stop_weekly_reminders` and tells the client that the office is being asked, no reminder is scheduled, and no planner runs until the office answers or the client writes

### Requirement: The sidebar shows open questions
In the client list a client with an open question SHALL carry a small question badge on its row, with a hover text saying the agent is waiting for the team's answer. Above the list the sidebar SHALL show a "questions from the agent" toggle whenever at least one client in the loaded list has an open question, whoever the question is addressed to; the toggle SHALL NOT be shown when no client has an open question. The toggle SHALL read "שאלות מהסוכן" next to the question badge and SHALL NOT show a number. Its hover text SHALL say that it keeps only the clients the agent has an open question about. Pressing the toggle SHALL narrow the list to every client that carries the badge and SHALL be pressable again to show every client; a pressed toggle SHALL look pressed. When the tax advisor picker of the `client-search` capability has a choice other than "הכל", the list SHALL show only the picked advisor's clients that have an open question. The search box and the color buttons SHALL apply within the narrowed list. The toggle SHALL sit on one row with the tax advisor picker button, each of the two taking half of the row width; one shown alone SHALL keep its own half. The badge and the toggle SHALL consider open questions of live clients only and SHALL update when the roster refreshes. The behaviour SHALL be the same in the standalone app and in the monday custom object.

#### Scenario: Viewer with two open questions
- **WHEN** a staff viewer who is the addressee of two open questions opens the workspace
- **THEN** the toggle reads "שאלות מהסוכן" with no number, both client rows carry the badge, and pressing the toggle lists those two clients

#### Scenario: Accountant with none addressed to them
- **WHEN** the accountant opens a workspace where the only open question is addressed to a staff member
- **THEN** the client row carries the badge, the toggle is shown, and pressing it lists that client

#### Scenario: Question answered
- **WHEN** the last open question in the loaded list is answered
- **THEN** the badge leaves the row and the toggle disappears on the next roster refresh

#### Scenario: Questions addressed to several people
- **WHEN** four clients have an open question, one addressed to the signed-in person and three to other staff members, the picker's choice is "הכל", and the viewer presses the toggle
- **THEN** the list shows all four clients

#### Scenario: Both toggles pressed
- **WHEN** four clients have an open question, two of them are the signed-in person's own clients, the toggle is pressed and the picker's choice is "אני"
- **THEN** the list shows those two clients

#### Scenario: Toggle pressed with a colleague picked
- **WHEN** four clients have an open question, one of them is advised by "דנה שמש", the toggle is pressed and "דנה שמש" is picked
- **THEN** the list shows that one client

#### Scenario: Both toggles pressed with no common client
- **WHEN** the toggle is pressed and none of the picked advisor's clients has an open question
- **THEN** the list shows the "no client matches" message, the toggle stays shown and pressed, and the picker keeps its choice

#### Scenario: Both toggles shown
- **WHEN** at least one client has an open question and at least one client has a stored tax advisor
- **THEN** the "שאלות מהסוכן" toggle and the tax advisor picker button sit on one row and have the same width

#### Scenario: Pressed again
- **WHEN** the viewer presses the pressed toggle a second time
- **THEN** the toggle no longer looks pressed and the list shows every client the picker's choice allows

### Requirement: Questions of a completed or declined client stay readable
When a client's goal completes or the client declines while a question is open, the question SHALL stay open and closable on the questions tab, SHALL still count for the badge and the chip, and the closing SHALL be stored without scheduling any message to the client.

#### Scenario: Declined with an open question
- **WHEN** the client declines the collection while a question is open and the staff member answers afterwards
- **THEN** the answer is stored and shown, and no message is sent to the client

### Requirement: An unanswered question is reminded to its addressee
While a question is open, the system SHALL send its addressee a reminder email once two business days have passed since the question was asked, and again every two business days since the last reminder, until the question is closed. Fridays, Saturdays, holidays and holiday eves SHALL NOT count as business days, and reminders SHALL be sent only on a business day, at 09:00 in the accountant's timezone. A reminder SHALL NOT be sent when the client is deleted, paused, completed or declined, or when the agent's instance is paused by an admin. The reminder SHALL go to the address the question was sent to, from the platform's no-reply address; it SHALL name the client, say that the agent's question still waits in the questions tab of the client's page, say how long it has waited, say that the agent does not write to the client about it until it is answered, say that a reply to the email is not read, and carry a link to the app. It SHALL NOT carry the question text or the agent's reason. Each reminder SHALL be recorded on the client's trace with the kind `team_question_reminder`, the recipient, the subject, the body and the provider id, or a warning step with the error when the send fails. The same reminder SHALL NOT be sent twice; a failed send SHALL be tried again on the next business morning. Reminders SHALL cover every open question, whether or not the agent's last run ended waiting.

#### Scenario: Two business days pass
- **WHEN** a question was asked on Wednesday 25.11 and is still open on Sunday 29.11 at 09:00
- **THEN** the addressee receives one reminder email that names the client and points to the questions tab, and the trace shows it with the kind `team_question_reminder`

#### Scenario: Still open after the reminder
- **WHEN** a reminder was sent on Sunday and the question is still open on Tuesday at 09:00
- **THEN** a second reminder is sent

#### Scenario: Answered before the reminder
- **WHEN** the question is closed on Thursday
- **THEN** no reminder is sent on Sunday

#### Scenario: Weekend
- **WHEN** a question was asked on Thursday and Saturday 09:00 arrives
- **THEN** no reminder is sent; the first reminder is sent on Monday at 09:00

#### Scenario: Paused client
- **WHEN** a question is open and the client was paused at the end of the collection window
- **THEN** no reminder is sent while the client stays paused

#### Scenario: No question text
- **WHEN** the reminder is sent for the question "does the office hold the previous declaration?"
- **THEN** the email contains neither the question nor the reason
