# conversation-step-blocks Specification

## Purpose
How the admin trace of a client's conversation groups the rows that are not about a file: the rows of one client message go into one block under that message, the rows of one planner run go into one block, and the adapter steps of an LLM call are held under the row of that call. A row joins a block only by an id it recorded; nothing is guessed from the time of a row.

## Requirements

### Requirement: A trace row belongs to at most one client message
A trace row of the conversation timeline SHALL belong to a client message when the row recorded that message:
- an LLM call row belongs to the message the call recorded that it screened;
- a code step row belongs to the message that is its recorded target.

A row SHALL belong to a message only when that message is a message the client sent and the timeline knows it. A step whose recorded target is a message the agent sent SHALL belong to no message. A message bubble and a discarded draft SHALL belong to no message. The timeline SHALL never guess the message of a row from its time or from the rows around it.

#### Scenario: Screen rows of a message
- **WHEN** a client message was screened, and the `injection_detection_regex` step, the `Injection Detection` call and the `validate_injection_scan` step all recorded that message
- **THEN** the three rows belong to that message

#### Scenario: Withheld message
- **WHEN** the screen of a message found an injection and an `injection.cycle_suppressed` step has that message as its target
- **THEN** that step belongs to the message

#### Scenario: Lost file of a message
- **WHEN** a `file.ingest_failed` step has the client message as its target
- **THEN** that step belongs to the message

#### Scenario: Old screen call
- **WHEN** an `Injection Detection` call of a message was recorded before the call recorded its message
- **THEN** the call belongs to no message, and the `injection_detection_regex` and `validate_injection_scan` steps of the same message still belong to it

#### Scenario: Step about a sent message
- **WHEN** an `email.client_sent` step has a message the agent sent as its target
- **THEN** the step belongs to no message

### Requirement: A trace row belongs to at most one planner run
A trace row SHALL belong to a planner run when the row recorded that run:
- an LLM call row belongs to the run the call recorded;
- a code step row belongs to the run the step recorded;
- a discarded draft row belongs to the run that wrote the draft.

A row that recorded no run SHALL belong to no run. A message bubble SHALL belong to no run. The timeline SHALL never guess the run of a row from its time or from the rows around it.

#### Scenario: Rows of one run
- **WHEN** one planner run recorded a `Planner` call, two `validate_message` steps, a `mark_collected` step, a `document.collected` step, a `send_whatsapp_text` step and a `conclude` step
- **THEN** all seven rows belong to that run

#### Scenario: Discarded draft
- **WHEN** a run wrote a draft and a later run threw it away
- **THEN** the discarded draft row belongs to the run that wrote it

#### Scenario: Old run
- **WHEN** a `validate_message` step and a `conclude` step were recorded before steps recorded their run, and the `Planner` call of the same run recorded it
- **THEN** the call belongs to the run and the two steps belong to no run

#### Scenario: Row outside every run
- **WHEN** a `wa.text_sent` step is recorded when the scheduled message is sent, after the run ended
- **THEN** the step belongs to no run

### Requirement: An adapter step belongs where its call belongs
An adapter step (`translate_request`, `restore_answer`, `fallback_model`, `api_key_switch`) that recorded its LLM call, and whose call the timeline knows, SHALL belong to the same file, message or run as that call, whether or not the row of the call is shown. An adapter step that recorded no call, or a call the timeline does not know, SHALL be placed by what the step itself recorded, like any other code step.

#### Scenario: Adapter steps of a message screen
- **WHEN** the `Injection Detection` call of a message has a `translate_request` step and a `restore_answer` step that recorded the call
- **THEN** both steps belong to that message

#### Scenario: Adapter step of a planner call
- **WHEN** the `Planner` call of a run has a `translate_request` step that recorded the call
- **THEN** the step belongs to that run

#### Scenario: Old adapter step
- **WHEN** a `translate_request` step was recorded before adapter steps recorded their call, and it has no target
- **THEN** it belongs to no file, no message and no run

