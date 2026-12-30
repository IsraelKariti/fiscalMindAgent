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

One exception: the original of a fetched file that code cut into one file per fund SHALL be stored with the analysis status "split" from the moment it is saved, and every file cut from it SHALL be stored with the status "not needed". The agent's transcript view of such an original SHALL state that the platform split it into separate files and that it is never matched to a document.

#### Scenario: Delivery of a fetched document
- **WHEN** a fetch session delivers one or more documents for a client
- **THEN** every saved file carries analysis status "not needed" and is linked to its target document as today

#### Scenario: Agent reads a fetched file
- **WHEN** the agent prompt lists a file with status "not needed"
- **THEN** the file's analysis line says content analysis is not applicable because the platform fetched the file and linked it, not that analysis is unavailable or pending

#### Scenario: Existing fetched files
- **WHEN** the backfill migration runs against a database holding fetched files still marked "pending"
- **THEN** those files are updated to "not needed" and files from other sources are left unchanged

#### Scenario: A fetched file that code cut
- **WHEN** a fetch session delivers a file that code cut into three files
- **THEN** the original carries the status "split" and is linked to no document, and each of the three files cut from it carries the status "not needed"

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

### Requirement: A website download drops a document only for a listed reason
When the platform downloads a client's documents from a fund site (Altshuler Shaham, Harel, Phoenix, Migdal, Meitav, Menora Mivtachim), it SHALL ask the site for every document it holds for the tax year, with the widest choice the site's screen has. It SHALL drop a document only for one of these reasons:

- the document is of another year;
- the document is a quarterly report or a monthly report;
- the document is the detailed annual report, as the requirement "A website download never takes the detailed annual report of a fund" states;
- the document sits in a health insurance or a dental insurance section of the site.

The platform SHALL NOT require a section name, a product name, a report type name or a report name to hold a given word. A name SHALL be used only to drop a document for one of the four reasons, and as a first guess of what the file is. A section, a product, a report type or a report whose name the platform does not know SHALL be downloaded, not dropped. So a product nobody mapped (managers insurance, a second pension fund, a new kind of fund) arrives without a code change.

One site is an exception, by a decision of the owner (2026-12-26): Harel. Its download searches three sections by name ("גמל והשתלמות", "פנסיה", "פוליסות חיים") and no other section, as the requirement "Harel documents are taken in three searches, one per named section" of the Harel capability states. Inside each of these searches the rule above holds: every row is downloaded except for a listed reason, and no row is picked by its report type name.

Migdal is a second exception, by a decision of the owner on the same day. Its download searches one report type by name ("דוח שנתי מקוצר") and no other report type, as the requirement "Migdal documents are taken for the short annual report, with every product except health" of the Migdal capability states. Its products are not picked by name: every product is searched except health and dental.

Menora Mivtachim is a third exception, by a decision of the owner on the same day. Its download runs one filter, with one report type by name ("שנתי מקוצר / אישור מס והצהרת הון") and three sectors by name ("פנסיה", "גמל והשתלמות", "ביטוח חיים"), as the requirement "Menora short annual reports are taken per sector for the tax year with the reports page's own filters" of the Menora capability states. Inside that filter every row of the tax year is downloaded.

A choice the platform needs to narrow the list to the tax year, or to leave out quarterly reports, and cannot set, SHALL fail the download with a clear error. It SHALL NOT quietly download less.

How each site lists its documents, and how the platform asks for them, is stated in that site's own specification. The rule covers downloads only: a file the client sends by hand SHALL be handled as before.

#### Scenario: A section nobody mapped
- **WHEN** a site lists, for the tax year, a short annual report in a section named "פוליסות חיים", and the platform has no rule for that section
- **THEN** the report is downloaded

#### Scenario: A report with an unknown name
- **WHEN** a site lists, for the tax year and the client's pension fund, a short annual report, a row named "הצהרת הון", a detailed annual report and three quarterly reports
- **THEN** the short annual report and "הצהרת הון" are downloaded, and the other four are not

#### Scenario: Two pension funds at one site
- **WHEN** a site lists, for the tax year, documents of the client's comprehensive pension fund and documents of the client's supplementary pension fund
- **THEN** the documents of both funds are downloaded

#### Scenario: A health insurance section
- **WHEN** a site lists, for the tax year, a report in a section named "פוליסות בריאות"
- **THEN** the report is not downloaded, and the section is logged as left out

