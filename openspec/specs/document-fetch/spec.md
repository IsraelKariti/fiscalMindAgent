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

### Requirement: A download is offered only for the client's own items
The planner's system instructions SHALL state that a website download logs in with the client's own ID number and phone number, and so brings only documents of the client's own accounts. They SHALL instruct the agent that a list item that belongs to the spouse is never offered for download, never gets the action that records the client's agreement, and never gets the action that starts a login. They SHALL instruct the agent to ask the client to send the spouse's document as a file instead. The agent SHALL judge who owns an item from the item's title and description in `REQUIRED DOCUMENTS` and from the client's own words in `SUBMITTED QUESTIONNAIRE` and in the conversation.

When one site holds a waiting document of the client and a waiting document of the spouse, the instructions SHALL tell the agent to offer and download only the client's documents, and to ask for the spouse's document as a file.

When an agreement was already recorded for a download that covers only items of the spouse, the instructions SHALL tell the agent to cancel that download and to ask for the file instead.

This requirement is a rule for the agent. The platform's code SHALL keep deciding which documents wait for download as before; it does not read the owner of an item.

#### Scenario: The only waiting item at a site belongs to the spouse
- **WHEN** the `WEBSITE DOWNLOADS` section shows the Altshuler Shaham pension as waiting for download, and the item behind it has the description "קרן פנסיה של בן הזוג"
- **THEN** the agent's message does not offer a download from Altshuler Shaham, the agent takes no download action, and the message asks the client to send the spouse's pension document

#### Scenario: The client and the spouse each have a waiting item at the same site
- **WHEN** the `WEBSITE DOWNLOADS` section shows the Harel study fund as waiting for download, with one item of the client and one item of the spouse behind it
- **THEN** the agent may offer the download for the client's study fund, and asks the client to send the spouse's study fund document as a file

#### Scenario: The client's own item is offered as before
- **WHEN** the `WEBSITE DOWNLOADS` section shows a waiting document whose item names no spouse and nothing in the questionnaire or the conversation gives it to the spouse
- **THEN** the agent may offer the download as before

#### Scenario: An agreement exists for a spouse-only download
- **WHEN** a site's state in `WEBSITE DOWNLOADS` is "the client agreed" and every waiting item of that site belongs to the spouse
- **THEN** the agent cancels the download, does not start the login, and asks the client to send the file

### Requirement: The downloads section names the list items behind each waiting document
For every document line of a site in the `WEBSITE DOWNLOADS` section whose status is "waiting for download", the section SHALL list, directly under that line, every pending item of `REQUIRED DOCUMENTS` that the line stands for. Each such item line SHALL show the item's id, its title, and its description when it has one. The title and the description SHALL be the same texts the item's line in `REQUIRED DOCUMENTS` shows. A document line whose status is not "waiting for download" SHALL have no item lines.

A site block that has at least one document line waiting for download SHALL carry, after its document and item lines, one line that says the login is with the client's own details only and that an item of the spouse is not downloaded but asked from the client as a file. A site block with no waiting document line SHALL NOT carry that line.

The note of the state "no download is running" SHALL say that the login details on file are the client's own only. The notes of the two states in which the client already agreed and only the login is left SHALL say that when the waiting item belongs to the spouse the agent does not start the login, cancels, tells the client a download reaches only the client's own accounts, and asks for the file.

#### Scenario: One waiting item with a description
- **WHEN** a client has a pending item "אישור מס להצהרת הון — קרן פנסיה אלטשולר שחם ליום 31.12.2025" with the description "קרן פנסיה של בן הזוג", and Altshuler Shaham is available
- **THEN** the Altshuler Shaham block shows the pension line as waiting for download, and under it one item line with that item's id, that title and that description

#### Scenario: Two waiting items behind one document line
- **WHEN** a client has two pending items that both name a Harel study fund
- **THEN** the Harel study fund line is followed by two item lines, one per item

#### Scenario: A collected or not needed document has no item lines
- **WHEN** a site's document line has the status "already collected" or "not needed"
- **THEN** no item line follows it

#### Scenario: The agreed state repeats the rule
- **WHEN** a site's state is "the client agreed" and a document line of it waits for download
- **THEN** the state note says not to start the login for an item of the spouse, to cancel, and to ask for the file

