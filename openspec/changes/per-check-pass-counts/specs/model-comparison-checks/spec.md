## MODIFIED Requirements

### Requirement: A model is scored over all its judged answers
For each model that gave at least one answer of the test set, the app SHALL give a score over that model's judged answers: the answers with a result of the current list version. An answer belongs to the model that gave it: a saved run's answer to the model of the run, and an original answer to the model of its call. The score SHALL say how many of the model's judged answers passed every check, out of all its judged answers, and how many of its answers wait for a check. For each check the app SHALL give, per model: how many of the model's answers passed the check, out of its answers where the check passed or failed. Answers where the check does not apply or is not decided SHALL NOT be counted in that check. For each judge check the app SHALL give, per model, how many reviewed results the admin marked right, out of the results the admin reviewed. A model's score SHALL NOT depend on which other model its answers were rerun against or from.

#### Scenario: Score of a model
- **WHEN** 40 answers of `claude-haiku-5-5` are judged and 26 of them failed no check
- **THEN** the score of `claude-haiku-5-5` reads 26 of 40

#### Scenario: Answers from both sides
- **WHEN** `claude-sonnet-5-5` gave 30 judged original answers and 5 judged rerun answers
- **THEN** the score of `claude-sonnet-5-5` counts 35 answers

#### Scenario: One check of a model
- **WHEN** `grounded` failed in 6 of the 40 judged answers of `claude-haiku-5-5` and applied to all of them
- **THEN** the `grounded` check of `claude-haiku-5-5` reads that 34 of 40 passed

#### Scenario: A check that does not apply
- **WHEN** `reports_file_results` does not apply to 25 of a model's 40 judged answers and fails in 3 of the other 15
- **THEN** that check reads that 12 of 15 passed for the model

#### Scenario: Agreement
- **WHEN** the admin reviewed 30 `grounded` results of a model's answers and marked 27 as right
- **THEN** the model's `grounded` check reads that the admin agreed with 27 of 30 reviewed results

#### Scenario: An older list version
- **WHEN** an answer's only result was written under an older list version
- **THEN** the answer is not counted in the score and is counted as waiting

### Requirement: The main screen shows a score card per model
Under the link field the main screen SHALL show one card per model that gave at least one answer of the test set. Each card SHALL name one model and say: how many of its judged answers passed every check out of all its judged answers, with the same figure in percent, and how many of its answers wait for a check. Under that, each card SHALL list the checks in the order of the list, one row per check that was decided for at least one answer of the model: the check's Hebrew name and how many of the model's answers passed it out of the answers it was decided for. A row SHALL be green when every one of those answers passed and red when at least one failed. A click on a row SHALL open the checks screen of that model with that check open. The part about waiting answers SHALL be left out when there are none; a model with no judged answer SHALL say only how many of its answers wait, and SHALL list no check. The card SHALL have a link that opens the checks screen of that model. A card SHALL NOT name a second model. The counts SHALL cover every answer, also the ones the list has not loaded yet. The cards SHALL be read again every time the main screen opens. They SHALL NOT be shown on the inner screen, and SHALL be left out when no run was saved.

#### Scenario: Two models
- **WHEN** runs of `claude-sonnet-5-5` calls on `claude-haiku-5-5` are saved and judged
- **THEN** the main screen shows two cards, one for `claude-haiku-5-5` and one for `claude-sonnet-5-5`, each with its own score

#### Scenario: Score and waiting answers
- **WHEN** a model has 40 judged answers of which 26 passed every check, and 5 more answers that wait
- **THEN** its card says 26 of 40, 65%, and that 5 answers wait for a check

#### Scenario: Nothing judged yet
- **WHEN** a model has 4 answers and none is judged
- **THEN** its card says that 4 answers wait for a check and gives no score

#### Scenario: Not on the inner screen
- **WHEN** the admin opens a call
- **THEN** the inner screen shows no score card

#### Scenario: The checks of a model on its card
- **WHEN** a model has 10 judged answers, `grounded` failed in 1 of them, and every other check failed in none
- **THEN** its card says 9 of 10 answers passed every check, the row of `grounded` says 9 of 10 in red, and the rows of the other checks are green

#### Scenario: A check that applied to some answers only
- **WHEN** `reports_file_results` does not apply to 7 of a model's 10 judged answers and passed in the other 3
- **THEN** the row of that check says 3 of 3