#### Scenario: A renamed section
- **WHEN** a site renames its pension section to a name that does not hold the word "פנסיה"
- **THEN** the documents of that section are still downloaded, and what each file is, is decided from the file

### Requirement: What a downloaded file is, is decided from the file when its place does not say
A site shows every document in a place: a section, a product, a tab, a card. When the name of that place holds a word the platform knows (a pension fund, a study fund), the platform SHALL take it as the first guess of what the file is, and SHALL handle the file as it does today. When the name of the place holds no such word, the platform SHALL decide what the file is from the content of the file, before it chooses the list item of the file and before it writes the confirmation to the client.

Code SHALL decide first, with no model call, from the text of the file, by the titles the fund and insurance reports print:

- the title of a tax certificate ("אישור מס עבור" and the product words after it): a study fund, a provident fund;
- a line naming a pension fund ("שם קרן הפנסיה") or the annual report title of a pension fund ("דוח שנתי לעמית בקרן הפנסיה"): a pension fund;
- a line naming an insurance company ("שם חברת הביטוח") with the title "אישור מס להצהרת הון", or the words "ביטוח חיים הכוללות חיסכון": managers insurance;
- the words "ללא מרכיב חיסכון", or the title "אישור מס על תשלום פרמיה" with no title "אישור מס להצהרת הון": life insurance with no savings.

Every line SHALL be tested as it was read, with its words in the opposite order, and with its letters in the opposite order. The same file SHALL always give the same answer from code.

When code gives no answer, the platform SHALL read the file with a file classification call, and the document type that call names SHALL decide. A site that gives an account or policy number per file SHALL be read once per number: the first file of that number that decides, decides every file of that number. The download SHALL NOT fail because of this read.

#### Scenario: A managers insurance report from an unknown section
- **WHEN** a download brings a file from a section the platform has no word for, and the file holds "שם חברת הביטוח" and the title "אישור מס להצהרת הון"
- **THEN** the file is decided as managers insurance by code, and no model call is made for this decision

#### Scenario: A file code cannot decide
- **WHEN** a download brings a file from a section the platform has no word for, and the file holds none of the titles
- **THEN** the file is read with a file classification call, and the type that call names decides what the file is

#### Scenario: A file from the pension section
- **WHEN** a download brings a file from a section whose name holds "פנסיה", on a site where that section holds pension funds only
- **THEN** the file is handled as a pension fund file, as before this change

### Requirement: Managers insurance is a product of a download
The fetch providers of the four insurance companies (Phoenix, Harel, Menora Mivtachim, Migdal) SHALL offer a third document type, managers insurance (ביטוח מנהלים), next to the pension type and the study fund type. A list item SHALL count as the managers insurance document of a site when its name names the company and managers insurance or a savings policy (ביטוח מנהלים or פוליס). An item that counts as managers insurance SHALL NOT count as the pension document of that site. The download of a site SHALL be offerable when a managers insurance item of that company waits, also when no other item of the company waits. Altshuler Shaham and Meitav are not insurance companies, and their providers SHALL NOT offer this type.

A downloaded file that was decided as managers insurance SHALL be attached to the client's live managers insurance item of that company, and never to a pension fund item or a provident fund item. When the client has no managers insurance item of that company in any status other than retired or not needed, code SHALL create the item without any planner proposal or client words, as it does for a study fund that was not on the list. The item's name SHALL be the catalog name of the type for the tax year with "— <site name>" appended.

The texts to the client and to the accountant SHALL name the product as managers insurance ("ביטוח המנהלים"), not as a pension. When an item was created, the WhatsApp confirmation SHALL say that this document was also found at the site and added to the list.

For a client of an agent type whose document list has no managers insurance type (today: the annual report agent), no file SHALL be decided as managers insurance: such a file is handled as a file that is no document of the list.

#### Scenario: Only managers insurance waits at a company
- **WHEN** a client's only waiting item at Harel is "אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — הראל"
- **THEN** the Harel download is offerable, and the planner input names managers insurance as the waiting type

#### Scenario: A pension fund item and a managers insurance item
- **WHEN** the list holds a waiting pension fund item and a waiting managers insurance item of one company, and the download brings two pension fund files and one managers insurance file
- **THEN** the pension fund files are attached to the pension fund item, and the managers insurance file is attached to the managers insurance item

