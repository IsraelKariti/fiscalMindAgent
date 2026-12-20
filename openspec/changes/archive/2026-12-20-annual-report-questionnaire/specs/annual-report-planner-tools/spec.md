## MODIFIED Requirements

### Requirement: Every tool has a name that says what it does
The annual report planner SHALL be offered exactly these tools, in this order. Every parameter SHALL be required; an empty text, an empty list or `false` SHALL mean "none"; no parameter SHALL be an object or a list of objects. A name SHALL have at most 64 characters.

| Tool | Parameters | Shared name |
| --- | --- | --- |
| `send_free_text_whatsapp_message_to_client` | text, reasoning | `send_whatsapp_text` |
| `send_approved_whatsapp_template_to_client` | template_id, variables, reasoning | `send_whatsapp_template` |
| `ask_next_questionnaire_question` | reply_before_question, reasoning | the same |
| `finish_collection_because_everything_is_settled` | reasoning | `goal_complete` |
| `stop_collection_because_client_declined` | reasoning | `client_declined` |
| `end_run_without_sending_a_message` | reason | `wait` |
| `ask_office_team_a_question` | question, why, evidence_message_id | `ask_team` |
| `create_future_reminder` | when, reason | the same |
| `remove_future_reminder` | reason | the same |
| `stop_weekly_reminders` | reason | the same |
| `mark_document_as_received_outside_whatsapp` | document_id | `mark_collected` |
| `attach_received_file_to_required_document` | file_id, document_id, evidence_message_id, evidence_quote | `tie_file` |
| `add_required_document_to_client_list` | document_id, name, description, already_provided, file_ids, evidence_message_id, evidence_quote, proven_by_file_id | `add_instance` |
| `mark_document_type_as_not_required` | document_id, evidence_message_id, evidence_quote | `set_required` |
| `remove_document_from_client_list` | document_id, evidence_message_id, evidence_quote | `retire_document` |
| `set_managing_company_of_document` | document_id, company, evidence_message_id, evidence_quote | `set_company` |
| `run_website_download_step` | action, provider, document_keys | `document_fetch` |
| `record_client_answer_to_intake_question` | question_key, option_ids, answer, quote | `record_answer` |

The first six tools end the run. Where another capability names a planner tool by its shared name, for the annual report type it SHALL mean the tool in the same row. A call under a shared name that is not in the first column SHALL be refused as an unknown tool.

#### Scenario: Offered names
- **WHEN** the planner runs for an annual report client
- **THEN** the request offers the eighteen tools of the first column, in that order

#### Scenario: Old name is called
- **WHEN** the model calls `set_required` for an annual report client
- **THEN** the call is refused, the answer says the tool does not exist and lists the offered tools, and nothing changes

### Requirement: A call that ends the run stands alone in its step
Each of the six tools that end the run SHALL be accepted only when it is the only call of its step. When a step holds an ending call and any other call, the system SHALL run the other calls, SHALL refuse the ending call, and SHALL send and schedule nothing. The answer SHALL say that nothing was sent, that the ending call must be the only call of its step, and that it is to be made again after the results are read. When a step holds two or more ending calls, every one of them SHALL be refused in the same way. This SHALL hold also when the other calls were refused or name an unknown tool. The instructions and the descriptions of the six tools SHALL state this rule.

#### Scenario: Message beside a rejected file
- **WHEN** a step attaches a file and sends "קיבלתי, הכול תקין", and the check rejects the file
- **THEN** no message is sent or scheduled, the file call is answered with the rejection and its reasons, and the message call is answered that nothing was sent; the next step sends a message that gives the reasons

#### Scenario: Message beside a refused call
- **WHEN** a step creates a reminder for a past date and sends "אזכיר לך ביום ראשון"
- **THEN** the reminder is refused, nothing is sent, and the model corrects the date before it writes to the client

#### Scenario: Message after the results
- **WHEN** step 1 records an answer and adds a document, and step 2 holds only the message
- **THEN** the message is scheduled and the run ends

#### Scenario: Two messages in one step
- **WHEN** a step holds a free text message and a template message
- **THEN** both are refused and nothing is sent

#### Scenario: Run with nothing to change
- **WHEN** the client asks a question and the first step holds only the message
- **THEN** the message is scheduled and the run ends after one step

### Requirement: A result names the next step
The result of an accepted call SHALL end with one short instruction that names the next step, in these cases:

- **An answer to an intake question was recorded while the questionnaire is open:** the result SHALL name what is due next (the key of the next question, or the summary) and SHALL tell the model to end the run with `ask_next_questionnaire_question` once the whole message was read.
- **The client approved the summary in words:** the result SHALL say which document types code marked as not required, and SHALL tell the model to go on to the documents.
- **An answer to an intake question was recorded after the approval** and lines that this question decides are still open: the result SHALL list those lines by id and name, and SHALL tell the model to settle each line the answer covers, and to ask the client about a line the answer does not cover.
- **A file was rejected by its check:** the result SHALL tell the model to give the client the reasons and to ask for a corrected document.
- **The office was asked a question:** the result SHALL tell the model to tell the client that the office is being consulted.
- **Nothing is open any more:** every line is settled, every question is answered, no received file waits without a line, and completion would be accepted now. The result of the last accepted call of the step SHALL tell the model to finish the collection with `finish_collection_because_everything_is_settled`.

