# admin-model-comparison Specification

## Purpose

The admin-only "model comparison" tab: the admin loads one planner call by its link, sends the stored request of one of its turns again to another model, and reads the original answer and the new answer side by side, so a model change can be judged on a real call before it is made. Every successful rerun is saved, so earlier comparisons can be opened again. A saved rerun can carry a judgment ("equal enough" or "not equal", with a reason) that a Claude Code session writes through an admin route; the screen lists every saved rerun with its judgment and counts the judgments per pair of models.

## Requirements

### Requirement: An admin-only model comparison tab
The admin dashboard SHALL have one more top-level tab labeled "model comparison" (Hebrew UI: "השוואת מודלים"), routed at `#/compare`, placed right after the "LLM calls" tab. A loaded call SHALL have its own address `#/compare/<callId>`, and a saved run SHALL have its own address `#/compare/<callId>/<runId>`, so a refresh, the back button and a pasted address open the same call and the same run. The address of a run SHALL open its call on the run's turn with that run shown; a run id that is not a saved run of that call SHALL open the call as `#/compare/<callId>` does. The screen and its routes SHALL be available to admins only: an accountant's session, a staff viewer's session and the monday embed SHALL have no tab and SHALL get an authorization error from the routes. The screen's own text SHALL be Hebrew and read right to left; model names, tool names, the model's answers and the reason of a judgment SHALL be shown as they are.

#### Scenario: Admin opens the tab
- **WHEN** an admin opens `#/compare`
- **THEN** the model comparison screen is shown with its tab highlighted, with an empty link field, no call loaded, and under the field the summary of the judgments and the list of the saved runs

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
The screen SHALL have one text field and a "load" button. The field SHALL accept a call link (`<site>/#/llm-calls/<callId>`, from any host) or a bare call id; the call id SHALL be the last id found in the pasted text. Loading SHALL read the call from the database of the site the admin is on, and SHALL change the address to `#/compare/<callId>`. A text with no call id, and an id of no call in this database, SHALL each show a short error under the field and load nothing.

#### Scenario: Pasted link
- **WHEN** the admin pastes `https://agent.fiscalmind.app/#/llm-calls/f956f701-9637-4b87-b619-02f338b10925` on that site and clicks "load"
- **THEN** that call is loaded and the address becomes `#/compare/f956f701-9637-4b87-b619-02f338b10925`

#### Scenario: Text without an id
- **WHEN** the admin clicks "load" with the text "planner call from yesterday"
- **THEN** the screen shows "no call id found in the text" and loads nothing

#### Scenario: Unknown call
- **WHEN** the admin pastes a link from another environment whose call is not in this database
- **THEN** the screen shows "this call is not in this environment" and loads nothing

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

### Requirement: The saved runs of a call are shown with it
With a call loaded, the right side SHALL show, under the model picker and the run button, one button per saved run of the chosen turn, each naming the run's model and when it ran, newest first. Each button SHALL carry a mark of the run's judgment: "equal enough", "not equal" or "not judged yet", told apart by color. The run shown at first SHALL be the run of the address when the address names one, and the newest run otherwise; a click on another button SHALL show that run in its place and SHALL change the address to that run's address. A new successful rerun SHALL be added to the buttons and shown, with the address changed to its address. A turn with no saved run SHALL show no buttons and no result. The saved runs SHALL be shown even when the deployment can no longer call their model.

#### Scenario: Two saved runs
- **WHEN** the admin opens a call whose turn 1 was rerun on `claude-opus-5-5` yesterday and on `claude-haiku-5-5` today
- **THEN** the right side shows two buttons, the `claude-haiku-5-5` run of today first and shown, and a click on the `claude-opus-5-5` button shows yesterday's answer beside the original and changes the address to that run's address

#### Scenario: New run joins the saved ones
- **WHEN** the admin runs the call again on `claude-opus-5`
- **THEN** a third button appears first in the row, marked "not judged yet", and its answer is shown