### Requirement: A website download never takes the detailed annual report of a fund
When the platform downloads a client's pension, provident-fund or study-fund documents from a fund site (Altshuler Shaham, Harel, Phoenix, Migdal, Meitav, Menora Mivtachim), it SHALL NOT download the detailed annual report of a product (the report a site names "מפורט" or "מלא", or lists as its full annual report next to a shortened one). It SHALL download the shortened annual report ("מקוצר"), and a stand-alone tax certificate where the site's own rules already take one. How each site's detailed report is recognised is stated in that site's own specification.

A product whose only annual report for the tax year is the detailed one SHALL deliver no file for that product. This SHALL NOT fail the session when another product delivered a file. When no file at all is left to deliver, the session SHALL end with the existing "no documents on the site" outcome.

The rule covers downloads only. A file the client sends by hand SHALL be handled as before.

#### Scenario: Site lists a detailed and a shortened report for a product
- **WHEN** a fund site lists, for the tax year, a detailed annual report and a shortened annual report of the client's pension
- **THEN** only the shortened report is downloaded, and the client's pension item receives one file

#### Scenario: Only the detailed report exists for one product
- **WHEN** the site lists a shortened annual report for the study fund and only a detailed annual report for the pension
- **THEN** the study-fund report is delivered, nothing is delivered for the pension, the pension item stays as it was, and the session does not fail

#### Scenario: Only detailed reports exist on the site
- **WHEN** the login worked and every annual report the site lists for the tax year is a detailed report
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome

#### Scenario: Client uploads a detailed report by hand
- **WHEN** the client sends a detailed annual report as a file in the chat
- **THEN** the file is read and checked as before this change

### Requirement: A downloaded file whose product was read goes to the list item the read named
Some sites list two products in one group, and the platform then reads the product of a downloaded file from the file's content before it chooses a list item (Harel, Phoenix). The read is done by code from the text of the file, or by a file classification call, as the site's own rules say. Either read can name the list item the file belongs to. When the read names an item, and that item is live (not replaced and not marked as not needed), names the site of the download, and is of the product kind decided for the file, the platform SHALL attach the file to that item.

A read by code names an item through the title it found in the file (the product words after "אישור מס עבור"): the live item of the site and of the file's kind whose name holds these words. It names an item only when exactly one such item exists. A read by a file classification call names the item that call matched.

In every other case the platform SHALL choose the item as it does without this rule: the read named no item, the named item is of another site or another kind, the named item is replaced or not needed, or the product of the file was not read at all.

When a site gives an account number per file and the product is decided once per account, every file of the account SHALL go to the item named for the file that decided the product.

This rule SHALL NOT change the list by itself: it never creates an item, never reopens an item, and never moves a file that was attached before the download. A file that gets a new item because the list had no live item of its kind for the site is not affected.

#### Scenario: Two items of one kind at the same site
- **WHEN** the client's list holds a pending Phoenix pension fund item and a pending Phoenix קופת גמל להשקעה item, and the read of a downloaded file decides a provident fund and names the קופת גמל להשקעה item
- **THEN** the file is attached to the קופת גמל להשקעה item, and the pension fund item gets no file from this download

#### Scenario: The title matches exactly one item
- **WHEN** code finds the title "אישור מס עבור קופת גמל" in a file downloaded from Harel, and the client's list holds one live Harel item whose name holds "קופת גמל" and one live Harel pension fund item
- **THEN** the file is attached to the Harel קופת גמל item

#### Scenario: Two items hold the words of the title
- **WHEN** code finds a title in a file, and two live items of the site and kind hold the words of that title in their names
- **THEN** the title names no item, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names no item
- **WHEN** the read decides the product of a file and names no list item
- **THEN** the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item of another site
- **WHEN** a file classification call that reads a file downloaded from Phoenix names a list item whose name mentions Harel
- **THEN** the named item is ignored, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item of another kind
- **WHEN** the read decides a provident fund for a file and a file classification call names a study fund item of the same site
- **THEN** the named item is ignored, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item marked as not needed
- **WHEN** the read names an item of the right site and kind that is marked as not needed
- **THEN** the named item is ignored and stays not needed

#### Scenario: A Harel account with several files
- **WHEN** a Harel download brings three files of one account, the read of one of them decides a provident fund and names the client's Harel provident fund item, and the list also holds a Harel pension item
- **THEN** all three files are attached to the Harel provident fund item

#### Scenario: A site that does not read the product
- **WHEN** a file is downloaded from a site that names the product of every file by itself
- **THEN** the file is attached as before this change