### Requirement: A row is shown in one block only
When a row could sit in more than one block, the timeline SHALL choose one, in this order:
1. a tool-call step (a step named after a planner tool) that recorded a planner run sits in the block of that run;
2. else, a row that belongs to a received file sits in the block of that file (capability `conversation-file-blocks`);
3. else, a row that belongs to a client message sits in the block of that message;
4. else, a row that belongs to a planner run sits in the block of that run;
5. else, the row stays in the main list.

No row SHALL be shown twice.

#### Scenario: Tie during a run
- **WHEN** a run ties "harel.pdf" to a list item, and during the tie the file's content is read and checked
- **THEN** the `tie_file` step sits in the run's block, and the `File Content Extraction` call and the `verify_extraction` step sit in the block of "harel.pdf"

#### Scenario: Row with no link
- **WHEN** an `admin.review_message_approved` step recorded no file, no client message and no run
- **THEN** it shows in the main list, at its time

### Requirement: The rows of a message are shown in the message's block
While the grouped toggle (capability `conversation-file-blocks`) is on, the timeline SHALL show every trace row that sits in a message's block inside that block, and SHALL NOT show that row in the main list. A message block is one bordered card, visually separate from the rows around it and different in colour from a file block and from a run block.

The block SHALL sit directly under the bubble of its message, after the bubble's attachment chips and before any other row. When the bubble of the message is not in the list, the block SHALL sit at the place of its earliest shown row. Inside the block the rows SHALL be in time order, by the same ordering rule as the main list, and each row SHALL look and behave exactly as it does in the main list.

A block SHALL hold only the rows the trace toggles show. A message whose rows are all hidden by the toggles, or that has no row, SHALL have no block. Message bubbles, their attachment chips, the message count and the "copy conversation" text SHALL NOT change.

#### Scenario: Two messages sent one after the other
- **WHEN** a client sends two text messages within a few seconds, the screen rows of the two messages are recorded mixed in time, and the admin has the LLM calls, code steps and grouped toggles on
- **THEN** the timeline shows the first bubble, directly under it one block with the `injection_detection_regex` row, the `Injection Detection` call and the `validate_injection_scan` row of the first message, then the second bubble, and directly under it one block with the three rows of the second message

#### Scenario: Message with a file and no text
- **WHEN** a client sends a file with no text, so no screen of a text ran
- **THEN** the message has no message block, and the file's rows are in the file's block

#### Scenario: Only code steps shown
- **WHEN** the code steps toggle is on and the LLM calls toggle is off
- **THEN** the block of a message holds its step rows and no call row

### Requirement: The rows of a planner run are shown in the run's block
While the grouped toggle is on, the timeline SHALL show every trace row that sits in a run's block inside that block, and SHALL NOT show that row in the main list. A run block is one bordered card, visually separate from the rows around it and different in colour from a file block and from a message block.

The block SHALL sit in the main list at the place of the earliest row shown in it. Inside the block the rows SHALL be in time order, by the same ordering rule as the main list, and each row SHALL look and behave exactly as it does in the main list. A discarded draft of the run SHALL show inside the block as it shows in the main list today.

A block SHALL hold only the rows the trace toggles show. A run whose rows are all hidden by the toggles SHALL have no block.

#### Scenario: One run
- **WHEN** a run recorded a `Planner` call, a `validate_message` step, a `mark_collected` step, a `document.collected` step, a second `validate_message` step, a `send_whatsapp_text` step and a `conclude` step, and the admin has the LLM calls, code steps and grouped toggles on
- **THEN** the timeline shows one run block that holds these seven rows in time order, and none of them shows outside the block

#### Scenario: Two runs close in time
- **WHEN** a second run starts a few seconds after the first run ended
- **THEN** the timeline shows two run blocks, each with the rows of its own run only

#### Scenario: Run with a discarded draft
- **WHEN** a run wrote a draft that a later run threw away, and the LLM calls toggle is on
- **THEN** the discarded draft shows as a grey bubble inside the block of the run that wrote it

#### Scenario: The sent message stays outside
- **WHEN** a run scheduled a message and the message was sent
- **THEN** the bubble of the sent message shows in the main list, outside the run block

