## MODIFIED Requirements

### Requirement: An admin-only model comparison tab
The admin dashboard SHALL have one top-level tab for testing models, labeled "model testing" (Hebrew UI: "בדיקת מודלים"), routed at `#/compare`, placed right after the "LLM calls" tab. The tab SHALL NOT give a verdict about two answers together: every answer is graded on its own, as the `model-comparison-checks` capability defines. A loaded call SHALL have its own address `#/compare/<callId>`, and a saved run SHALL have its own address `#/compare/<callId>/<runId>`, so a refresh, the back button and a pasted address open the same call and the same run. The address of a run SHALL open its call on the run's turn with that run shown; a run id that is not a saved run of that call SHALL open the call as `#/compare/<callId>` does. The screen and its routes SHALL be available to admins only: an accountant's session, a staff viewer's session and the monday embed SHALL have no tab and SHALL get an authorization error from the routes. The screen's own text SHALL be Hebrew and read right to left; model names, tool names, the model's answers, and the note and the quoted text of a check SHALL be shown as they are.

#### Scenario: Admin opens the tab
- **WHEN** an admin opens `#/compare`
- **THEN** the model testing screen is shown with its tab highlighted, with an empty link field, no call loaded, and under the field the score card of every model and the list of the answers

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

### Requirement: The tab has a main screen and an inner screen
The tab SHALL have three screens: the main screen, the inner screen of one call, and the checks screen of one model, which the `model-comparison-checks` capability defines. The main screen, at `#/compare`, SHALL show the link field, the load button, the score cards of the models and the list of the answers, and nothing of one call. The inner screen, at `#/compare/<callId>` and `#/compare/<callId>/<runId>`, SHALL show one call only: a link back to the main screen, a head that names the call, the turn picker of a call of several turns, and the original answer and the rerun side by side, each with its own grade and its own check results, with the model picker, the run button and the saved-run buttons. The inner screen SHALL NOT show a verdict about the two answers together, the link field, the score cards or the list. The tab SHALL stay highlighted on all three screens. The inner screen SHALL open scrolled to its top. The head SHALL name the client when the call has one, the original model, and, when a run is shown, the model of the run. The link back SHALL open `#/compare`. An address of a call that is not in this database SHALL show on the inner screen that the call is not in this environment, with the link back.

#### Scenario: Main screen
- **WHEN** an admin opens `#/compare` with saved runs
- **THEN** the screen shows the link field, the score cards and the list, and no answer of any call

#### Scenario: A card opens the inner screen
- **WHEN** the admin clicks the card of a rerun's answer in the list
- **THEN** the address becomes `#/compare/<callId>/<runId>` of that run, and the screen shows the link back, the head and the two answers, each with its own grade, with no link field, no score card and no list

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

## ADDED Requirements

### Requirement: The main screen lists every answer with its grade
The main screen SHALL show a list with one card per answer of the test set: the answer of every saved run, and the original answer of every turn that has a saved run, once per turn. The cards SHALL be ordered by the time the answer was given (the time of the run, or the time of the call for an original answer), newest first. Each card SHALL show one model only — the model that gave the answer — and: the client's name when the call has a client, the date of the call, whether the answer is the original answer or a rerun, the turn when the call stores more than one turn, for a rerun the date of the run and its number when its call's turn has more than one saved run on that model, and the answer's grade. A failed answer's card SHALL also name the checks it failed. The grade SHALL be told by color as well as by text, on the grade mark and on the edge of the card. A click on a card SHALL open the inner screen of that answer's call on that answer's turn: at the run's address for a rerun, and at the address of the newest run of the turn for an original answer. The list SHALL show the 50 newest cards and a "load more" button for the next ones. The list SHALL be read again every time the main screen opens. The list SHALL NOT be shown on the inner screen. When no run was saved yet, the list SHALL be left out.

#### Scenario: One rerun, two cards
- **WHEN** turn 1 of a `claude-sonnet-5-5` call was rerun once on `claude-haiku-5-5`
- **THEN** the list has two cards: the `claude-haiku-5-5` rerun's answer and the `claude-sonnet-5-5` original answer, each with its own grade

#### Scenario: Three reruns of one turn
- **WHEN** one turn was rerun three times
- **THEN** the list has four cards for that turn: the three reruns' answers and the original answer once

#### Scenario: A failed answer
- **WHEN** a rerun's answer failed `grounded` and `one_request`
- **THEN** its card has a red edge, says that it failed two checks, and names the two checks

#### Scenario: An answer that waits
- **WHEN** an answer has no check result of the current list version
- **THEN** its card has an amber edge and says that it waits for a check

#### Scenario: Opening an original answer
- **WHEN** the admin clicks the card of the original answer of turn 2 of a call
- **THEN** the inner screen of that call opens on turn 2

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

## REMOVED Requirements

### Requirement: A saved run can carry one judgment
**Reason**: A verdict "equal enough / not equal" compares two answers. The planner may choose a direction, so two good answers are often "not equal", and the mark confuses. Every answer is graded on its own instead.
**Migration**: The four judgment columns of `llm_call_reruns` stay in the database with the verdicts that were written; nothing reads or shows them. The grade of an answer (capability `model-comparison-checks`) takes their place.

### Requirement: A judgment is written through an admin route, not by the app
**Reason**: No judgment is written any more.
**Migration**: The judgment route and the "runs that wait for a judgment" filter are removed. A Claude Code session writes the rule checks of an answer through the route of the `model-comparison-checks` capability.

### Requirement: The shown run's judgment is shown with the comparison
**Reason**: The inner screen shows no verdict about two answers.
**Migration**: Each answer on the inner screen shows its own grade and its own check results.

### Requirement: The screen shows a summary of the judgments
**Reason**: The summary counted "equal enough" per pair of models. The tab scores each model on its own.
**Migration**: The main screen shows one score card per model (capability `model-comparison-checks`, "The main screen shows a score card per model").

### Requirement: Every written judgment is recorded in the audit trail
**Reason**: No judgment is written any more.
**Migration**: The judgment events that were recorded stay in the audit trail. Every written check result records its own event.

### Requirement: The three judgment states have fixed colors
**Reason**: The three states of a judgment are gone.
**Migration**: The three grades of an answer have fixed colors (capability `model-comparison-checks`, "Every answer has a grade").

### Requirement: The main screen lists every saved comparison with its judgment
**Reason**: A card per saved run with a verdict about two answers is a head-to-head comparison.
**Migration**: "The main screen lists every answer with its grade": one card per answer, with one model and its own grade.

### Requirement: The saved runs of a call are shown with it
**Reason**: Its buttons carried the judgment mark.
**Migration**: "The saved runs of a turn are shown with their grades": the same buttons, with the grade of the run's answer as the mark.
