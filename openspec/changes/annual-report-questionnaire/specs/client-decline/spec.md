## MODIFIED Requirements

### Requirement: A decline is recognised from the button or from words
The system SHALL treat an inbound WhatsApp message as a decline when the client tapped the intro template's decline button (the quick-reply payload `decline`, or a message whose whole text equals the text of the decline button of the client's agent type: "העברה ישירות למשרד" for the capital declaration, "אל תכינו לי דוח" for the annual report), without any planner run. When the client instead writes a refusal in their own words, the planner SHALL recognise it and call the terminal tool `client_declined` with a short reasoning and nothing else: no message, no tie, no checklist change, no fetch action. A `client_declined` call SHALL be refused, with the reason as its result, when the same run already tied a file, changed the checklist, asked the team or scheduled a message; any call after an accepted `client_declined` SHALL be refused. A message that merely asks a question, hesitates, or says "not now" SHALL NOT count as a decline.

#### Scenario: Button tap
- **WHEN** the client taps "העברה ישירות למשרד" on the intro message
- **THEN** the decline is handled at once, and no planner call is recorded for that turn

#### Scenario: Annual report button
- **WHEN** an annual report client taps "אל תכינו לי דוח" on the intro message
- **THEN** the decline is handled at once, and no planner call is recorded for that turn

#### Scenario: Typed refusal
- **WHEN** the client writes "לא, אני אעביר את המסמכים ישירות למשרד"
- **THEN** the planner's run is one turn calling `client_declined`, and the same decline handling follows

#### Scenario: Decline after a tie in the same run
- **WHEN** the model ties a file and then calls `client_declined` in the same run
- **THEN** the decline call is refused with a result saying the run already tied a file, and the model ends the run with a message instead

#### Scenario: Hesitation is not a decline
- **WHEN** the client writes "לא עכשיו, תחזור אליי בשבוע הבא"
- **THEN** the planner does not call `client_declined` and schedules the usual later follow-up

### Requirement: The client hears one fixed acknowledgement
On a decline, the system SHALL send the client one fixed Hebrew acknowledgement, immediately. It SHALL say that the assistant understood and will stop sending messages, SHALL name the tax advisor stored on the client as the person who handles the case, SHALL give the advisor's email address, SHALL ask the client to send the documents to that address, and SHALL list every document still missing (the pending and never-resolved items of the client's document list, by their list names), whatever their number. When no document is missing, the list SHALL be left out and the message SHALL only point the client to the advisor. An annual report client who declines while the questionnaire is open SHALL hear instead one fixed message without a document list: thanks, no more messages will be sent, and the office will check the matter; nobody knows yet which documents such a client would need. A client that has no stored advisor (an admin test client, or a client started before advisors were required) SHALL be given the accountant's name and login email instead. The acknowledgement SHALL be sent only while the 24-hour window is open (it always is right after the client's message); when it cannot be sent, the decline SHALL still be handled and the reason recorded in the trace. The acknowledgement SHALL appear in the timeline as a sent message, and the trace SHALL show a `send_decline_ack` step.

#### Scenario: Acknowledgement text
- **WHEN** client "ישראל כהן" declines, the client's stored tax advisor is "דנה לוי" with email dana@office.co.il, and two documents are missing: "דוח שנתי מבנק הפועלים" and "אישור יתרות קופת גמל"
- **THEN** the client receives one message saying the assistant understood and will stop writing, that דנה לוי handles the case, that the documents can be sent to dana@office.co.il, and naming the two missing documents, and the timeline shows it

#### Scenario: Annual report sent by mistake
- **WHEN** an annual report client taps "אל תכינו לי דוח" on the intro
- **THEN** the client receives one message that thanks, says no more messages will be sent and that the office will check, with no document in it, and the accountant receives the decline email

#### Scenario: Long list
- **WHEN** a client with 18 missing documents declines
- **THEN** the message lists all 18 documents

#### Scenario: Nothing missing
- **WHEN** a client whose every document is approved or not required declines
- **THEN** the message names the advisor and the address and has no document list

#### Scenario: Test client without an advisor
- **WHEN** an admin test client, which has no stored advisor, declines
- **THEN** the message names the accountant and gives the accountant's login email as the address

#### Scenario: No sender available
- **WHEN** the client declines while the instance has no WhatsApp sender
- **THEN** no message is sent, the client is still stopped and the accountant still emailed, and the trace step records why the acknowledgement was skipped
