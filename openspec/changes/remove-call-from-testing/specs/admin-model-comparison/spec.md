## ADDED Requirements

### Requirement: An admin can remove a call from the test set
An admin SHALL be able to remove one call from the test set. Removing SHALL delete every saved run of that call — all its turns and all models — together with the saved check results of those runs, and SHALL delete nothing else: the call itself, its stored request and its original answer SHALL stay, and the saved check results of its original answers SHALL be kept. After the removal the call SHALL NOT appear in the list of the main screen, its answers SHALL NOT count in any model's score or waiting list, and the call SHALL still be loadable by its link and rerunnable. The removal SHALL go through one admin-only route that answers how many runs it deleted, and SHALL be recorded in the audit trail with the admin, the call and the number of deleted runs. A saved run SHALL NOT be deletable alone. The inner screen of a call that has at least one saved run SHALL show a "remove from testing" button; the button SHALL open an in-app confirmation — not a browser dialog — that says how many saved runs will be deleted and that this cannot be undone, and only its confirm button SHALL remove. After a removal the screen SHALL return to the main screen. A call with no saved run SHALL show no such button.

#### Scenario: Removing a call
- **WHEN** an admin confirms the removal of a call that has two saved runs on `claude-haiku-5-5`
- **THEN** both runs and their check results are deleted, the main screen opens, and its list no longer has that call

#### Scenario: The scores after a removal
- **WHEN** a call whose original answer is by `claude-opus-5` and whose only run is on `claude-haiku-5-5` is removed, and no other answer of `claude-opus-5` is in the test set
- **THEN** `claude-haiku-5-5` has one answer fewer, and `claude-opus-5` has no score card

#### Scenario: The call stays
- **WHEN** a call was removed from the test set
- **THEN** opening `#/compare/<callId>` shows the call with its original answer, the model picker and the run button, and no saved run

#### Scenario: The original answer's result is kept
- **WHEN** a call whose original answer of turn 1 was judged is removed and later turn 1 is rerun again
- **THEN** the original answer of turn 1 shows its earlier check results again

#### Scenario: Cancelling
- **WHEN** the admin opens the confirmation and closes it without confirming
- **THEN** nothing is deleted

#### Scenario: Not an admin
- **WHEN** a signed-in user who is not an admin calls the removal route
- **THEN** the route refuses and nothing is deleted

#### Scenario: A call with no saved run
- **WHEN** the removal route is called for a call that has no saved run
- **THEN** it answers that it deleted 0 runs and records nothing