#### Scenario: Managers insurance that was not on the list
- **WHEN** the list holds a waiting pension fund item of a company and no managers insurance item at all, and the download brings a pension fund file and a managers insurance file
- **THEN** a managers insurance item named with "— <site name>" is created with the file attached, the pension fund item gets only the pension fund file, and the confirmation says that managers insurance was also found at the site and added to the list

#### Scenario: Meitav
- **WHEN** a client has a waiting item "ביטוח מנהלים — מיטב"
- **THEN** that item does not make the Meitav download offerable

### Requirement: A downloaded file that is no document of the list is left out
A wide download also brings files the list has no use for: a life insurance policy with no savings, a list of deposits, an insurance policy of a car. A file SHALL be left out when it was decided as life insurance with no savings, or when its content was read and the answer is no document type that the site's provider offers.

A file that is left out SHALL NOT be attached to any item, SHALL NOT cause an item to be created, SHALL NOT be kept among the client's files, and SHALL NOT be counted in the texts to the client and to the accountant. The other files of the download SHALL be delivered as usual. When every file of a download was left out, the session SHALL end with the existing "no documents on the site" outcome.

A file whose place gave a first guess (a pension section, a study fund card) SHALL NOT be left out by this rule: it is handled as a file of that product, as before this change.

When neither code nor the file classification call gives an answer for a file of an unknown place (the call fails, or the file cannot be read), the file SHALL be left out and the trace SHALL say that it could not be read. The delivery SHALL go on.

#### Scenario: A savings policy and a risk policy
- **WHEN** a download brings two files from an unknown section, the first is decided as managers insurance and the second holds the words "ללא מרכיב חיסכון"
- **THEN** the first file is attached to the managers insurance item, the second file is attached to no item, and the confirmation counts one document

#### Scenario: A list of deposits
- **WHEN** a download brings, from an unknown place, a file that the file classification call names as no type of the client's list
- **THEN** the file is left out, and no item changes because of it

#### Scenario: Only files that are left out
- **WHEN** every file of a download is left out
- **THEN** no item changes, no item is created, and the session ends with the "no documents on the site" outcome

#### Scenario: The read fails
- **WHEN** the file of an unknown place has no readable text, and the file classification call fails
- **THEN** the file is left out, the trace says it could not be read, and the other files are delivered

### Requirement: The trace shows every downloaded file and what was decided for it
The trace step that shows the product read of a download SHALL list every file whose content was read: the file name, the place on the site it came from, the product that was decided, whether code or a file classification call decided it, the words that decided it, and what happened to the file (attached to which item, or left out and why). The step SHALL hold no personal detail of the client: of a deciding line, only the words that name the product are kept.

The download itself SHALL log every section, product and report type the site offered, and every row it dropped with the reason. This is how a new kind of document is found.

#### Scenario: A file that was left out
- **WHEN** a file is decided as life insurance with no savings
- **THEN** the trace step lists the file with that product, with "decided by code", and says it was left out

#### Scenario: A file that was attached
- **WHEN** a file of an unknown section is decided as managers insurance by code
- **THEN** the trace step lists the file with its section, the product, the deciding words, and the item it was attached to

### Requirement: The Altshuler Shaham download takes every report of every tab except quarterly and detailed reports
On the Altshuler Shaham reports page the platform SHALL walk every product tab the page shows, not a fixed pair of tab names. In each tab it SHALL pick the tax year, and SHALL download every report the tab lists for that year, except a report whose name names a quarter ("רבעון") and the detailed annual report. The download SHALL NOT click one report by its exact name, and SHALL NOT stop at the first report that fits. A tab that does not offer the tax year SHALL give no file and SHALL NOT fail the download.

Every product tab SHALL be walked on every download, whatever the client's list holds and whatever the client declared (owner, 2026-12-26): the client's consent is to the download from the site, not to one tab. A fund that a kept file holds and the list lacks SHALL get its own list item at delivery, as the rule "A fund product the list lacks gets its own list item" states, and the client SHALL be told after the fact. With this, a download from each of the six fund sites brings every document of the site. The agent's offer of a download from a fund site SHALL say that the download brings every yearly document the client has on that site, and SHALL NOT ask the client to choose documents.

The area "דוחות תקופתיים – פסגות" of the same page SHALL NOT be opened (owner, 2026-12-26).

Every downloaded file then passes the rule "A site that keeps only capital declaration files drops every other downloaded file". What each kept file holds is read from the file, as the Altshuler Shaham rules on files of several funds state.

