## MODIFIED Requirements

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
