# admin-model-comparison Specification

## Purpose

The admin-only "model testing" tab (address `#/compare`): the admin loads one planner call by its link and sends the stored request of one of its turns again to another model, so a model can be tested on a real call before it is used. Every successful rerun is saved, so it can be opened again by its own address. The original answer and the rerun's answer of a turn are shown side by side, and each answer is graded on its own by the rule checks of `model-comparison-checks`: no screen and no route says whether two answers are equal. The main screen lists every call once, with the grade of each of its answers; the inner screen shows one call.

## Requirements

### Requirement: An admin-only model comparison tab
The admin dashboard SHALL have one top-level tab for testing models, labeled "model testing" (Hebrew UI: "בדיקת מודלים"), routed at `#/compare`, placed right after the "LLM calls" tab. The tab SHALL NOT give a verdict about two answers together: every answer is graded on its own, as the `model-comparison-checks` capability defines. A loaded call SHALL have its own address `#/compare/<callId>`, and a saved run SHALL have its own address `#/compare/<callId>/<runId>`, so a refresh, the back button and a pasted address open the same call and the same run. The address of a run SHALL open its call on the run's turn with that run shown; a run id that is not a saved run of that call SHALL open the call as `#/compare/<callId>` does. The screen and its routes SHALL be available to admins only: an accountant's session, a staff viewer's session and the monday embed SHALL have no tab and SHALL get an authorization error from the routes. The screen's own text SHALL be Hebrew and read right to left; model names, tool names, the model's answers, and the note and the quoted text of a check SHALL be shown as they are.

#### Scenario: Admin opens the tab
- **WHEN** an admin opens `#/compare`
- **THEN** the model testing screen is shown with its tab highlighted, with an empty link field, no call loaded, and under the field the score card of every model and the list of the calls

#### Scenario: Address of a loaded call
- **WHEN** an admin opens `#/compare/<callId>` of a planner call
- **THEN** the screen opens with that call loaded

#### Scenario: Address of a saved run
- **WHEN** an admin opens `#/compare/<callId>/<runId>` of a run saved on turn 2 of a three-turn call
- **THEN** the screen opens that call on turn 2 with that run shown on the right

#### Scenario: Address with an unknown run
- **WHEN** an admin opens `#/compare/<callId>/<runId>` and the call has no saved run with that id
- **THEN** the screen opens the call with its newest run shown, as `#/compare/<callId>` does

#### Scenario: Accountant has no access
- **WHEN** an accountant's session requests the rerun route
- **THEN** the request is refused as not authorized, nothing is sent to a model, and the accountant's workspace shows no such tab

### Requirement: The admin loads a call by its link
The main screen SHALL have one text field and a "load" button. The field SHALL accept a call link (`<site>/#/llm-calls/<callId>`, from any host), a bare call id, or a comparison link (`<site>/#/compare/<callId>` or `<site>/#/compare/<callId>/<runId>`, from any host). For a comparison link the call and the run SHALL be the ones the link names; for any other text the call id SHALL be the last id found in the text. Loading SHALL read the call from the database of the site the admin is on, and SHALL open the inner screen at `#/compare/<callId>`, or at `#/compare/<callId>/<runId>` for a comparison link that names a run. A text with no call id, and an id of no call in this database, SHALL each show a short error under the field and SHALL stay on the main screen.

#### Scenario: Pasted link
- **WHEN** the admin pastes `https://agent.fiscalmind.app/#/llm-calls/f956f701-9637-4b87-b619-02f338b10925` on that site and clicks "load"
- **THEN** the inner screen of that call opens and the address becomes `#/compare/f956f701-9637-4b87-b619-02f338b10925`

#### Scenario: Pasted comparison link
- **WHEN** the admin pastes `https://agent.fiscalmind.app/#/compare/f956f701-9637-4b87-b619-02f338b10925/0b6f3c1e-2d4a-4f5b-9c7d-8e1a2b3c4d5e` and clicks "load"
- **THEN** the inner screen opens at `#/compare/f956f701-9637-4b87-b619-02f338b10925/0b6f3c1e-2d4a-4f5b-9c7d-8e1a2b3c4d5e` with that run shown

#### Scenario: Text without an id
- **WHEN** the admin clicks "load" with the text "planner call from yesterday"
- **THEN** the screen shows "no call id found in the text" under the field and stays on the main screen

