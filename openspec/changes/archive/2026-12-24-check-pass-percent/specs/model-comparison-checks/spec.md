## MODIFIED Requirements

### Requirement: The main screen shows a score card per model
Under the link field the main screen SHALL show one card per model that gave at least one answer of the test set. Each card SHALL name one model and say: how many of its judged answers passed every check out of all its judged answers, with the same figure in percent, and how many of its answers wait for a check. Under that, each card SHALL list the checks in the order of the list, one row per check that was decided for at least one answer of the model: the check's Hebrew name, how many of the model's answers passed it out of the answers it was decided for, and the same figure in percent, rounded to a whole number. A row with at least one failed answer SHALL NOT say 100%: it says 99% when the rounding gives 100. Each row SHALL begin with a small picture that says who decides the check: one picture for a check that code computes and another for a check that a judge answers, each with its meaning as its accessible name. Pointing at a row, or reaching it with the keyboard, SHALL show a short explanation of the check in simple Hebrew: what the check looks at, and when it does not apply to an answer. The explanation SHALL be shown inside the page, not in a browser dialog. A row SHALL be green when every one of those answers passed and red when at least one failed. A click on a row SHALL open the checks screen of that model with that check open. The part about waiting answers SHALL be left out when there are none; a model with no judged answer SHALL say only how many of its answers wait, and SHALL list no check. The card SHALL have a link that opens the checks screen of that model. A card SHALL NOT name a second model. The counts SHALL cover every answer, also the ones the list has not loaded yet. The cards SHALL be read again every time the main screen opens. They SHALL NOT be shown on the inner screen, and SHALL be left out when no run was saved.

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

#### Scenario: The percent of a check
- **WHEN** `grounded` passed in 236 of the 259 answers of a model it was decided for
- **THEN** the row of `grounded` says 236 of 259 and 91%, in red

#### Scenario: A check that every answer passed
- **WHEN** `ids_known` passed in 97 of 97 answers
- **THEN** its row says 97 of 97 and 100%, in green

#### Scenario: One failure among many
- **WHEN** `answers_client` passed in 225 of 226 answers
- **THEN** its row says 225 of 226 and 99%, not 100%

#### Scenario: Code checks and judge checks look different
- **WHEN** a card lists `ids_known`, which code computes, and `grounded`, which a judge answers
- **THEN** the row of `ids_known` begins with the picture of a code check, and the row of `grounded` begins with the picture of a judge check

#### Scenario: The explanation of a check
- **WHEN** the admin points at the row of `ids_known`
- **THEN** a short Hebrew text appears next to the row and says that the check looks whether every document id and file id in the answer appears in what the model was given, and that it does not apply to an answer with no id

#### Scenario: The explanation with the keyboard
- **WHEN** the admin reaches a check row with the Tab key
- **THEN** the same explanation appears
