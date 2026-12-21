## MODIFIED Requirements

### Requirement: The tab has a main screen and an inner screen
The tab SHALL have three screens: the main screen, the inner screen of one call, and the checks screen of one model pair, which the `model-comparison-checks` capability defines. The main screen, at `#/compare`, SHALL show the link field, the load button, the summary of the judgments and the list of saved comparisons, and nothing of one call. The inner screen, at `#/compare/<callId>` and `#/compare/<callId>/<runId>`, SHALL show one call only: a link back to the main screen, a head that names the comparison, the turn picker of a call of several turns, the judgment of the shown run, the rule checks of the shown comparison, and the original answer and the rerun side by side with the model picker, the run button and the saved-run buttons. The inner screen SHALL NOT show the link field, the summary or the list. The tab SHALL stay highlighted on all three screens. The inner screen SHALL open scrolled to its top. The head SHALL name the client when the call has one, the original model, and, when a run is shown, the model of the run. The link back SHALL open `#/compare`. An address of a call that is not in this database SHALL show on the inner screen that the call is not in this environment, with the link back.

#### Scenario: Main screen
- **WHEN** an admin opens `#/compare` with saved runs
- **THEN** the screen shows the link field, the summary and the list, and no answer of any call

#### Scenario: A card opens the inner screen
- **WHEN** the admin clicks the card of a comparison in the list
- **THEN** the address becomes `#/compare/<callId>/<runId>` of that comparison, and the screen shows the link back, the head, the judgment, the rule checks and the two answers of that comparison, with no link field, no summary and no list

#### Scenario: Back to the list
- **WHEN** the admin clicks the link back on the inner screen
- **THEN** the address becomes `#/compare` and the main screen is shown, with the judgments as they are now

#### Scenario: A call with no saved run
- **WHEN** the admin opens `#/compare/<callId>` of a planner call that has no saved run
- **THEN** the inner screen shows the link back, the original answer on the left, the model picker and the run button on the right, no judgment place and no rule checks

#### Scenario: A comparison link opened in a new tab
- **WHEN** an admin pastes `#/compare/<callId>/<runId>` of a saved run into the browser's address bar
- **THEN** the inner screen of that comparison opens, with that run shown

#### Scenario: A call of another environment
- **WHEN** an admin opens `#/compare/<callId>` of a call that is not in this database
- **THEN** the inner screen says that the call is not in this environment and shows the link back

#### Scenario: The checks screen is a screen of the tab
- **WHEN** an admin opens `#/compare/checks/claude-sonnet-5-5/claude-haiku-5-5`
- **THEN** the checks screen of that pair is shown with the tab highlighted, and it is not read as the address of a call

### Requirement: The screen shows a summary of the judgments
Under the link field the main screen SHALL show a summary with one card per pair of original model and rerun model that has at least one saved run. Each card SHALL name the two models and say: how many of the pair's judged runs are "equal enough" out of all its judged runs, and how many of its runs are not judged yet. The part about runs not judged yet SHALL be left out when there are none; a pair with no judged run SHALL say only how many runs wait for a judgment. Each card SHALL also have a rule checks line, as the `model-comparison-checks` capability counts it: for each of the two models, in how many of its checked answers it failed at least one check, and how many of the pair's runs are not checked; a pair with no checked run SHALL say only how many runs are not checked. The card SHALL have a link that opens the checks screen of the pair. The counts SHALL cover every saved run, also the ones the list has not loaded yet, and every numbered run of one call counts as one run. The summary SHALL be read again every time the main screen opens. It SHALL NOT be shown on the inner screen, and SHALL be left out when no run was saved.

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

#### Scenario: Not on the inner screen
- **WHEN** the admin opens a comparison
- **THEN** the inner screen shows no summary

#### Scenario: Rule checks line of a pair
- **WHEN** 40 runs of a pair on 40 turns are checked, the rerun model failed at least one check in 14 answers and the original model in 3, and 5 more runs of the pair are not checked
- **THEN** the pair's card says 14 of 40 for the rerun model, 3 of 40 for the original model, and that 5 runs are not checked, with the link to the checks screen

#### Scenario: A pair that was never checked
- **WHEN** a pair has 4 saved runs and none is checked
- **THEN** its card says that 4 runs are not checked and gives no failure count