#### Scenario: Unknown call
- **WHEN** the admin pastes a link from another environment whose call is not in this database
- **THEN** the screen shows "this call is not in this environment" under the field and stays on the main screen

### Requirement: Only a planner call with a stored request can be rerun
A call SHALL be offered for a rerun only when all three hold: it is a planner call, it stores the request of at least one turn exactly as it was sent, and its provider is Anthropic. For any other call the screen SHALL still show the original answer on the left, and on the right, in place of the model picker and the run button, one line saying which of the three conditions failed. The rerun route SHALL refuse such a call with the same reason and SHALL send nothing.

#### Scenario: A call of another stage
- **WHEN** the admin loads a `file_classification` call
- **THEN** the right side says that only planner calls can be compared, and there is no run button

#### Scenario: A planner call from before requests were stored
- **WHEN** the admin loads a planner call that stores no sent request
- **THEN** the right side says that this call has no stored request to send again

#### Scenario: A planner call of another provider
- **WHEN** the admin loads a planner call that an OpenAI model answered
- **THEN** the right side says that only Anthropic calls can be compared for now

### Requirement: The original answer is on the left
With a call loaded, the left half of the screen (the physical left, whatever the reading direction) SHALL show the original call: the model that answered, the date of the call, the client's name when the call has a client, and the answer of the chosen turn in the same form as the call detail modal — every tool call with its tool name and its arguments, document and file names beside their ids, and any text the model wrote. Under the answer it SHALL show the turn's token counts and its cost. A link SHALL open the call in the call detail modal.

#### Scenario: One-turn planner call
- **WHEN** the admin loads a one-turn planner call that `claude-sonnet-5-5` answered with `tie_file` and `send_whatsapp_text`
- **THEN** the left side names `claude-sonnet-5-5`, lists the two tool calls with their arguments, and shows the call's tokens and cost

### Requirement: The right side has a model picker and a run button
For a call that can be rerun, the right half of the screen SHALL show a model picker and a "run" button. The picker SHALL list every Anthropic model of the app's model list that the deployment can call, by its display name, with the original call's model marked as the original. No model SHALL be chosen at first, and the run button SHALL be disabled until the admin chooses one. Next to the button the screen SHALL say that every run is a paid call.

#### Scenario: Picker content
- **WHEN** the admin loads a planner call answered by `claude-sonnet-5-5`
- **THEN** the picker lists the Anthropic models of the model list, `claude-sonnet-5-5` is marked as the original, no model is chosen and "run" is disabled

#### Scenario: Same model again
- **WHEN** the admin chooses the original's own model and clicks "run"
- **THEN** the call is sent again on that model, so the admin can see how much two answers of one model differ

### Requirement: Run sends the stored request with only the model changed
Clicking "run" SHALL send to the provider the stored request of the chosen turn, exactly as it was sent the first time — the same instructions, tools, messages, cache marks and output limit — with one difference: the model name is the chosen model. It SHALL be sent once, with no retry and no backup model, on the platform's own provider key and never on an accountant's dedicated key. The rerun route SHALL refuse a model that is not in the picker's list and a turn the call does not store.

#### Scenario: Only the model differs
- **WHEN** the admin reruns turn 1 of a `claude-sonnet-5-5` call on `claude-opus-5-5`
- **THEN** the request the provider receives equals the stored request of turn 1 in every field except `model`, which is `claude-opus-5-5`

#### Scenario: Model outside the list
- **WHEN** the rerun route is asked for the model `gpt-5.5` on an Anthropic call
- **THEN** it refuses the request and sends nothing

### Requirement: A rerun changes nothing for the client
A rerun SHALL only read the stored call and ask the model. The tool calls of the new answer SHALL NOT be executed. No message SHALL be drafted, scheduled or sent; no checklist item, file, step or conversation state of the client SHALL change; the planner SHALL NOT be woken. The rerun SHALL NOT be added to the LLM call log, so the usage screens, the client's cost, the cost per version and the spend cap SHALL NOT count it; a saved run is kept apart from the call log.

#### Scenario: New answer asks to send a message
- **WHEN** the new model answers a rerun with `send_whatsapp_text`
- **THEN** the screen shows that tool call and its arguments, and the client receives nothing and has no new draft, step or call row

#### Scenario: Usage is not moved
- **WHEN** an admin runs three reruns of one client's call
- **THEN** the client's cost and the usage screen show the same figures as before

