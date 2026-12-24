# phoenix-fetch Specification

## Purpose

Governs the Phoenix (הפניקס) document-fetch provider: how the platform logs in to the Phoenix personal area on the client's behalf, which of the client's documents it takes for a tax year, and what the client and accountant receive.

## Requirements

### Requirement: Phoenix fetch offers pension and study-fund annual documents in one login
The platform SHALL register a fetch provider with id `phoenix` and site name "הפניקס" that offers two document types: `pension_annual` and `study_fund_annual`. A required-document row SHALL count as the Phoenix pension document when its name mentions Phoenix (הפניקס / פניקס / Phoenix, any case) and a pension or provident fund (פנסיה or גמל) and not a study fund; it SHALL count as the Phoenix study-fund document when its name mentions Phoenix and קרן השתלמות / השתלמות. The fetch SHALL be offerable when at least one of the two kinds has a pending row. Unlike Altshuler Shaham, the client's consent is to the fetch itself, not per document type: one login SHALL always take both kinds for the tax year, whatever the checklist holds, and the agent's prompt block for Phoenix SHALL say so (no per-document choice; the document-keys field is ignored for Phoenix).

#### Scenario: Pending Phoenix study fund makes the fetch offerable
- **WHEN** a client with a resolvable national id and a WhatsApp number has a pending required document named "אישור יתרת קרן השתלמות ליום 31.12.2025 — הפניקס"
- **THEN** the Phoenix provider is available, the agent's prompt carries a Phoenix block listing the study-fund type as pending, and the agent may offer the fetch instead of asking for an upload

#### Scenario: Both Phoenix documents pending
- **WHEN** the client has pending Phoenix pension and study-fund rows and agrees to the fetch
- **THEN** one login session fetches both types and both checklist rows are satisfied by the delivered files

#### Scenario: Only the pension is on the list
- **WHEN** the client has a pending Phoenix pension row and no Phoenix study-fund row, and agrees to the fetch
- **THEN** the session's document set is still both kinds, and the site's study-fund annual documents for the year are downloaded as well

#### Scenario: Non-Phoenix documents are untouched
- **WHEN** the only pending study-fund row names Harel
- **THEN** the Phoenix provider is not available and no Phoenix block is added to the prompt

### Requirement: Phoenix login uses the client's national id and WhatsApp number with an SMS code
The Phoenix login SHALL be performed with the client's national id (identity type ת.ז) and the client's WhatsApp number in local 05X form, and SHALL request the one-time code by SMS to that number. The provider's code channel SHALL be reported as SMS, so the agent tells the client to look for an SMS. When the site rejects the code and still shows the code screen, the platform SHALL treat it as a rejected code and let the client send a new one; when the personal area does not load within the wait, the login SHALL fail with the canned login-failed message.

The Phoenix login SHALL run through the outbound proxy configured for the `phoenix` provider (an Israeli ISP address, see `fetch-egress-proxy`), because the Phoenix login script is not served to the platform's own Azure address. When no proxy is configured for Phoenix, the session SHALL still be attempted directly, and its evidence SHALL show the direct route, so a login that fails because the login form never appeared can be read as an egress problem rather than a selector problem.

#### Scenario: Code is sent by SMS
- **WHEN** the worker starts a Phoenix login for a client who agreed
- **THEN** the site sends the code by SMS to the client's WhatsApp number and the client receives the canned "the code was just sent by SMS from הפניקס" message

#### Scenario: Wrong code can be retried
- **WHEN** the client forwards a wrong code and the site keeps the code screen up
- **THEN** the client receives the canned rejected-code message and may send another code within the session's wait

#### Scenario: Login form appears through the proxy
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` points at a working Israeli ISP proxy and the worker starts a Phoenix login from production
- **THEN** the login page loads its form script, the ID field appears, the credentials are typed and the SMS code is requested, all through the proxy's single exit address

#### Scenario: No proxy configured in production
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` is not set and the worker starts a Phoenix login from production
- **THEN** the login fails with the canned login-failed message as before, and the session's evidence summary shows the route as direct, with the login-failed step recording the 404 of the login script in its network log

