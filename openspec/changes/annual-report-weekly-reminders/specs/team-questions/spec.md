## MODIFIED Requirements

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