### Requirement: The new answer is shown beside the original
While a rerun is in progress the run button SHALL be disabled and the right side SHALL show a "running" text that says the call can take a few minutes. When the answer arrives the right side SHALL show, under the picker: the model that answered, the answer in the same form as the left side (tool calls with their arguments and names beside ids, and any text), the token counts, the cost at the chosen model's prices at the time of the run, how long the call took, and when it ran. Choosing another model in the picker SHALL NOT clear the shown result. A failed rerun (the provider refused, timed out or returned an error) SHALL show the provider's error text on the right side, in the screen and not in a browser dialog, and the admin SHALL be able to run again. The two answers SHALL start on the same line of the screen, and so SHALL the two rows of token counts, whatever the heights of the parts above them; each answer SHALL be shown whole, with no scrolling inside its box.

#### Scenario: Successful rerun
- **WHEN** the admin reruns a `claude-sonnet-5-5` call on `claude-opus-5-5` and the model answers with `tie_file` and `wait`
- **THEN** the right side names `claude-opus-5-5` and lists the two tool calls with their arguments, its tokens, cost and duration, next to the original's answer on the left

#### Scenario: The two answers are lined up
- **WHEN** a saved run is shown and the right side holds the picker, the saved-run buttons and the run's date above its answer
- **THEN** the right answer starts at the same height as the left answer, and the two rows of token counts start at the same height under the longer answer

#### Scenario: Provider error
- **WHEN** the provider answers the rerun with an error
- **THEN** the right side shows the error text, the left side is unchanged, and "run" is enabled again

#### Scenario: Unknown price
- **WHEN** the price list has no entry for the chosen model
- **THEN** the token counts are shown and the cost is shown as unknown

### Requirement: Every successful rerun is saved
A rerun that the model answered SHALL be saved with: the call and the turn it reran, the original model, the chosen model, the answer, the token counts, the prices and the cost at the time of the run, how long it took, the admin who ran it and when. A failed rerun SHALL NOT be saved. A saved run SHALL be kept until its call is deleted, and SHALL NOT change when prices or the model list change later. Two runs of the same call, turn and model SHALL be saved as two runs.

#### Scenario: Result is still there the next day
- **WHEN** an admin reruns a call on `claude-opus-5-5`, closes the browser, and opens `#/compare/<callId>` the next day
- **THEN** the right side shows that run with its answer, tokens, cost, duration and the date it ran, and nothing is sent to a model

#### Scenario: Failed rerun
- **WHEN** the provider answers a rerun with an error
- **THEN** no run is saved, and the call's saved runs are the same as before

#### Scenario: Same model twice
- **WHEN** an admin reruns one turn on `claude-opus-5-5` two times
- **THEN** two saved runs exist for that turn and model, each with its own answer and time

### Requirement: A call of several turns is compared one turn at a time
For a call that stores the requests of more than one turn, the screen SHALL show a turn picker above the two halves. The chosen turn at first SHALL be the turn of the call's newest saved run, or the first turn when the call has none. The left side SHALL show the original answer of the chosen turn only, and a rerun SHALL send the stored request of that turn, which holds the conversation up to that turn as the original model produced it (its earlier tool calls and their results). A one-turn call SHALL show no turn picker. Changing the turn SHALL show the saved runs of the new turn on the right.

#### Scenario: Second turn of a three-turn call
- **WHEN** the admin chooses turn 2 of a three-turn call and reruns it on another model
- **THEN** the left side shows the original's turn-2 answer, and the new model answers the stored turn-2 request, which includes the original's turn-1 tool calls and their results

#### Scenario: One-turn call
- **WHEN** the admin loads a one-turn call
- **THEN** no turn picker is shown

### Requirement: Every rerun is recorded in the audit trail
Each rerun that reached the provider, saved or failed, SHALL add one event to the audit trail, naming the admin who ran it, the call, the turn, the original model, the chosen model, whether it succeeded, and for a success its token counts and cost. The event SHALL NOT appear in the client's conversation trace.

#### Scenario: Audit event of a rerun
- **WHEN** an admin reruns turn 1 of a call on `claude-opus-5-5`
- **THEN** the audit screen lists one event for that rerun with the admin, the call id, the turn, both models and the cost, and the client's trace shows no new step