### Requirement: Phoenix documents are selected by sector and report name across every page
After login the platform SHALL open the personal area's reports list ("דוחות ומסמכים" → "דוחות") and SHALL walk every page using the list's page-bar controls only, never the site's sector, type or year filters. From every row it SHALL read the report name and the תחום (sector) column. A row SHALL be taken for `pension_annual` when its sector contains "פנסיה", and for `study_fund_annual` when its sector contains "השתלמות", in both cases only when the report name contains the tax year as a four-digit string, does not contain "רבעון", and is not the name of a detailed report. A report name is the name of a detailed report when it holds the word "מפורט" or the word "מלא" as a whole word (seen on the site: "דוח מפורט לשנת <year>", "דוח שנתי מלא <year>"); such a row SHALL be skipped and SHALL never be downloaded. A name worded in any other way SHALL NOT be dropped by this check. The row's date column SHALL NOT be used for the year decision. Every taken row SHALL be downloaded, including rows with identical names (a client may hold several policies with the same report name). Both kinds SHALL always be taken (the session's document set is both).

#### Scenario: Study fund and pension for 2024
- **WHEN** the tax year is 2024 and the list holds "דוח שנתי מלא 2024" and "דוח שנתי מקוצר ואישור מס 2024" under גמל והשתלמות plus "דוח מפורט לשנת 2024" and "דוח מקוצר לשנת 2024" under חיים/פנסיה
- **THEN** "דוח שנתי מקוצר ואישור מס 2024" is downloaded and tagged `study_fund_annual`, "דוח מקוצר לשנת 2024" is downloaded and tagged `pension_annual`, and the two detailed reports are not downloaded

#### Scenario: Quarterly reports are skipped
- **WHEN** the tax year is 2023 and the חיים/פנסיה sector lists "דוח מפורט לשנת 2023", "דוח מקוצר לשנת 2023", "אישור מס ביטוח חיים מקוצר לשנת 2023" and "דוח רבעון ראשון לשנת 2023"
- **THEN** "דוח מקוצר לשנת 2023" and "אישור מס ביטוח חיים מקוצר לשנת 2023" are downloaded as `pension_annual`, and the detailed report and the quarterly report are not

#### Scenario: Only the detailed report exists for one sector
- **WHEN** the tax year is 2024, the חיים/פנסיה sector lists only "דוח מפורט לשנת 2024" for the year, and the גמל והשתלמות sector lists "דוח שנתי מקוצר ואישור מס 2024"
- **THEN** the study-fund report is delivered, nothing is delivered for the pension, and the session does not fail

#### Scenario: Year comes from the name, not the date
- **WHEN** a row is dated 15.03.2025 and named "דוח שנתי מקוצר ואישור מס 2024" and the tax year is 2024
- **THEN** the row is taken; a row dated 31.12.2024 whose name says 2023 is not

#### Scenario: Matching rows on later pages
- **WHEN** the matching rows sit on page 3 of 9
- **THEN** the walk reaches them by pressing the page bar's next control until the current page is the last page shown, and they are downloaded

#### Scenario: No matching row anywhere
- **WHEN** the login worked, every page was walked, and no row of either kind matched the tax year, or every row that carried the year was a detailed or a quarterly report
- **THEN** the session ends with the "no documents on the site" outcome and the client receives the canned Phoenix no-documents message, and the agent is told not to retry blindly

### Requirement: A fetched kind with no Phoenix row creates its own checklist row
When the delivery of a Phoenix session holds files of a kind for which the client has no Phoenix row of that kind (pension: catalog type "pension or provident fund"; study fund: catalog type "study fund") in any status other than retired or not needed, code SHALL create that row without any planner proposal or client words: the client's catalog row of that type is settled as needed when it is still open or marked as not needed, otherwise a new item is added under it. The row's name SHALL be the catalog name of the type for the tax year with "— הפניקס" appended (for example "אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס"). All fetched files of that kind SHALL be attached to the row, the row marked received, and the files verified like any fetched document. The row's evidence SHALL name the fetch session, the provider and the first attached file; the documents tab SHALL show that the row was created from a document the platform fetched from הפניקס; the audit trail SHALL record the creation. When the client already has a Phoenix row of that kind, the files SHALL be attached to it as today and no row is created.

The WhatsApp confirmation SHALL add, after the fetched-what sentence, one sentence per created kind telling the client that this document was also found at הפניקס and added to the list. The follow-up reply after verification SHALL report it like any received document.

#### Scenario: Study fund found that was not on the list
- **WHEN** the client has a pending Phoenix pension row, no study-fund item at all (the study-fund catalog row is still open), and the fetch downloads two study-fund documents and one pension document for the year
- **THEN** the pension document is attached to the pension row; the study-fund catalog row is settled as needed with the name "אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס", both study-fund files are attached to it and it is marked received; the confirmation says the study fund was also found at הפניקס and added to the list; the documents tab shows the row was created from a fetched document

#### Scenario: Study fund settled as not needed from the questionnaire
- **WHEN** the client answered the questionnaire that they have no study fund, and the Phoenix fetch finds study-fund documents for the year
- **THEN** the study-fund row is settled as needed with the Phoenix name and the files attached, as in the first scenario

#### Scenario: Study fund of another company already on the list
- **WHEN** the list already holds the pending item "קרן השתלמות — אלטשולר שחם" and the Phoenix fetch finds study-fund documents
- **THEN** a new item "אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס" is added next to it with the files attached; the Altshuler item is untouched

#### Scenario: Phoenix row already exists
- **WHEN** the list holds a pending Phoenix study-fund row and the fetch finds study-fund documents
- **THEN** the files are attached to that row and no row is created

#### Scenario: Nothing extra found
- **WHEN** the fetch finds only the kind that is on the list
- **THEN** no row is created and the confirmation carries no "also found" sentence

### Requirement: Phoenix downloads carry the on-site report name
Each downloaded file SHALL be the PDF the site itself serves for that row, with its on-site report name kept as the document title. The file label stored with the document SHALL be the report name followed by "הפניקס" and the tax year. The WhatsApp confirmation and the email SHALL name the products fetched and list the report names when more than one file was fetched.

The product words SHALL follow the product decided for each file, not the sector alone: "קרן ההשתלמות" for a study fund file, "קופת הגמל" for a file of the "גמל והשתלמות" sector that was read as a provident fund, and "הפנסיה" for a file of a pension sector. The sentence that tells the client a document was also found at הפניקס and added to the list SHALL use the same words.

#### Scenario: Two study-fund files delivered
- **WHEN** the client holds two study funds at Phoenix and two rows named "דוח שנתי מקוצר ואישור מס 2024" are delivered for the study fund
- **THEN** both files are labelled "דוח שנתי מקוצר ואישור מס 2024 — הפניקס 2024", the WhatsApp line says the study-fund documents were fetched from הפניקס, and the email lists both names

#### Scenario: A study fund file and a provident fund file delivered
- **WHEN** the download brings one study fund file and one file read as a provident fund, both from the "גמל והשתלמות" sector
- **THEN** the WhatsApp confirmation says that 2 annual reports of "קרן ההשתלמות וקופת הגמל" were fetched from הפניקס, and it does not say that 2 study fund reports were fetched

#### Scenario: Only a provident fund file delivered
- **WHEN** the download brings only a file read as a provident fund
- **THEN** the WhatsApp confirmation, the email subject and the email body name "קופת הגמל" and do not name a study fund

#### Scenario: A file whose product could not be read
- **WHEN** neither read gives a product for a file of the "גמל והשתלמות" sector
- **THEN** the client texts name it as a study fund, as before this change

### Requirement: Phoenix shows as built on the site-access screen
The admin site-access screen SHALL show the Phoenix pension and Phoenix study-fund cards as built once the provider is registered, with no catalog change.

#### Scenario: Built badge
- **WHEN** an admin opens the site-access screen after the change
- **THEN** the הפניקס card under pension and the הפניקס card under study funds both carry the built badge

### Requirement: The product of a Phoenix file in the shared sector is read from the file
The Phoenix reports list shows study funds (קרן השתלמות) and provident funds (קופת גמל, קופת גמל להשקעה) under one sector, "גמל והשתלמות", and a row names no product. For every file downloaded from that sector, the platform SHALL decide the product from the content of the file, before it chooses the list item of the file and before it writes the confirmation to the client. The platform SHALL NOT decide the product from the sector alone.

Code SHALL decide the product first, with no model call. It reads the text of the file and takes the title of the tax certificate: the words that follow "אישור מס עבור" on that line. A title that holds "השתלמות" SHALL decide a study fund. A title that holds "גמל" and not "השתלמות" SHALL decide a provident fund. Words outside that title SHALL NOT decide the product: the company name "הפניקס פנסיה וגמל" and the words "קופת הגמל" appear in a study fund file too. The same file SHALL always give the same answer.

Code SHALL give no answer when the file has no readable text, when it holds no such title, when the title names neither product, or when two such titles in the file name different products. Only then the platform SHALL read the product with a file classification call.

The product SHALL be decided for each file on its own: the site shows no account number per row, so two files of that sector are never assumed to be one account.

Files downloaded from a sector that contains "פנסיה" SHALL stay the pension / provident kind without a read.

#### Scenario: A study fund and a provident fund under the same report name
- **WHEN** the download brings two files from the "גמל והשתלמות" sector, both named "דוח שנתי מקוצר ואישור מס 2025", the first holds the title "אישור מס עבור קרן השתלמות" and the second holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the first file is handled as the Phoenix study fund kind and the second as the Phoenix pension / provident kind, and no model call is made for this decision

#### Scenario: The word גמל outside the title
- **WHEN** a file holds the title "אישור מס עבור קרן השתלמות", the company name "הפניקס פנסיה וגמל בע"מ" and the words "קופת הגמל"
- **THEN** the file is handled as the study fund kind

#### Scenario: Two study funds
- **WHEN** the download brings two files from the "גמל והשתלמות" sector and both hold the title "אישור מס עבור קרן השתלמות"
- **THEN** both files are handled as the study fund kind, as before this change

#### Scenario: Only a provident fund
- **WHEN** the download brings one file from the "גמל והשתלמות" sector and it holds the title "אישור מס עבור קופת גמל"
- **THEN** the file is handled as the pension / provident kind and nothing is handled as a study fund

#### Scenario: A file with no title line
- **WHEN** a file of the "גמל והשתלמות" sector holds readable text and no line with "אישור מס עבור"
- **THEN** the product of that file is read with a file classification call, and the answer of that call decides the kind

#### Scenario: A file with no readable text
- **WHEN** a file of the "גמל והשתלמות" sector is a scanned image with no text, or its text cannot be read
- **THEN** the product of that file is read with a file classification call

#### Scenario: Two titles that disagree
- **WHEN** one file holds the title "אישור מס עבור קרן השתלמות" and also the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** code gives no answer for that file, and its product is read with a file classification call

#### Scenario: A file of the pension sector
- **WHEN** a file comes from the "חיים/פנסיה" sector
- **THEN** it is handled as the pension / provident kind and its content is not read for this decision

### Requirement: A Phoenix provident fund file is filed under the provident fund item
A file that the read decided is a provident fund SHALL follow every rule of the Phoenix pension / provident kind: it is attached to a live Phoenix pension or provident fund item of the client when the list has one; otherwise an item of the catalog type "קופת גמל / פנסיה" is created or settled as needed with "— הפניקס" in its name, as for any fetched kind the list lacks. The platform SHALL NOT attach the file to a study fund item, and SHALL NOT create or settle a study fund item for a download that brought no study fund file. The file is then checked against the requirements of its own item, so a provident fund file is opened and checked even when a study fund file of the same download passed its check.

When code decided the product from the title, the title SHALL also name the list item: the live Phoenix item of the file's kind whose name holds the product words of the title (for example "קופת גמל להשקעה"). The title names an item only when exactly one such item exists. When no item or several items hold these words, the title names no item, and the file is attached by the rule that holds without it.

#### Scenario: The list holds a study fund item and a provident fund item
- **WHEN** the client has a pending Phoenix study fund item and a pending item "אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025", and the download brings one study fund file and one provident fund file
- **THEN** the study fund file is attached to the study fund item, the provident fund file is attached to the קופת גמל להשקעה item, both items are marked received, and each file is checked for its own item

#### Scenario: The list also holds a Phoenix pension fund item
- **WHEN** the client has a pending Phoenix pension fund item and a pending Phoenix קופת גמל להשקעה item, and a downloaded file holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the file is attached to the קופת גמל להשקעה item, and the pension fund item gets no file from this download

#### Scenario: Two items hold the words of the title
- **WHEN** the client has two live Phoenix items whose names both hold "קופת גמל להשקעה", and a downloaded file holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the title names no item, and the file is attached by the rule that holds without it

#### Scenario: The follow-up does not ask for the provident fund report again
- **WHEN** a study fund file and a provident fund file of one download are each attached to their own item and both pass their checks
- **THEN** the planner sees both items as approved, and its reply does not ask the client to send the קופת גמל להשקעה report

#### Scenario: The list holds no Phoenix provident fund item
- **WHEN** the client has no live Phoenix pension or provident fund item, and the download brings a provident fund file from the "גמל והשתלמות" sector
- **THEN** an item of the type "קופת גמל / פנסיה" named with "— הפניקס" is created or settled as needed, the file is attached to it, and the confirmation tells the client it was found at הפניקס and added to the list

#### Scenario: The client said they have no study fund
- **WHEN** the client's study fund item is marked not needed, and the download brings only a provident fund file from the "גמל והשתלמות" sector
- **THEN** the study fund item stays not needed

### Requirement: A Phoenix file whose product cannot be read is handled as before
When neither read gives a product for a file (code finds no title, and the file classification call fails or answers a document type other than provident fund / pension and study fund), the file SHALL be handled as the study fund kind, as before this change. A failed read SHALL NOT fail the delivery, SHALL NOT drop a file, and SHALL NOT delay the delivery beyond the time of the reads themselves.

#### Scenario: No title and the reading call fails
- **WHEN** a file of the "גמל והשתלמות" sector holds no title line and the file classification call for it fails
- **THEN** the file is delivered and filed as the study fund kind, and the delivery completes

#### Scenario: No title and the answer is another document type
- **WHEN** a file of the "גמל והשתלמות" sector holds no title line and the file classification call reads it as a document type that is neither a provident fund / pension nor a study fund
- **THEN** the file is filed as the study fund kind

#### Scenario: The text of the file cannot be read and the model reads it
- **WHEN** reading the text of a file fails and the file classification call reads the file as a provident fund
- **THEN** the file is filed as the pension / provident kind

#### Scenario: One file is decided and another is not
- **WHEN** the first file of the sector holds a provident fund title, and the second file holds no title and its file classification call fails
- **THEN** the first file is filed as the pension / provident kind and the second as the study fund kind

### Requirement: The trace shows the product read of a Phoenix download
For every Phoenix delivery that holds at least one file from the "גמל והשתלמות" sector, the client's trace SHALL carry one step, before the delivery step, with one line per file of that sector. The line SHALL give the name of the file, the product decided, how it was decided (from the text of the file, from a file classification call, or kept as before because nothing could be read), and the list item that was named, when one was. A file classification call made for this read SHALL appear in the client's list of model calls under the file classification stage; a file decided from its text adds no model call. A delivery with no file from that sector SHALL carry no such step.

#### Scenario: A study fund and a provident fund decided from the text
- **WHEN** a Phoenix delivery holds one study fund file and one provident fund file from the "גמל והשתלמות" sector, and both hold a title line
- **THEN** the trace shows one step with two lines, one with the study fund product and one with the provident fund / pension product, each line says the product was decided from the text of the file, the step comes before the delivery step, and the client's list of model calls gets no new call for it

#### Scenario: A file decided by a model call
- **WHEN** a file holds no title line and the file classification call reads it as a provident fund
- **THEN** the line of that file says the product was decided by a file classification call, and that call is in the client's list of model calls

#### Scenario: Nothing could be read
- **WHEN** neither read gives a product for a file
- **THEN** the line of that file says it was kept as a study fund because the product could not be read

#### Scenario: A pension-only delivery
- **WHEN** a Phoenix delivery holds only files from the "חיים/פנסיה" sector
- **THEN** the trace carries no product-read step