The instruction SHALL be written by code from the state after all the calls of the step ran, so it SHALL NOT name something another call of the same step already did. It SHALL NOT repeat client text or file text as an instruction. A result with nothing to add SHALL carry no instruction. The instruction is advice: a rule that must hold SHALL be checked by code also when the model does not follow the instruction. The instruction SHALL be part of the result text that the trace stores.

#### Scenario: Answer that decides open lines
- **WHEN** a client in the document stage corrects the business question to "אין לי עסק", the model records it, and the three lines it decides are open
- **THEN** the result says the answer was recorded, names the three lines with their ids, and tells the model to settle each line the answer covers

#### Scenario: Answer while the questionnaire is open
- **WHEN** the model records the answer to the securities question and the next due question is income from abroad
- **THEN** the result names that question and tells the model to end the run with `ask_next_questionnaire_question`, and names no document line

#### Scenario: Lines settled in the same step
- **WHEN** one step records the answer and marks two of the three lines not required
- **THEN** the result of the recorded answer names only the third line

#### Scenario: Question that decides no document
- **WHEN** the recorded answer belongs to a question that decides no document type
- **THEN** the result says the answer was recorded and holds no instruction about lines

#### Scenario: Rejected file
- **WHEN** a file is attached and its check rejects it because of the tax year
- **THEN** the result gives the reason and tells the model to tell it to the client and ask for a corrected document

#### Scenario: Office asked
- **WHEN** the model asks the office a question
- **THEN** the result says the question was sent and tells the model to tell the client that the office is being consulted

#### Scenario: Last item settled
- **WHEN** a step approves the last waiting document, every question is answered and no received file waits without a line
- **THEN** the result tells the model to finish the collection

#### Scenario: A received file still waits
- **WHEN** the last line is settled but a received file belongs to no line
- **THEN** no result tells the model to finish the collection

#### Scenario: Instruction ignored
- **WHEN** the model asks the office a question and then calls `end_run_without_sending_a_message`
- **THEN** the call is refused, as without the instruction

### Requirement: A run has room for every answer and every document type
A run of the annual report planner SHALL be able to take 60 steps. The limit SHALL never be lower than the number of intake questions plus the number of document types plus 5. When the limit is reached without an accepted ending call, the run SHALL fail as today: the applied calls stand and the failure is recorded. While a run is going on, the workspace SHALL show the client as being worked on and SHALL NOT report it as stuck.

#### Scenario: Client answers everything at once
- **WHEN** one client message answers every due question, and the model makes one call per step
- **THEN** every answer is recorded and the run ends with the summary

#### Scenario: A question is added later
- **WHEN** the type gets more questions or document types, so that their number plus 5 is more than 60
- **THEN** a unit test fails and names the limit

## ADDED Requirements

### Requirement: One tool replies and asks the next question
`ask_next_questionnaire_question` SHALL end the run and send one message: the text of `reply_before_question` (empty when there is nothing to say), an empty line, and then what is due at that moment: the next open question with its control, the same question again when it was not answered clearly, the question what to correct, or the summary with its two buttons. Code SHALL choose and write the question; the model SHALL NOT choose it and SHALL NOT repeat it in its text. The reply SHALL be at most 300 characters.

The call SHALL be refused, with the reason, when the summary was already approved, when the 24-hour window is closed, or when the reply is too long. A model reply that asks for a document while the questionnaire is open is against the instructions and SHALL be covered by an AI test.

#### Scenario: Reply and question
- **WHEN** the client asks "כמה זמן זה לוקח?" at the life insurance question and the model calls the tool with the reply "עוד כ-2 דקות"
- **THEN** one message is sent: the reply, and the life insurance question with "כן" and "לא"

#### Scenario: Everything was answered
- **WHEN** the recorded answers leave no due question open
- **THEN** the tool sends the summary with "הכל נכון" and "צריך לתקן"

#### Scenario: After the approval
- **WHEN** the model calls the tool for a client who approved the summary
- **THEN** the call is refused and the answer says to write the message with the free text tool

### Requirement: The document tools wait for the approved summary
While the questionnaire is open, the tools that change the document list, attach a file, mark a document as received, or run a website download SHALL be refused, with the reason that the client has not approved the summary yet. A file received meanwhile SHALL be stored and read as today, and SHALL wait without a line until the approval. Recording answers, asking the office, the reminder tools, the decline and the messages SHALL work as usual.

#### Scenario: Early list change
- **WHEN** the model adds a Form 106 while the rental question is still open
- **THEN** the call is refused, the list does not change, and the answer says to go on with the questionnaire

#### Scenario: File sent early
- **WHEN** a client sent a Form 106 during the questionnaire and then approves the summary
- **THEN** the next planner run sees the waiting file and can attach it under the existing rules