### Requirement: A run block names its turns
When the rows shown in a run block recorded more than one turn number, the block SHALL show a small line that names the turn ("תור 1", "תור 2") before the first shown row of each turn. A row that recorded no turn number SHALL keep its place in time order and SHALL get no line of its own. A block whose rows recorded one turn number, or none, SHALL show no turn line.

#### Scenario: Two turns
- **WHEN** a run block holds a `validate_message` step and a `mark_collected` step of turn 1, and a `validate_message` step and a `send_whatsapp_text` step of turn 2
- **THEN** the block shows the line "תור 1" before the first `validate_message` row and the line "תור 2" before the second one

#### Scenario: One turn
- **WHEN** every row of a run block that recorded a turn recorded turn 1
- **THEN** the block shows no turn line

### Requirement: The adapter steps of a call are held under the call's row
While the grouped toggle is on and the row of an LLM call is shown, the adapter steps that recorded that call SHALL NOT be rows of the list or of a block. The row of the call SHALL show, beside the call's chip, a small control with the number of its adapter steps. A click on the control SHALL show the adapter steps directly under the call's row, in time order, each as the usual step row that opens the usual step modal; a second click SHALL hide them. The adapter steps SHALL be hidden when the conversation is opened. Using the control SHALL NOT open the call's modal. The control SHALL be operable with the keyboard and SHALL tell assistive technology whether the steps are shown.

The control SHALL show a warning mark when one of its steps is of warning or critical severity (a `fallback_model` step, an `api_key_switch` step). The control SHALL be shown only while the code steps toggle is on. A call with no adapter step SHALL show no control.

When the row of the call is not shown (the LLM calls toggle is off), its adapter steps SHALL show as ordinary step rows in the block where they belong.

#### Scenario: Screen call on a provider that translates
- **WHEN** the `Injection Detection` call of a message has a `translate_request` step and a `restore_answer` step, and the LLM calls, code steps and grouped toggles are on
- **THEN** the message block shows three rows (`injection_detection_regex`, the call, `validate_injection_scan`), the call's row shows a control with the number 2, and no `translate_request` or `restore_answer` row shows in the block

#### Scenario: Open the adapter steps
- **WHEN** the admin clicks the control of that call
- **THEN** the `translate_request` row and the `restore_answer` row show directly under the call's row, and a click on one of them opens its step modal

#### Scenario: Backup model
- **WHEN** a call was served by the backup model and has a `fallback_model` step
- **THEN** the control of the call shows a warning mark

#### Scenario: Call rows hidden
- **WHEN** the code steps toggle is on and the LLM calls toggle is off
- **THEN** the `translate_request` and `restore_answer` steps of a message's screen call show as rows inside the message's block

#### Scenario: Code steps hidden
- **WHEN** the LLM calls toggle is on and the code steps toggle is off
- **THEN** no call row shows the control

#### Scenario: Old adapter step
- **WHEN** a `translate_request` step recorded no call
- **THEN** it shows as an ordinary step row, as today

### Requirement: The top of a message block and of a run block names it and opens and closes it
The top line of a message block SHALL show the label "עיבוד ההודעה" and the time of the earliest row shown in the block. The top line of a run block SHALL show the label "ריצת מתכנן", the time of the earliest row shown in the block and, when the run recorded a `conclude` step, the short outcome text that the `conclude` row shows (for example that a message was scheduled, that the agent waits, that the goal was completed, or that the run failed), whether or not the code steps toggle is on.

The top line SHALL show a warning mark when a row shown in the block, or an adapter step held under a call of the block, is a failed check (a result of false), a step of warning or critical severity, or a failed LLM call. A block with no such row SHALL show no mark.

A click on the top line SHALL close an open block and open a closed one. There SHALL be no separate expand button. A closed block SHALL show only its top line. Every block SHALL be open when the conversation is opened. The top line SHALL be operable with the keyboard and SHALL tell assistive technology whether the block is open.

#### Scenario: Run that scheduled a message
- **WHEN** a run ended with a `conclude` step that says a message was scheduled, after two turns
- **THEN** the top line of its block reads "ריצת מתכנן", the time, and the same outcome text as the `conclude` row

