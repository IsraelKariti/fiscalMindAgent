## ADDED Requirements

### Requirement: The main screen lists every call with the grades of its answers
The main screen SHALL show a list with one card per planner call that has at least one saved run. A call SHALL appear once, however many models answered it and however many of its turns were rerun. The cards SHALL be ordered by the time of the call's newest saved run, newest first. Each card SHALL show: the client's name when the call has a client, the date of the call, and the first words of the call's original answer — the text of the first message that answer sends to the client, or, when it sends none, the first text it wrote, or, when it wrote none, the name of the first tool it called — cut to one short line. Under that, the card SHALL list the answers of the call that are in the test set, one line per answer: for every turn that has a saved run, the original answer of the turn and then the saved runs of the turn, oldest first. Each line SHALL show one model — the model that gave the answer — whether the answer is the original answer or a rerun, the turn when the call stores more than one turn, the run's number when its turn has more than one saved run on that model, and the answer's grade, told by text and by color; the line of a failed answer SHALL also name the checks it failed. The card SHALL NOT carry one grade for the whole call. A click on the top of a card SHALL open the inner screen of that call on its newest saved run. A click on a line SHALL open the inner screen of that call on that answer's turn: at the run's address for a rerun, and at the address of the newest run of the turn for an original answer. The list SHALL show the 50 newest calls and a "load more" button for the next ones. The list SHALL be read again every time the main screen opens. The list SHALL NOT be shown on the inner screen. When no run was saved yet, the list SHALL be left out.

#### Scenario: One rerun, one card
- **WHEN** turn 1 of a `claude-sonnet-5-5` call was rerun once on `claude-haiku-5-5`
- **THEN** the list has one card for that call, with two lines: the `claude-sonnet-5-5` original answer and the `claude-haiku-5-5` rerun, each with its own grade

#### Scenario: The same call on two models
- **WHEN** one turn of a call was rerun on `claude-haiku-5-5` and on `claude-opus-5-5`
- **THEN** the list has one card for that call, with three lines: the original answer and the two reruns

#### Scenario: Three reruns of one turn on one model
- **WHEN** one turn was rerun three times on the same model
- **THEN** the call's card has four lines, and the three reruns are numbered 1 to 3 of 3

#### Scenario: The first words of the call
- **WHEN** the original answer of a call sends the client a message that starts with a greeting and good news about two documents
- **THEN** the card shows the start of that message under the client's name

#### Scenario: A call that sends no message
- **WHEN** the original answer of a call only calls a tool and writes no text
- **THEN** the card shows the name of that tool in place of the first words

#### Scenario: A failed answer
- **WHEN** a rerun's answer failed `grounded` and `one_request`
- **THEN** its line has a red grade that says it failed two checks, and names the two checks

#### Scenario: An answer that waits
- **WHEN** an answer has no check result of the current list version
- **THEN** its line has an amber grade that says it waits for a check

#### Scenario: Opening an answer
- **WHEN** the admin clicks the line of the original answer of turn 2 of a call
- **THEN** the inner screen of that call opens on turn 2

#### Scenario: Opening a call
- **WHEN** the admin clicks the top of a call's card
- **THEN** the inner screen of that call opens on its newest saved run

#### Scenario: Nothing saved yet
- **WHEN** an admin opens `#/compare` on a deployment with no saved run
- **THEN** the screen shows the link field and the load button, no score card and no list

## REMOVED Requirements

### Requirement: The main screen lists every answer with its grade
**Reason**: one card per answer showed the same call as several cards, and a card did not say which call it was.
**Migration**: the requirement "The main screen lists every call with the grades of its answers": one card per call, with one line per answer and its grade.

## MODIFIED Requirements

### Requirement: The tab has a main screen and an inner screen
The tab SHALL have three screens: the main screen, the inner screen of one call, and the checks screen of one model, which the `model-comparison-checks` capability defines. The main screen, at `#/compare`, SHALL show the link field, the load button, the score cards of the models and the list of the calls, and nothing of one call. The inner screen, at `#/compare/<callId>` and `#/compare/<callId>/<runId>`, SHALL show one call only: a link back to the main screen, a head that names the call, the turn picker of a call of several turns, and the original answer and the rerun side by side, each with its own grade and its own check results, with the model picker, the run button and the saved-run buttons. The inner screen SHALL NOT show a verdict about the two answers together, the link field, the score cards or the list. The tab SHALL stay highlighted on all three screens. The inner screen SHALL open scrolled to its top. The head SHALL name the client when the call has one, the original model, and, when a run is shown, the model of the run. The link back SHALL open `#/compare`. An address of a call that is not in this database SHALL show on the inner screen that the call is not in this environment, with the link back.

#### Scenario: Main screen
- **WHEN** an admin opens `#/compare` with saved runs
- **THEN** the screen shows the link field, the score cards and the list, and no answer of any call

#### Scenario: A card opens the inner screen
- **WHEN** the admin clicks the line of a rerun's answer on a call's card in the list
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
