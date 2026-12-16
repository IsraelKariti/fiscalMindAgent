## MODIFIED Requirements

### Requirement: No draft before the verdicts
A reply SHALL be drafted only after every document the planner tied in the same run has a verification outcome. The system SHALL achieve this inside one planner run: a tie is verified when its tool call is executed and the verdict is returned to the model as the call's result, so the model writes the message afterwards with every verdict in view. There SHALL be no separate collecting answer and no decision label; a run that ties files and then schedules its message is the normal case. A message call made in the same turn as a tie SHALL be executed after the tie's verification, and the model SHALL be told in the message call's result that it sent before reading the verdict; the prompt SHALL tell the model to send only after the tie results. For the annual report type such a message call SHALL be refused and nothing SHALL be sent (capability `annual-report-planner-tools`), so no message of this type is ever written before a verdict.

#### Scenario: Client sends a valid document
- **WHEN** a client sends a file, the planner ties it and verification approves it
- **THEN** exactly one draft is stored for the turn, written after the approval, and no earlier draft of the turn exists in the timeline

#### Scenario: Client sends a document that fails verification
- **WHEN** a client sends a file, the planner ties it and verification reopens the document
- **THEN** no message that treats the document as received is drafted, and the single draft of the turn asks for a corrected document with the reason

#### Scenario: Cycle collects nothing
- **WHEN** a planner run ties no file
- **THEN** its message is stored and scheduled as before, with no extra cycle

#### Scenario: Model collects and writes a message in one answer
- **WHEN** the model's single turn for a capital declaration client carries `tie_file(F, D)` and `send_whatsapp_text(...)` together
- **THEN** the tie is executed and verified first, the message is scheduled as written, the run ends, and the send call's result and step say the message was written before the verdict was known

#### Scenario: Model gives no message and collects nothing
- **WHEN** the model's turn is text only and the run has no ending yet
- **THEN** the system sends one corrective turn and the model's next turn schedules the message; a second text-only turn fails the run

#### Scenario: Annual report file and message in one step
- **WHEN** the model's turn for an annual report client attaches a file and sends a message
- **THEN** the file is checked, no message is drafted, and the model writes its message in a later turn with the verdict in view