### Requirement: The tab has a main screen and an inner screen
The tab SHALL have three screens: the main screen, the inner screen of one call, and the checks screen of one model, which the `model-comparison-checks` capability defines. The main screen, at `#/compare`, SHALL show the link field, the load button, the score cards of the models and the list of the calls, and nothing of one call. The inner screen, at `#/compare/<callId>` and `#/compare/<callId>/<runId>`, SHALL show one call only: a link back to the main screen, a head that names the call, the turn picker of a call of several turns, and the original answer and the rerun side by side, each with its own grade and its own check results, with the model picker, the run button and the saved-run buttons. The inner screen SHALL NOT show a verdict about the two answers together, the link field, the score cards or the list. The tab SHALL stay highlighted on all three screens. The inner screen SHALL open scrolled to its top. The head SHALL name the client when the call has one, the original model, and, when a run is shown, the model of the run. The link back SHALL open `#/compare`. An address of a call that is not in this database SHALL show on the inner screen that the call is not in this environment, with the link back.

#### Scenario: Main screen
- **WHEN** an admin opens `#/compare` with saved runs
- **THEN** the screen shows the link field, the score cards and the list, and no answer of any call

#### Scenario: A card opens the inner screen
- **WHEN** the admin clicks the row of a call in the list
- **THEN** the address becomes `#/compare/<callId>/<runId>` of the call's newest saved run, and the screen shows the link back, the head and the two answers, each with its own grade, with no link field, no score card and no list

#### Scenario: Back to the list
- **WHEN** the admin clicks the link back on the inner screen
- **THEN** the address becomes `#/compare` and the main screen is shown, with the grades as they are now

#### Scenario: A call with no saved run
- **WHEN** the admin opens `#/compare/<callId>` of a planner call that has no saved run
- **THEN** the inner screen shows the link back, the original answer on the left, the model picker and the run button on the right, and no grade

#### Scenario: A comparison link opened in a new tab
- **WHEN** an admin pastes `#/compare/<callId>/<runId>` of a saved run into the browser's address bar
- **THEN** the inner screen of that call opens, with that run shown

#### Scenario: A call of another environment
- **WHEN** an admin opens `#/compare/<callId>` of a call that is not in this database
- **THEN** the inner screen says that the call is not in this environment and shows the link back

#### Scenario: The checks screen is a screen of the tab
- **WHEN** an admin opens `#/compare/checks/claude-haiku-5-5`
- **THEN** the checks screen of that model is shown with the tab highlighted, and it is not read as the address of a call

#### Scenario: No verdict about two answers
- **WHEN** the admin opens a run whose answer asks for another document than the original answer asks for
- **THEN** the screen shows no "equal" or "not equal" mark anywhere, and each of the two answers shows its own grade

### Requirement: Reruns of one call on one model are numbered
The saved runs of one call, one turn and one model SHALL be numbered by the time they ran, the oldest being run 1. The number of a run SHALL NOT change when later runs are saved. When a call's turn has more than one saved run on a model, every place that shows one of these runs SHALL show its number and how many there are ("run 2 of 3"): its list card, its saved-run button and the head of the inner screen. A run that is the only one of its call, turn and model SHALL show no number. Each numbered run SHALL have its own answer, tokens, cost, grade and address.

#### Scenario: Three runs on one model
- **WHEN** turn 1 of a call was rerun three times on `claude-haiku-5-5`
- **THEN** the list has three cards for these answers, marked "run 1 of 3", "run 2 of 3" and "run 3 of 3", the newest first, each with its own grade, and the inner screen has three saved-run buttons with the same numbers

#### Scenario: One run on a model
- **WHEN** a call was rerun once on `claude-opus-5-5`
- **THEN** its card and its saved-run button show no run number

#### Scenario: Numbers are per model
- **WHEN** a call was rerun twice on `claude-haiku-5-5` and once on `claude-opus-5-5`
- **THEN** the two `claude-haiku-5-5` runs are "run 1 of 2" and "run 2 of 2", and the `claude-opus-5-5` run shows no number

#### Scenario: A fourth run
- **WHEN** a fourth run on the same model is saved
- **THEN** the three older runs keep the numbers 1, 2 and 3 and show "of 4", and the new run is "run 4 of 4"

### Requirement: A comparison can be read by its run id through one admin route
One admin route SHALL return one saved run by its id, so a Claude Code session that was given a link of the form `<site>/#/compare/<callId>/<runId>` can read it in one request from the admin's signed-in session. The answer SHALL hold: the run (its id, call, turn, both models, answer, tokens, cost, duration, date and run number), the call's date, client name and number of stored turns, the original answer of the same turn in the same format as the run's answer, and the saved check results of the two answers as the `model-comparison-checks` capability defines. The answer SHALL hold no verdict about the two answers together. The route SHALL answer that the run was not found for an id that no saved run has. The route SHALL be available to admins only, SHALL send nothing to a model and SHALL change nothing. The project instructions for Claude Code sessions SHALL say how to read such a link through this route.