#### Scenario: The pension tab of 2025
- **WHEN** the "פנסיה" tab lists, for 2025, "דוח רבעון 1", "דוח רבעון 2", "דוח רבעון 3", "דוח שנתי מפורט" and "דוח שנתי מקוצר ואישורי מס"
- **THEN** only "דוח שנתי מקוצר ואישורי מס" is downloaded

#### Scenario: A report with a new name
- **WHEN** a tab lists, for the tax year, a report named "אישור מס שנתי" next to the five known reports
- **THEN** "אישור מס שנתי" and "דוח שנתי מקוצר ואישורי מס" are downloaded

#### Scenario: Two reports with the same name
- **WHEN** the "פנסיה" tab lists, for the tax year, two reports named "דוח שנתי מקוצר ואישורי מס", one per pension fund
- **THEN** both are downloaded

#### Scenario: A third tab
- **WHEN** the reports page shows a third product tab next to "פנסיה" and "גמל"
- **THEN** the third tab is walked like the other two

#### Scenario: The client declared a study fund only
- **WHEN** the client's list holds a study fund item of Altshuler Shaham and no pension item, and the site's "פנסיה" tab lists a short report for the tax year whose text holds "אישור מס להצהרת הון"
- **THEN** both tabs are walked, the pension file is kept, a pension fund item of Altshuler Shaham is added to the list, the file is filed under it, and the client's confirmation message says the pension fund was found and added

#### Scenario: The other area of the page
- **WHEN** the reports page shows the area "דוחות תקופתיים – פסגות"
- **THEN** the download does not open it

### Requirement: A site that keeps only capital declaration files drops every other downloaded file
A site's provider can be marked as one that keeps only capital declaration files. For such a site, code SHALL read the text of every downloaded file before anything else is done with it, and SHALL keep a file only when its text holds the words "אישור מס להצהרת הון". No model SHALL be called for this.

The words SHALL be looked for in every line of the file three ways: as the line is read, with the order of its words reversed, and with the order of its letters reversed. Runs of spaces between the words SHALL NOT matter.

A file SHALL be dropped when its text does not hold the words, and also when it has no readable text (a scan, a file that is not a PDF, a file that cannot be opened). A file that came from a website with no readable text is rare, and the owner chose to drop it (2026-12-26).

A dropped file SHALL NOT be stored, SHALL NOT be attached to any item, SHALL NOT cause an item to be created, SHALL NOT be read by any model, and SHALL NOT be counted in the texts to the client and to the accountant. Only its name, its place on the site and the reason stay, in the trace. When every file of a download was dropped, the session SHALL end with the existing "no documents on the site" outcome.

When two downloaded files hold the same bytes, one SHALL be kept and the other dropped as a copy.

The kept files SHALL go on through the delivery as they do today: a file of several funds is cut into one file per fund, each file is attached to its item, and the file checks and the reply run.

The sites marked today are all six fund sites: Altshuler Shaham, Phoenix, Harel, Migdal, Meitav and Menora Mivtachim (owner, 2026-12-26).

The words name the certificate of the capital declaration. So the rule SHALL run only for a client of the capital declaration agent. For a client of any other agent type, every downloaded file SHALL go on through the delivery, as before this rule.

#### Scenario: A short report and a list of deposits
- **WHEN** an Altshuler Shaham download brings two files from the "פנסיה" tab, the first holds "אישור מס להצהרת הון" and the second does not
- **THEN** the first file is delivered, the second file is not stored and is attached to no item, and the confirmation counts one document

#### Scenario: The words come in the opposite order
- **WHEN** the text of a file gives the line as "הון להצהרת מס אישור"
- **THEN** the file is kept

#### Scenario: The letters come in the opposite order
- **WHEN** the text of a file gives the line with every letter in the opposite order
- **THEN** the file is kept

#### Scenario: A file with no readable text
- **WHEN** a downloaded file has no readable text
- **THEN** the file is dropped with the reason "no text", and no model reads it

#### Scenario: Every file is dropped
- **WHEN** no file of a download holds the words
- **THEN** no file is stored, no item changes, and the session ends with the "no documents on the site" outcome

#### Scenario: Two pension funds in two files
- **WHEN** a download brings two files from the "פנסיה" tab, one per pension fund, and both hold the words
- **THEN** both files are kept and each goes on through the delivery

