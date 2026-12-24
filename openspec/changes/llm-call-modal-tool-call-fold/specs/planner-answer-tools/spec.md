## MODIFIED Requirements

### Requirement: The trace shows tools and calls
An LLM call record of this stage SHALL store the offered tools and the loop rule (the terminal tools, the turn cap and the corrective note sent after a turn without calls) in the request, and as the response the list of calls, each with its tool name, parameters, the turn that made it and the result text it was answered with, plus the text the model wrote per turn. The admin call modal SHALL show the tool list where it shows the response schema for other stages, SHALL state the loop rule, SHALL show each call as one box whose top line is the tool name, and SHALL show the number of turns in the title of the answer box and in the heading of every turn. A call SHALL NOT carry a "turn N of M" mark of its own. The box of a call SHALL be closed when the modal opens: only the tool name shows. A click on the tool name SHALL open the box and show the parameters of the call, and under them the result of the call where the layout shows the result under its call. A second click SHALL close it. The top line of the box SHALL carry a copy button that copies the tool name and the parameters of the call, whether the box is open or closed, and a click on that button SHALL NOT open or close the box. Text the model wrote in a turn is not a call: it SHALL be shown as it is, with no box to open. The `#/llm-stages` page SHALL list the stage's tools and state the loop rule.

For a call of more than one turn, the admin call modal SHALL show the turns in order, and for every turn first the query that turn received and then the answer that turn gave. The prompt SHALL be shown once, in the query box of the modal, above the answer box, and SHALL NOT be shown again inside turn 1. Turn 1 SHALL show no query part at all: no label of a query and no line that points to the query box. Its heading SHALL be followed directly by its answer. The query of a later turn SHALL be what was sent back after the turn before it: the result text of every call of that turn, each labelled with its tool name and in call order, or the corrective note when that turn made no call. The answer of a turn SHALL be its calls with their parameters and the text the model wrote in that turn. The results of the last turn SHALL stay under their calls and SHALL be marked as not sent back to the model. The system instruction and the tool list SHALL appear once, above the turns. A call of one turn SHALL look as it did before this change. A record that does not store the corrective note SHALL show, as the query after a turn without calls, a fixed line saying that the note was sent and its text was not recorded.

#### Scenario: Admin opens a run of three turns
- **WHEN** an admin opens the call modal of a planner run that tied a file, then asked the team, then sent
- **THEN** the modal shows three turns, each under its heading "turn N of 3", no call carries a turn mark of its own, and the verdict text the model was given for the `tie_file` call is shown as the query of turn 2

#### Scenario: Every turn shows its query
- **WHEN** an admin opens a call whose turn 1 called `state_vehicle` and was refused, whose turn 2 called `state_vehicle` again and was accepted, and whose turn 3 called `send_whatsapp_text`
- **THEN** the query box shows the prompt, and the answer box shows, in this order: the turn 1 heading, the turn 1 call, the turn 2 query (the refusal text, labelled `state_vehicle`), the turn 2 call, the turn 3 query (the "stated" text, labelled `state_vehicle`), the turn 3 call, and the result of `send_whatsapp_text` under that call, marked as not sent back to the model

#### Scenario: The prompt is not inside the answer
- **WHEN** an admin opens a call of three turns and opens the answer box
- **THEN** turn 1 shows no text of the prompt, and the prompt is in the query box above the answer box

#### Scenario: A turn of several calls
- **WHEN** turn 1 of a call made two calls and turn 2 followed
- **THEN** the turn 2 query shows two result texts, in the order of the calls, each labelled with its tool name

#### Scenario: A turn without calls
- **WHEN** turn 1 of a call recorded after this change wrote text only and turn 2 followed
- **THEN** the turn 1 answer shows that text, and the turn 2 query shows the corrective note the model was sent

#### Scenario: A turn without calls in an older record
- **WHEN** an admin opens a call recorded before this change whose turn 1 wrote text only
- **THEN** the turn 2 query shows the fixed line saying the corrective note was sent and its text was not recorded

#### Scenario: A call of one turn
- **WHEN** an admin opens a call that ended in its first turn, or a call of a stage that answers with a form
- **THEN** the modal shows one query pane and the answer, with no turn sections, as before this change

#### Scenario: Old call records
- **WHEN** an admin opens a planner call recorded before this change
- **THEN** the modal still shows its calls with the `conclude` call and no results, as before

#### Scenario: Admin opens a continued OpenAI call
- **WHEN** an admin opens the LLM call modal of a planner run that an OpenAI model answered in three turns
- **THEN** the modal says three turns, each turn has the heading "turn N of 3", each result text is shown as the query of the next turn, and the request pane states the loop rule: the run ends on a terminal tool, twelve turns at most

#### Scenario: Admin opens a planner call
- **WHEN** an admin opens the LLM call modal of a planner run made after this change
- **THEN** the request pane lists the offered tools and the response lists the calls the model made, each by its tool name, and an opened call shows its parameters and the result it was given

#### Scenario: A call is closed until its name is clicked
- **WHEN** an admin opens the answer box of a planner call whose turn 1 called `set_required`
- **THEN** turn 1 shows one box with the name `set_required` and no parameters, and after a click on the name the box shows the parameters of the call

#### Scenario: Copy from a closed call
- **WHEN** the admin clicks the copy button of the closed `set_required` box
- **THEN** the clipboard holds the tool name `set_required` and the parameters of the call, and the box stays closed

#### Scenario: Turn 1 has no query part
- **WHEN** an admin opens the answer box of a call of four turns
- **THEN** under the heading of turn 1 there is no label "what the model received in this turn" and no sentence about the query, and turn 2 still shows that label with the results it received