#### Scenario: Reading a comparison link
- **WHEN** an admin session requests the run saved on turn 2 of a three-turn call
- **THEN** the route returns that run with its answer, the original answer of turn 2 only, and the check results of both answers

#### Scenario: Unknown run
- **WHEN** the route is asked for a run id that no saved run has
- **THEN** it answers that the run was not found

#### Scenario: Accountant has no access
- **WHEN** an accountant's session calls the route
- **THEN** the request is refused as not authorized

### Requirement: The main screen lists every call with the grades of its answers
The main screen SHALL show a list with one row per planner call that has at least one saved run. A call SHALL appear once, however many models answered it and however many of its turns were rerun. The rows SHALL be ordered by the time of the call's newest saved run, newest first. Each row SHALL be one line and SHALL show, in this order from the start of the line (the right side of the Hebrew screen) to its end (the left side): the client's name when the call has a client; the first words of the call's original answer — the text of the first message that answer sends to the client, or, when it sends none, the first text it wrote, or, when it wrote none, the name of the first tool it called; one small dot per answer of the call that is in the test set; and the date and time of the call. A name or a text that does not fit SHALL be cut with "…" and SHALL NOT wrap to a second line. The values SHALL stand in columns: the names of all rows SHALL start at the same horizontal position, and so SHALL the texts, and the times SHALL end at the same horizontal position. The dots of a row SHALL be in the order of the call's answers: for every turn that has a saved run, the original answer of the turn and then the saved runs of the turn, oldest first. A dot SHALL tell the grade of its answer by color: green for passed, red for failed, amber for an answer that waits for a check; resting the pointer on a dot SHALL name the model that gave the answer, whether it is the original answer or a rerun, the grade, and for a failed answer the checks it failed. The row SHALL NOT carry one grade for the whole call and SHALL NOT list the answers as lines. A click anywhere on a row SHALL open the inner screen of that call on its newest saved run. The list SHALL show the 50 newest calls and a "load more" button for the next ones. The list SHALL be read again every time the main screen opens. The list SHALL NOT be shown on the inner screen. When no run was saved yet, the list SHALL be left out.

#### Scenario: One rerun, one card
- **WHEN** turn 1 of a `claude-sonnet-5-5` call was rerun once on `claude-haiku-5-5`
- **THEN** the list has one row of one line for that call, with two dots: the `claude-sonnet-5-5` original answer and the `claude-haiku-5-5` rerun, each in the color of its own grade

#### Scenario: The same call on two models
- **WHEN** one turn of a call was rerun on `claude-haiku-5-5` and on `claude-opus-5-5`
- **THEN** the list has one row for that call, with three dots: the original answer and the two reruns

#### Scenario: Three reruns of one turn on one model
- **WHEN** one turn was rerun three times on the same model
- **THEN** the call's row has four dots: the original answer and the three reruns, oldest first

#### Scenario: Rows line up
- **WHEN** the list shows a call of a client with a short name and a call of a client with a long name
- **THEN** both rows are one line tall, their texts start at the same horizontal position, and their times end at the same horizontal position

#### Scenario: The first words of the call
- **WHEN** the original answer of a call sends a message of several sentences
- **THEN** the row shows the start of that message on one line, cut with "…", between the client's name and the time

#### Scenario: A call that sends no message
- **WHEN** the original answer of a call only calls a tool and writes no text
- **THEN** the row shows the name of that tool in place of the first words

#### Scenario: A failed answer
- **WHEN** a rerun's answer on `claude-haiku-5-5` failed `grounded` and `one_request`
- **THEN** its dot is red, and resting the pointer on it names `claude-haiku-5-5`, says that it is a rerun that failed, and names the two checks

#### Scenario: An answer that waits
- **WHEN** an answer has no check result of the current list version
- **THEN** its dot is amber

#### Scenario: Opening an answer
- **WHEN** the admin clicks a dot on a call's row
- **THEN** the inner screen of that call opens on its newest saved run, as for a click anywhere else on the row, and the admin picks the answer there