#### Scenario: A client of the annual report agent
- **WHEN** a download of a marked site runs for a client of the annual report agent
- **THEN** no file is dropped by this rule

#### Scenario: The same file twice
- **WHEN** two reports of a tab give files with the same bytes
- **THEN** one file is delivered

### Requirement: The trace shows every downloaded file of a filtered download and why it was kept or dropped
For a site that keeps only capital declaration files, the delivery SHALL write one trace step, after the step of the one-time code and before the steps of the kept files. The step SHALL list every downloaded file: its name on the site, its place on the site (the tab), whether it was kept or dropped, and the reason: "words found", "words not found", "no text" or "copy of another file". The step SHALL hold no text of the file. The step modal SHALL show the list with a Hebrew line per file.

A dropped file SHALL NOT be openable from the trace, because it is not stored.

#### Scenario: One kept and one dropped
- **WHEN** a download brings a file with the words and a file without them
- **THEN** the step lists both files, the first as kept with "words found" and the second as dropped with "words not found"

#### Scenario: Nothing was dropped
- **WHEN** every downloaded file holds the words
- **THEN** the step is still written and lists every file as kept

### Requirement: The lists a site showed stay in the trace
A site shows lists of choices on its reports page, and some lists differ from client to client (the product list of Migdal). The step pictures of a download are deleted after their retention time, so the options a client's account showed would be lost. When the download code of a site reads such a list, the runner SHALL send the name of the list and the label of every option with the download answer, in the order of the site, and the delivery SHALL write them on one trace step, one line per list, where they stay with the conversation.

The lists SHALL be written once: on the step that lists the files of a filtered download when the site keeps only capital declaration files (that step is written also when no file is kept), else on the delivery step. The step SHALL show the lists under one label, after its other rows. A download whose answer holds no list SHALL write its steps as before, with no empty row.

This change fills the lists for two sites. Migdal: the report type list, the product list of each report type it searches, and the year list. Meitav: the year list, and one list per card of the tax year, in the order of the page, named by the number of the card and its header (the product name), with the name of every report the card lists, also a report the download never takes; a card with no report is still listed, and the account number of a card is never part of a list. When a download of one of these sites ends with no file to return, no step holds the lists, so the error of that download SHALL name what the page offered: every option of the product lists for Migdal, the header of every card for Meitav.

The runner and the worker SHALL each cut the lists to fixed limits (the number of lists, the options of one list, the characters of one label), so a broken page cannot fill a step.

#### Scenario: A filtered Migdal download
- **WHEN** a Migdal download reads the product list "כל המוצרים", "פנסיה", "בריאות", "השתלמות", "גמל" and brings two files, for a client of the capital declaration agent
- **THEN** the step that lists the files of the filtered download shows a line for the product list with the five options, a line for the report type list and a line for the year list, and the delivery step does not repeat them

#### Scenario: No file is kept
- **WHEN** a Migdal download brings files and none holds the capital declaration certificate
- **THEN** the step that lists the downloaded files still shows the lists

#### Scenario: A client of another agent
- **WHEN** a Migdal download runs for a client of the annual report agent, where no file is filtered
- **THEN** the delivery step shows the lists

#### Scenario: The site lists no document
- **WHEN** a Migdal download reads the product list and every search answers empty
- **THEN** the error of the download names the options of the product list

#### Scenario: The cards of a Meitav download
- **WHEN** a Meitav download of 2025 reads the cards "קרן השתלמות" (two reports) and "קופת גמל להשקעה" (no report)
- **THEN** the step shows a line for the year list, a line "כרטיס 1 של 2025: קרן השתלמות" with the two report names, and a line "כרטיס 2 של 2025: קופת גמל להשקעה" that says the card lists no report

#### Scenario: A site that sends no list
- **WHEN** a Harel download ends, and its code sends no list
- **THEN** its steps are written as before, with no row for lists

### Requirement: A pension fund file goes to the item of its own fund when the list holds two
A client can hold two pension funds at one company: a comprehensive fund and a supplementary fund. For a downloaded file that is decided to be a pension fund report, code SHALL read which of the two funds the file is, from the text of the file and with no model call: from the line that names the fund ("שם קרן הפנסיה:") or from the title of the annual report. A fund name that holds "משלימה" or "כללית" is a supplementary fund. Any other pension fund name is a comprehensive fund. Every line SHALL be tested as it was read, with its words in the opposite order, and with its letters in the opposite order.

