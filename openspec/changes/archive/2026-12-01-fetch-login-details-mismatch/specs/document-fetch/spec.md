## ADDED Requirements

### Requirement: A login the site refuses for mismatched details ends with its own reason
When a fetch site answers the login with its message that the identification details do not match its records, the system SHALL end the session as failed with the distinct reason "details mismatch", not as a generic login failure. The session's stored error text and the trace's fetch-failure step SHALL both name that reason. The system SHALL recognise the message on Altshuler Shaham (the dialog "אין התאמה בנתונים" shown on the login page after the details are submitted). A login that fails for any other cause (the page does not load, the code page never appears and no such message is shown, another dialog) SHALL stay a generic login failure.

#### Scenario: Altshuler Shaham refuses the details
- **WHEN** the Altshuler Shaham login submits the client's ID number and phone number and the site shows the dialog "אופס! אין התאמה בנתונים"
- **THEN** the session ends as failed with the "details mismatch" reason, and the fetch-failure step in the trace names that reason

#### Scenario: The code page never appears and no message is shown
- **WHEN** the Altshuler Shaham login submits the details and the site shows neither the code page nor the mismatch dialog within the wait time
- **THEN** the session ends as a generic login failure, as before

#### Scenario: Another dialog is shown
- **WHEN** the Altshuler Shaham login submits the details and the site shows a dialog with a different text
- **THEN** the session ends as a generic login failure, and the stored error text includes the dialog's text

### Requirement: The client is told the site did not recognise the details
When a session ends with the "details mismatch" reason, the system SHALL send the client a WhatsApp message that says the site did not recognise the ID number together with this phone number and that no code was sent. The system SHALL NOT send the generic "could not connect, we can try again later" message for this outcome.

#### Scenario: Message after a refused login
- **WHEN** an Altshuler Shaham session ends with the "details mismatch" reason
- **THEN** the client receives a message saying that the Altshuler Shaham site did not recognise the ID number together with this phone number and no code was sent, and does not receive "we can try again later"

### Requirement: The planner knows the site refused the details
While a provider's most recent session is a failed session with the "details mismatch" reason, the planner's fetch section SHALL show a dedicated state for that provider. The state's guidance SHALL tell the agent that the site does not know this ID number with this phone number, that a new attempt with the same details ends the same way, that it should ask the client whether they have an account at that company and whether the company has another phone number for them, and that when the company has another number the client should send the document themselves.

#### Scenario: Planner run after a refused login
- **WHEN** the planner runs after an Altshuler Shaham session ended with the "details mismatch" reason
- **THEN** the fetch section shows the dedicated state for Altshuler Shaham with that guidance, not the generic "a previous attempt failed, you may try again" guidance

#### Scenario: A generic failure keeps the generic guidance
- **WHEN** the planner runs after a session ended as a generic login failure
- **THEN** the fetch section shows the generic failed state

### Requirement: No direct new login after the site refused the details
While a provider is in the "details mismatch" state, the system SHALL NOT accept the planner's action that starts a login for that provider. The only fetch action the planner may take for that provider SHALL be recording the client's agreement, which opens a new attempt; the login may start only after that.

#### Scenario: The agent tries to start the same login again
- **WHEN** a provider is in the "details mismatch" state and the planner answers with the start-login action for it
- **THEN** the action is not offered to the planner and is refused if sent, and no login starts

#### Scenario: The client asks to try again
- **WHEN** a provider is in the "details mismatch" state and the client writes that they updated their phone number at the company and asks to try again
- **THEN** the planner may record the client's agreement, and a later run may start the login