#### Scenario: Run still in progress
- **WHEN** a run has recorded its first rows and no `conclude` step yet
- **THEN** the top line of its block shows the label and the time, and no outcome text

#### Scenario: Failed check in a run
- **WHEN** a `validate_message` row of a run has the result false
- **THEN** the top line of the run's block shows the warning mark

#### Scenario: Suspected injection
- **WHEN** the `validate_injection_scan` row of a message is of critical severity
- **THEN** the top line of the message's block shows the warning mark

#### Scenario: Close and open
- **WHEN** the admin clicks the top line of an open run block, and then clicks it again
- **THEN** the block first shows only its top line, and then shows its rows again

#### Scenario: Keyboard
- **WHEN** the admin moves focus to the top line of a message block and presses Enter
- **THEN** the block closes or opens

### Requirement: Message blocks and run blocks are shown to admins only
Message blocks, run blocks and the adapter control SHALL exist only where the trace exists today: for an admin viewing the workspace conversation tab. An accountant's session, and a staff member's session of an accountant, SHALL never see them, and SHALL receive no new data because of this capability.

#### Scenario: Accountant
- **WHEN** an accountant or one of their staff opens a client's conversation tab
- **THEN** no message block, no run block and no adapter control are shown, and the conversation looks as it does today

### Requirement: The rows of the message judge belong to the planner run that asked for them
The `message_judge` call and the `validate_message_judge` step SHALL record the planner run in which the message was written, so both rows belong to that run and are shown in the block of that run. Both rows SHALL record the turn of the message, so in a run of several turns they sit under the line of that turn, after the tool steps of the turn and before its `validate_message` row. A warning that a message was not judged SHALL be part of the `validate_message_judge` step or, when there is no such step, a row of the same run.

#### Scenario: A judge in a run of two turns
- **WHEN** a run recorded a `Planner` call, a `set_company` step and a `validate_message` step in turn 1, and a `message_judge` call, a `validate_message_judge` step, a `send_whatsapp_text` step and a `validate_message` step in turn 2
- **THEN** the run block holds all these rows, and the two judge rows sit under the line of turn 2

#### Scenario: A refused message and a second judge call
- **WHEN** the judge refused the message of turn 2 and judged the new message of turn 3
- **THEN** the run block holds two `message_judge` calls and two `validate_message_judge` steps, one pair under each of the two turn lines

#### Scenario: The top of the block
- **WHEN** a `validate_message_judge` step of a run recorded a refused message
- **THEN** the top of the run block shows the warning mark, as for any failed row inside it

### Requirement: Message blocks and run blocks are always shown with their rows
Message blocks, run blocks, turn lines and the adapter control of a call row SHALL show whenever the view picker of the capability `conversation-trace` shows a row that belongs to them. They SHALL NOT depend on any other control: the capability `conversation-file-blocks` removes the grouped toggle.

With the picker on "קריאות מתכנן", the `Planner` call rows SHALL show inside the block of their run, and a discarded draft of a run SHALL show inside that block. The top line of the run block SHALL show the outcome text of the run's `conclude` step, as it does when the code step rows are hidden.

#### Scenario: Only planner calls shown
- **WHEN** the view picker is on "קריאות מתכנן" and a run recorded one `Planner` call and seven code steps
- **THEN** the timeline shows one run block that holds the `Planner` call row and no code step row, and its top line shows the outcome of the run

#### Scenario: Planner call with no recorded run
- **WHEN** the view picker is on "קריאות מתכנן" and an old `Planner` call recorded no run
- **THEN** its row shows in the main list at its time

#### Scenario: No message block with planner calls alone
- **WHEN** the view picker is on "קריאות מתכנן"
- **THEN** no message block shows, because no row of a message is shown

#### Scenario: Adapter steps with code stages
- **WHEN** the view picker is on "שלבי קוד" for a viewer who holds `see.llm_calls` and `see.code_steps`
- **THEN** the `translate_request` and `restore_answer` steps of a call are held under the call's row, and show as rows only after a click on the call's control