When the client's list holds two or more live pension fund items of the site of the download (not replaced and not marked as not needed), and exactly one of them names the supplementary fund in its name ("משלימה" or "כללית"), the platform SHALL attach a supplementary fund file to that item. It SHALL attach a comprehensive fund file to the live item of the site whose name names a pension fund and not the supplementary fund, when exactly one such item exists.

In every other case the platform SHALL choose the item as it does without this rule: the list holds one pension fund item of the site, no item names the supplementary fund, two items name it, the file has no readable text, or the file names no fund.

The rule SHALL apply to every site whose download gives one file per fund. It SHALL NOT apply to a site whose files are cut into parts by fund (Altshuler Shaham): there the item of a part is chosen as before.

This rule SHALL NOT change the list by itself: it never creates an item, never reopens an item, and never moves a file that was attached before the download. When the list holds one pension fund item of the site and the download brings a report of each fund, both files SHALL be attached to that item, as before this change.

#### Scenario: Two items and two files
- **WHEN** the client's list holds the live items "קרן פנסיה מקיפה — מגדל" and "קרן פנסיה משלימה — מגדל", and a Migdal download brings a short report whose text names the fund "מגדל מקפת משלימה" and a short report of the comprehensive fund
- **THEN** the supplementary fund file is attached to "קרן פנסיה משלימה — מגדל", and the other file is attached to "קרן פנסיה מקיפה — מגדל"

#### Scenario: The fund is printed as כללית
- **WHEN** a file downloaded from Menora Mivtachim holds the line "שם קרן הפנסיה: קרן הפנסיה חדשה כללית - "מנורה מבטחים משלימה"", and the list holds one live Menora item that names "משלימה" and one live Menora pension fund item that does not
- **THEN** the file is attached to the item that names "משלימה"

#### Scenario: One pension fund item for the company
- **WHEN** the client's list holds one live pension fund item of the site, and the download brings a report of the comprehensive fund and a report of the supplementary fund
- **THEN** both files are attached to that item, and no item is created

#### Scenario: The words of the line come in the opposite order
- **WHEN** the text of a file holds the fund name line with its words in the opposite order
- **THEN** the fund is read from that line as if the words were in their normal order

#### Scenario: A file with no readable text
- **WHEN** a pension fund file is a scanned image with no text
- **THEN** no fund is read, and the file is attached to the item the platform chooses without this rule

### Requirement: A downloaded file cut by code keeps its original and gives one file per part
Where a site's own specification says that code cuts a downloaded file into parts (Altshuler Shaham), the cut SHALL be decided by code alone, from the text of the file, with no model call. The original file SHALL be stored unchanged. The original SHALL NOT be attached to a list item, SHALL NOT count as evidence for collecting a document, SHALL NOT be sent to the file check, and SHALL NOT be attached by a planner action. The agent SHALL see the original marked as split into separate files.

Each part SHALL be stored as a file of the same client and of the same delivery message as the original. It SHALL hold exactly the pages of its part, in the order of the original, and SHALL record its original and its pages. A part SHALL be treated like any downloaded file: attached to a list item by the site's rule, and sent to the file check on its own.

Delivering the same session again SHALL NOT create a second copy of the original or of any part. When the cut or the storing of a part fails, no part of that file SHALL stay stored, and the whole file SHALL be delivered uncut, as a file of the site was delivered before the site cut files.

#### Scenario: A file cut into three parts
- **WHEN** code cuts a downloaded seven-page file into three parts
- **THEN** four files are stored for the delivery: the original, linked to no item, and three files that each hold the pages of one part and point to the original

#### Scenario: The file check reads one part
- **WHEN** the provident fund part of a cut file is attached to the client's provident fund item
- **THEN** the file check of that item reads the two pages of the provident fund part only, not the pages of the other funds

#### Scenario: The planner tries to attach the original
- **WHEN** the planner's answer attaches the original of a cut file to a list item
- **THEN** the attach is refused, the original stays unlinked, and the item is not collected because of it

#### Scenario: The same session is delivered twice
- **WHEN** the delivery of a session runs a second time after it stored the original and three parts
- **THEN** no additional file is stored

#### Scenario: The cut fails
- **WHEN** the PDF library fails while it builds the second of three parts
- **THEN** no part of that file stays stored, the file is delivered whole, and the delivery completes