#### Scenario: From a check's row to its failed answers
- **WHEN** the admin clicks the row of `grounded` on the card of `claude-haiku-5-5`
- **THEN** the address becomes `#/compare/checks/claude-haiku-5-5/grounded` and the checks screen shows the `grounded` card open

### Requirement: The checks screen of a model
The tab SHALL have a checks screen per model, at `#/compare/checks/<model>`, opened from the model's score card on the main screen. It SHALL show a link back to the main screen, the model, its score, the version of the list, the names of the judges that wrote the counted results, how many of the model's answers wait, and one card per check in the order of the list. When answers wait, the screen SHALL say that a Claude Code session judges them and SHALL have a control that copies a one-line request with the address of this screen, to paste into a session; the control SHALL only copy text. A check card SHALL show the check's Hebrew name, its question, its kind (code or judge), and how many of the model's answers passed it out of the answers it was decided for, in green when all of them passed and in red when at least one failed; a judge check's card SHALL also show the agreement with the admin when at least one result was reviewed. A check that was decided for no answer of the model SHALL be left out. A click on the top of a check card SHALL open, inside the card, the model's answers that failed that check, each as a card with the client's name, the date of the call, whether it is the original answer or a rerun, the turn when the call stores more than one, the run number when there is one, and the note of the failure; a click on such a card SHALL open the inner screen of that answer's call on that answer's turn. The open check SHALL be part of the address (`#/compare/checks/<model>/<checkKey>`), so a refresh and the back button return to it. The screen SHALL name no second model. The screen SHALL be read again every time it opens. Its own text SHALL be Hebrew and read right to left; model names, check keys, and quoted text SHALL be shown as they are. The tab SHALL stay highlighted on this screen. The project instructions for Claude Code sessions SHALL say what to do with a pasted address of a checks screen: judge the answers of that model that wait.

#### Scenario: Opening the checks screen
- **WHEN** the admin clicks the link of the `claude-haiku-5-5` score card on the main screen
- **THEN** the address becomes `#/compare/checks/claude-haiku-5-5` and the screen shows one card per check with that model's counts

#### Scenario: Opening the failures of a check
- **WHEN** the admin clicks the top of the `grounded` card
- **THEN** the address ends in `/grounded`, the card lists the model's answers that failed `grounded` with the note of each, and a click on one opens the inner screen of that answer's call

#### Scenario: Back from an answer
- **WHEN** the admin opened an answer from the `grounded` card and presses the browser's back button
- **THEN** the checks screen is shown again with the `grounded` card open

#### Scenario: A model with no judged answer
- **WHEN** the admin opens the checks screen of a model whose answers were never checked
- **THEN** the screen says how many answers wait for a Claude Code session, shows the copy control, and shows no check card

#### Scenario: Handing the work to a session
- **WHEN** the admin clicks the copy control and pastes the text into a Claude Code session
- **THEN** the session finds the waiting answers of that model, judges them, and writes their results, and the next load of the screen counts them

### Requirement: The check results can be read through admin routes
The admin route that returns one saved run by its id SHALL also return the saved check results of the run's answer and of the original answer of its turn, each with the list version, the name of the judge and, per check, the key, the result, the note, the quoted text and the admin's review; an answer with no result of the current version SHALL be returned as not checked. The route that returns the saved runs of a call SHALL give each run the grade of its answer. One admin route SHALL return the score of every model, with the model's counts per check; one SHALL return the answers of the test set with their grades, newest first, in pages; one SHALL return the counts per check of one model; and one SHALL return the answers of one model that failed one check. These routes SHALL name one model per answer, SHALL give no verdict about two answers, and SHALL change nothing.

#### Scenario: Reading a checked run
- **WHEN** an admin session requests a saved run whose two answers are checked
- **THEN** the answer holds the run, the original answer, and the check results of both answers

#### Scenario: Reading a run that is not checked
- **WHEN** an admin session requests a run that was never checked
- **THEN** the answer holds the run and the original answer, and says that neither answer is checked

#### Scenario: The scores of the models
- **WHEN** an admin session requests the scores
- **THEN** the route returns one entry per model with its judged answers, how many of them passed every check, how many answers wait, and per check how many of the model's answers passed it out of the answers it was decided for
