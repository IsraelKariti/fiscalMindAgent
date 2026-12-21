## MODIFIED Requirements

### Requirement: The check results can be read through admin routes
The admin route that returns one saved run by its id SHALL also return the saved check results of the run's answer and of the original answer of its turn, each with the list version, the name of the judge and, per check, the key, the result, the note, the quoted text and the admin's review; an answer with no result of the current version SHALL be returned as not checked. The route that returns the saved runs of a call SHALL give each run the grade of its answer. One admin route SHALL return the score of every model, with the model's counts per check; one SHALL return the calls of the test set, newest first, in pages, each with the first words of its original answer and with its answers and their grades; one SHALL return the counts per check of one model; and one SHALL return the answers of one model that failed one check. These routes SHALL name one model per answer, SHALL give no verdict about two answers, and SHALL change nothing.

#### Scenario: Reading a checked run
- **WHEN** an admin session requests a saved run whose two answers are checked
- **THEN** the answer holds the run, the original answer, and the check results of both answers

#### Scenario: Reading a run that is not checked
- **WHEN** an admin session requests a run that was never checked
- **THEN** the answer holds the run and the original answer, and says that neither answer is checked

#### Scenario: The scores of the models
- **WHEN** an admin session requests the scores
- **THEN** the route returns one entry per model with its judged answers, how many of them passed every check, how many answers wait, and per check how many of the model's answers passed it out of the answers it was decided for

#### Scenario: The calls of the test set
- **WHEN** an admin session requests the calls and one call was rerun on two models
- **THEN** the route returns that call once, with the first words of its original answer and three answers: the original answer and the two reruns, each with its model and its grade