#### Scenario: Opening a call
- **WHEN** the admin clicks anywhere on a call's row
- **THEN** the inner screen of that call opens on its newest saved run

#### Scenario: Nothing saved yet
- **WHEN** an admin opens `#/compare` on a deployment with no saved run
- **THEN** the screen shows the link field and the load button, no score card and no list

### Requirement: The saved runs of a turn are shown with their grades
On the inner screen, the right side SHALL show, under the model picker and the run button, one button per saved run of the chosen turn, each naming the run's model and when it ran, newest first. A button of a run whose model has more than one saved run on this turn SHALL also show the run's number. Each button SHALL carry a mark of the grade of the run's answer, told apart by color and named for a screen reader. The run shown at first SHALL be the run of the address when the address names one, and the newest run otherwise; a click on another button SHALL show that run in its place and SHALL change the address to that run's address. A new successful rerun SHALL be added to the buttons and shown, with the address changed to its address. A turn with no saved run SHALL show no buttons and no result. The saved runs SHALL be shown even when the deployment can no longer call their model.

#### Scenario: Two saved runs
- **WHEN** the admin opens a call whose turn 1 was rerun on `claude-opus-5-5` yesterday and on `claude-haiku-5-5` today
- **THEN** the right side shows two buttons, the `claude-haiku-5-5` run of today first and shown, and a click on the `claude-opus-5-5` button shows yesterday's answer and changes the address to that run's address

#### Scenario: New run joins the saved ones
- **WHEN** the admin runs the call again on `claude-opus-5-5`
- **THEN** a third button appears first in the row, marked as waiting for a check, and its answer is shown

#### Scenario: Grade marks on the buttons
- **WHEN** a turn has one run whose answer passed all checks and one run that waits for a check
- **THEN** the first button carries the green mark and the second the amber mark

#### Scenario: The same model again
- **WHEN** the admin runs turn 1 a second time on `claude-haiku-5-5`
- **THEN** the new button shows "run 2 of 2", the older button of that model shows "run 1 of 2", and each button opens its own answer with its own grade

### Requirement: An admin can remove a call from the test set
An admin SHALL be able to remove one call from the test set. Removing SHALL delete every saved run of that call — all its turns and all models — together with the saved check results of those runs, and SHALL delete nothing else: the call itself, its stored request and its original answer SHALL stay, and the saved check results of its original answers SHALL be kept. After the removal the call SHALL NOT appear in the list of the main screen, its answers SHALL NOT count in any model's score or waiting list, and the call SHALL still be loadable by its link and rerunnable. The removal SHALL go through one admin-only route that answers how many runs it deleted, and SHALL be recorded in the audit trail with the admin, the call and the number of deleted runs. A saved run SHALL NOT be deletable alone. The inner screen of a call that has at least one saved run SHALL show a "remove from testing" button; the button SHALL open an in-app confirmation — not a browser dialog — that says how many saved runs will be deleted and that this cannot be undone, and only its confirm button SHALL remove. After a removal the screen SHALL return to the main screen. A call with no saved run SHALL show no such button.

#### Scenario: Removing a call
- **WHEN** an admin confirms the removal of a call that has two saved runs on `claude-haiku-5-5`
- **THEN** both runs and their check results are deleted, the main screen opens, and its list no longer has that call

#### Scenario: The scores after a removal
- **WHEN** a call whose original answer is by `claude-opus-5` and whose only run is on `claude-haiku-5-5` is removed, and no other answer of `claude-opus-5` is in the test set
- **THEN** `claude-haiku-5-5` has one answer fewer, and `claude-opus-5` has no score card

#### Scenario: The call stays
- **WHEN** a call was removed from the test set
- **THEN** opening `#/compare/<callId>` shows the call with its original answer, the model picker and the run button, and no saved run

#### Scenario: The original answer's result is kept
- **WHEN** a call whose original answer of turn 1 was judged is removed and later turn 1 is rerun again
- **THEN** the original answer of turn 1 shows its earlier check results again

#### Scenario: Cancelling
- **WHEN** the admin opens the confirmation and closes it without confirming
- **THEN** nothing is deleted

#### Scenario: Not an admin
- **WHEN** a signed-in user who is not an admin calls the removal route
- **THEN** the route refuses and nothing is deleted

#### Scenario: A call with no saved run
- **WHEN** the removal route is called for a call that has no saved run
- **THEN** it answers that it deleted 0 runs and records nothing