#### Scenario: Judgment marks on the buttons
- **WHEN** a turn has one run judged "equal enough" and one run with no judgment
- **THEN** the first button carries the "equal enough" mark and the second the "not judged yet" mark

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

### Requirement: A saved run can carry one judgment
A saved run SHALL be able to carry one judgment of how its answer compares with the original answer of the same turn. A judgment SHALL hold a verdict, a reason, and when it was written. The verdict SHALL be one of two values: "equal enough" (`equal`) or "not equal" (`different`). The reason SHALL be a text of 1 to 2000 characters, shown as it was written. A run with no judgment SHALL be "not judged yet". A new judgment of a run SHALL replace the run's earlier judgment. A judgment SHALL change nothing else of the run: its answer, tokens, prices, cost and date stay as saved. A judgment SHALL be deleted with its run.

#### Scenario: A run before it is judged
- **WHEN** an admin reruns a call on `claude-haiku-5-5` and nothing judged the run
- **THEN** the run is "not judged yet" and has no verdict and no reason

#### Scenario: A judged run
- **WHEN** the judgment "equal enough" with the reason "same tool, same message meaning" is written for a run
- **THEN** the run carries that verdict, that reason and the time it was written, and its answer, tokens and cost are unchanged

#### Scenario: A second judgment replaces the first
- **WHEN** a run judged "equal enough" is judged again as "not equal" with a new reason
- **THEN** the run carries only the verdict "not equal" with the new reason and the new time

### Requirement: A judgment is written through an admin route, not by the app
The app SHALL NOT compute a judgment: no rerun, no screen load and no background work SHALL write one. A judgment SHALL be written only through an admin route that takes a saved run, a verdict and a reason, so a Claude Code session that works in the admin's signed-in session can write it. The route SHALL answer with the run and its new judgment. It SHALL refuse a run that does not exist, a verdict other than the two values, and a missing, empty or too long reason, and SHALL write nothing in those cases. The route SHALL be available to admins only. Writing a judgment SHALL send nothing to a model and SHALL change nothing for a client. The list route of the saved runs SHALL be able to return only the runs that are not judged yet, so a judging session can find its work.

#### Scenario: A session writes a judgment
- **WHEN** an admin session sends the verdict `different` and the reason "the new answer skips tie_file" for a saved run
- **THEN** the route answers with the run and that judgment, and the screen shows it from the next load

#### Scenario: Unknown verdict
- **WHEN** the route is sent the verdict `better`
- **THEN** it refuses the request and the run's judgment is the same as before

#### Scenario: Missing reason
- **WHEN** the route is sent the verdict `equal` with an empty reason
- **THEN** it refuses the request and writes nothing

#### Scenario: Unknown run
- **WHEN** the route is sent a run id that no saved run has
- **THEN** it answers that the run was not found and writes nothing

#### Scenario: Accountant has no access
- **WHEN** an accountant's session calls the judgment route
- **THEN** the request is refused as not authorized and nothing is written

#### Scenario: Runs waiting for a judgment
- **WHEN** an admin session asks the list route for the runs that are not judged yet, with 10 saved runs of which 7 are judged
- **THEN** the route returns the 3 runs with no judgment

### Requirement: The shown run's judgment is shown with the comparison
With a call loaded and a run shown, the screen SHALL show that run's judgment across the full width, above the two answers: the verdict, the reason and when it was written. For a run that is not judged yet it SHALL say "not judged yet" in the same place. With no run shown, the place SHALL be left out. Showing another run SHALL show that run's judgment. The place SHALL NOT change the rule that the two answers start on the same line.

#### Scenario: Judged run on screen
- **WHEN** the admin opens a call whose shown run is judged "not equal" with the reason "the new answer skips tie_file"
- **THEN** above the two answers the screen shows "not equal", that reason and the time of the judgment

#### Scenario: Run not judged yet
- **WHEN** the shown run has no judgment
- **THEN** the same place says "not judged yet"

#### Scenario: No run to show
- **WHEN** the chosen turn has no saved run
- **THEN** no judgment place is shown

