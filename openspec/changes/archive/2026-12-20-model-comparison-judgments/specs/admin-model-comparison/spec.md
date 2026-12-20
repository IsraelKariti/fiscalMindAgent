## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: The screen lists the calls that have saved runs
**Reason**: The list showed one card per call and only while no call was loaded. A judgment belongs to one run, so the list now has one card per saved run and stays on the screen with a loaded call.
**Migration**: Replaced by "The screen lists every saved comparison with its judgment". The list route returns runs instead of calls; only this screen reads it.
