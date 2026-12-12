## ADDED Requirements

### Requirement: A file check result stays in the input until a message is delivered
Every planner run SHALL list, in the FILE CONTENT VERIFICATION RESULTS section of its input, every document whose stored file check finished after the agent's last delivered outbound message. When the agent has not delivered any message yet, the section SHALL list every document that has a stored file check. This SHALL hold for a file the planner tied in an earlier run and for a file a website download delivered, alike. Each line SHALL show the document, the checked file, and the outcome in the same form as today: approved (with the proven facts of a property paper), rejected with the reasons, or handed to the office with the reasons. The section SHALL say that the client has not heard these results yet and that the reply must report each of them.

The results SHALL be read from the stored check of each document, so they do not depend on which run made the check. A check whose outcome leaves no stored record (the check was skipped, or it ended with an error) SHALL be listed only in the run that directly follows it, as today. The section SHALL list at most the 10 most recent checks, oldest first. When there is no result to list, the section SHALL be absent, except in the run after a website download whose batch is empty, where it keeps its note as today.

A result SHALL leave the section when an outbound message of the agent is delivered after the check finished. A reply that was written and then thrown away, held for review, or not yet sent SHALL NOT remove a result. Inside one run, the result of a tie made in that run SHALL be told to the model in the tie's result text only; the section of that run's input is not rebuilt.

#### Scenario: The reply that reported a rejected file was thrown away
- **WHEN** the client sends a bank balance file at night, the planner ties it, the check rejects it, the reply is planned for the morning, and the client writes a new message before the morning
- **THEN** the planner run for the new message lists the rejected file with its reason in the FILE CONTENT VERIFICATION RESULTS section, and the reply reports the rejection together with the answer to the new message

#### Scenario: The reply was delivered
- **WHEN** the planner ties a file, the check approves it, and the reply of that run is delivered
- **THEN** the next planner run has no FILE CONTENT VERIFICATION RESULTS section

#### Scenario: Results of two runs wait together
- **WHEN** a file is rejected in one run whose reply is thrown away, and a second file is approved in the next run whose reply is also thrown away
- **THEN** the third run lists both files, the older check first

#### Scenario: A website download result survives a thrown away reply
- **WHEN** a website download delivers a document, the check approves it, and the client writes before the follow-up reply is sent
- **THEN** the run for the client's message still lists the approved document in the FILE CONTENT VERIFICATION RESULTS section

#### Scenario: A check older than the last delivered message
- **WHEN** a document was rejected before the agent's last delivered message and nothing was checked since
- **THEN** the run has no FILE CONTENT VERIFICATION RESULTS section, and the rejected file is shown only by the note on its row of the document list

#### Scenario: A held reply does not remove a result
- **WHEN** the reply that reports an approved file is held for the admin's review and the client writes again
- **THEN** the run for the new message lists the approved file in the FILE CONTENT VERIFICATION RESULTS section

#### Scenario: A check that could not run
- **WHEN** the check of a fetched file ended with an error and the follow-up reply is thrown away
- **THEN** the next run does not list that file in the FILE CONTENT VERIFICATION RESULTS section

## MODIFIED Requirements

### Requirement: One follow-up planning cycle per verification batch
A planner tie SHALL NOT start a follow-up planning cycle: the same run continues after the verdict. The follow-up cycle SHALL remain only for documents a website fetch delivered: after that batch is verified the system SHALL run exactly one planner run, whose prompt lists the batch's verdicts in the FILE CONTENT VERIFICATION RESULTS section. That run SHALL be an ordinary run: it may tie other files, and such ties are verified inside the run like any other.

#### Scenario: Three documents collected in one turn
- **WHEN** the planner ties three files in one run
- **THEN** three verifications run inside the run (as one batch when they share a turn), the model gets three verdicts, and the run ends with one draft

#### Scenario: Collecting answer whose ties are all refused
- **WHEN** the model's turn pairs one file with a document and the code refuses the pair
- **THEN** no verification runs, the call's result says why it was refused, and the same run goes on to its message

#### Scenario: Follow-up cycle cannot loop
- **WHEN** the planner run after a fetch-delivery batch ties another received file
- **THEN** that tie is verified inside the run and answered with its verdict, and no further planning cycle starts

#### Scenario: Fetch delivers two documents
- **WHEN** a fetch session delivers two documents for a client
- **THEN** both are verified, then exactly one planner run follows with both verdicts in its prompt

### Requirement: The follow-up cycle knows the verdicts of this turn
The model SHALL know the verdict of every document tied in the run from the tie's result text (the document, the file, the outcome, the failure reasons when rejected, and the key facts read when approved), and the verdict of every fetched document from the FILE CONTENT VERIFICATION RESULTS section of the prompt. In both cases the reply SHALL report a rejected file as rejected, with its reason, and SHALL NOT describe it as received, pending, or still being checked; a file whose check could not run SHALL be described as received and not yet verified.

#### Scenario: Two files of this turn are rejected
- **WHEN** a client sends two files in one turn, the model ties both and verification rejects both
- **THEN** the two results carry the reasons and the single reply names both documents as not accepted, gives the reasons, and asks for corrected documents

#### Scenario: One approved and one rejected
- **WHEN** the planner ties two files in one run, one is approved and one rejected
- **THEN** the single reply confirms the approved document and asks for a corrected version of the rejected one, with the reason

#### Scenario: Verification could not run
- **WHEN** the verification of a tied file was skipped or ended with an error
- **THEN** the tie's result says the file was received and not yet checked, and the reply treats it so, never as approved or rejected

#### Scenario: Empty batch
- **WHEN** the planner run after a fetch delivery has no verified document in its batch
- **THEN** the FILE CONTENT VERIFICATION RESULTS section says no file of that batch was verified, and the run ends with a message like any other