### Requirement: The screen lists every saved comparison with its judgment
The screen SHALL show a list with one card per saved run, ordered by the time of the run, newest first. A call that was rerun three times SHALL have three cards. Each card SHALL show: the client's name when the call has a client, the date of the call, the original model, the model of the run, the turn when the call stores more than one turn, the date of the run, and the run's judgment — the verdict with its reason, or "not judged yet". The three states SHALL be told apart by color as well as by text. A click on a card SHALL open that run at `#/compare/<callId>/<runId>`. The list SHALL show the 50 newest cards and a "load more" button for the next ones. With no call loaded the list SHALL be under the link field and the summary; with a call loaded it SHALL stay on the screen, under the two answers, and the card of the shown run SHALL be marked. A new successful rerun SHALL be added to the list as its first card. When no run was saved yet, the list SHALL be left out.

#### Scenario: Finding an old comparison
- **WHEN** an admin opens `#/compare` after saving runs on three calls
- **THEN** three cards are shown, the newest run first, each with its judgment or "not judged yet", and a click on a card opens that run beside its original

#### Scenario: One call, two models
- **WHEN** one call was rerun on `claude-opus-5-5` and on `claude-haiku-5-5`, and only the `claude-haiku-5-5` run is judged, as "equal enough"
- **THEN** the list has two cards for that call: the `claude-haiku-5-5` card shows "equal enough" with its reason, and the `claude-opus-5-5` card shows "not judged yet"

#### Scenario: The list stays with a loaded call
- **WHEN** the admin has a call loaded
- **THEN** the list is shown under the two answers, and the card of the run shown above is marked

#### Scenario: Nothing saved yet
- **WHEN** an admin opens `#/compare` on a deployment with no saved run
- **THEN** the screen shows the link field and the load button, no summary and no list

### Requirement: The screen shows a summary of the judgments
Under the link field the screen SHALL show a summary with one card per pair of original model and rerun model that has at least one saved run. Each card SHALL name the two models and say: how many of the pair's judged runs are "equal enough" out of all its judged runs, and how many of its runs are not judged yet. The part about runs not judged yet SHALL be left out when there are none; a pair with no judged run SHALL say only how many runs wait for a judgment. The counts SHALL cover every saved run, also the ones the list has not loaded yet. The summary SHALL be shown with and without a loaded call, and SHALL be left out when no run was saved. After a new successful rerun the summary SHALL count it.

#### Scenario: One pair, partly judged
- **WHEN** 12 runs of `claude-sonnet-5-5` calls on `claude-haiku-5-5` are saved, 10 are judged, and 7 of the 10 are "equal enough"
- **THEN** the summary card of that pair says 7 of 10 are equal enough and 2 are not judged yet

#### Scenario: Two pairs
- **WHEN** runs are saved on `claude-haiku-5-5` and on `claude-opus-5-5` for `claude-sonnet-5-5` calls
- **THEN** the summary shows two cards, one per rerun model, each with its own counts

#### Scenario: Nothing judged yet
- **WHEN** a pair has 4 saved runs and no judgment
- **THEN** its card says that 4 runs are not judged yet and gives no "equal enough" count

#### Scenario: More runs than the list shows
- **WHEN** 80 runs of one pair are saved and the list shows the 50 newest
- **THEN** the summary counts all 80 runs

### Requirement: Every written judgment is recorded in the audit trail
Each judgment that was written SHALL add one judgment event to the audit trail, naming the admin whose session wrote it, the call, the run, the turn, both models and the verdict. A refused request SHALL add no judgment event; the general record that the audit trail keeps of every changing admin request still notes it. The judgment event SHALL NOT appear in the client's conversation trace.

#### Scenario: Audit event of a judgment
- **WHEN** an admin session writes the verdict "equal enough" for a run of a call on `claude-haiku-5-5`
- **THEN** the audit screen lists one judgment event with the admin, the call id, the run id, the turn, both models and the verdict, and the client's trace shows no new step

#### Scenario: Refused request
- **WHEN** the judgment route refuses a request with an unknown verdict
- **THEN** no judgment event is added
