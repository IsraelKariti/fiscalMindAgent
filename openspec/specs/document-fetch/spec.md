# document-fetch Specification

## Purpose

Governs when the agent may offer to fetch a client's documents from an external site (tax authority, Altshuler Shaham, Harel, Phoenix, Migdal, Meitav, Menora Mivtachim) on the client's behalf, and where the platform takes the client's login identity from for that fetch.

## Requirements

### Requirement: Fetch login identity falls back to the id stored on the client
For providers whose login needs only the client's national id, or the national id and phone (Altshuler Shaham, Harel, Phoenix, Migdal, Meitav, Menora Mivtachim), the platform SHALL resolve the national id in this order: the provider's own portal-credentials row, then the tax-authority portal-credentials row, then the id stored on the client at enrollment (`agent_fields.id_number`). Where the site asks for a phone, it SHALL be the client's WhatsApp number (Meitav takes it as a mobile prefix plus seven digits; Menora as one number in local form); Migdal asks for none and sends its code to the number it holds for the id. The client SHALL still need a WhatsApp number for every such provider, because the one-time code is relayed over WhatsApp. The same resolution SHALL be used both when deciding whether the fetch is available to offer and when the worker performs the login, so an offer the agent makes can always be carried out. The Israel Tax Authority provider is unchanged: its login also needs a user code, which exists only in a portal-credentials row.

#### Scenario: Capital-declaration client with an id from the CRM card is offered the fetch
- **WHEN** a client has no portal-credentials row, has `agent_fields.id_number` and a WhatsApp number, WhatsApp is allowed, and a pending required document names Altshuler, Harel, Phoenix, Migdal, Meitav or Menora
- **THEN** that provider's fetch is available, its block appears in the agent's prompt, and the agent may offer the fetch instead of asking for an upload

#### Scenario: Worker login uses the stored id
- **WHEN** the client agrees and the worker starts the login for such a client
- **THEN** the login is attempted with the stored id (and the client's WhatsApp number where the site asks for a phone), and the session does not fail with "no portal credentials on file"

#### Scenario: Credentials row wins over the stored id
- **WHEN** a client has both a portal-credentials row with an id and `agent_fields.id_number`
- **THEN** the id from the portal-credentials row is used

#### Scenario: No id anywhere keeps the fetch unavailable
- **WHEN** a client has no portal-credentials row and no `agent_fields.id_number`, or has no WhatsApp number
- **THEN** the provider is not available, no fetch block is added to the prompt, and the agent asks for the document as before

#### Scenario: Tax authority still needs a credentials row
- **WHEN** a client has `agent_fields.id_number` but no tax-authority portal-credentials row
- **THEN** the tax-authority fetch remains unavailable

### Requirement: Fetched files are exempt from content analysis
A file the platform fetches from an external site on the client's behalf SHALL be stored with the analysis status "not needed" from the moment it is saved. It SHALL never be visible with the status "pending". Such a file SHALL NOT be quarantined and SHALL NOT count as client-supplied evidence for any planner-proposed state change. The agent's transcript view of the file SHALL state that content analysis does not apply because the platform fetched the file itself and linked it to its document.

#### Scenario: Delivery of a fetched document
- **WHEN** a fetch session delivers one or more documents for a client
- **THEN** every saved file carries analysis status "not needed" and is linked to its target document as today

#### Scenario: Agent reads a fetched file
- **WHEN** the agent prompt lists a file with status "not needed"
- **THEN** the file's analysis line says content analysis is not applicable because the platform fetched the file and linked it, not that analysis is unavailable or pending

#### Scenario: Existing fetched files
- **WHEN** the backfill migration runs against a database holding fetched files still marked "pending"
- **THEN** those files are updated to "not needed" and files from other sources are left unchanged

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
