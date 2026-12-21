## MODIFIED Requirements

### Requirement: The inner screen shows each answer's check results with that answer
On the inner screen, each of the two halves SHALL show the grade and the check results of its own answer, and of no other answer: the left half those of the original answer of the chosen turn, the right half those of the shown run. The grade SHALL be shown in the head of the half, beside the model. Under the answer, each half SHALL show: one card for every check that failed, was not decided or carries the admin's mark in EITHER of the two answers, with the check's Hebrew name, this answer's own result, its note and its quoted text; one line that names the other checks; and the name of the judge and when the result was written. Both halves SHALL therefore show cards for the same checks, in the order of the list. One control SHALL turn every check into a card in both halves at once. A result SHALL be told by text and by color: green for passed, red for failed, grey for does not apply and for not decided. A judge check's passed or failed result SHALL carry the controls of the admin's review. An answer with no result SHALL say that it waits for a Claude Code session, and SHALL offer no control that runs a check. A result of an older list version SHALL be shown as out of date. While the chosen turn has no saved run, neither half SHALL show a grade or check results. No part of the screen SHALL put the results of the two answers into one card or one verdict. The two answers SHALL still start on the same line, and the two check parts SHALL start on the same line. Inside the check parts, the two cards of one check SHALL start on the same line, and the next check SHALL start under the taller of the two, in both halves; the line of the judge and the line of the other checks SHALL each start on the same line too. A half whose answer has no result SHALL keep its place free beside the cards of the other half. A window too narrow for two halves SHALL stack them, each with the same cards.

#### Scenario: An answer that is not checked
- **WHEN** the admin opens a run that was never checked
- **THEN** the right half says that the answer waits for a Claude Code session, and offers no control that runs a check

#### Scenario: One answer failed, the other passed
- **WHEN** the rerun's answer failed `grounded` and the original answer failed nothing
- **THEN** the right half shows a red grade and one card for `grounded` with its note and its quoted text, the left half shows a green grade and its own card for `grounded` with the result passed, the two cards start on the same line, and no card holds results of both answers

#### Scenario: Results written while the admin reads
- **WHEN** a session writes the results of the shown run and the admin opens the call again
- **THEN** the right half shows the new results

#### Scenario: No run to show
- **WHEN** the chosen turn has no saved run
- **THEN** neither half shows a grade or check results: an original answer is in the test set only when its turn has a saved run

#### Scenario: A long note on one side
- **WHEN** every check is shown as a card and the note of `grounded` is three lines long on the right and one line long on the left
- **THEN** the two cards of `grounded` start on the same line, and the two cards of the next check start on the same line under the right card

#### Scenario: Show all checks
- **WHEN** the admin uses the control that shows all checks
- **THEN** both halves show one card for every check of the list, in the same order

#### Scenario: One answer waits
- **WHEN** the original answer has results and the shown run has none
- **THEN** the left half shows its cards, and the right half says that the answer waits for a Claude Code session and shows no card

