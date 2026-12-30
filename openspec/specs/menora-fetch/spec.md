# menora-fetch Specification

## Purpose

Governs the Menora Mivtachim (מנורה מבטחים) document-fetch provider: how the platform logs in to the Menora personal area on the client's behalf, which of the client's pension and study-fund documents it takes for a tax year, and what the client and accountant receive.

## Requirements

### Requirement: Menora fetch offers pension and study-fund annual documents in one login
The platform SHALL register a fetch provider with id `menora_mivtachim` and site name "מנורה מבטחים" that offers three document types: `pension_annual`, `study_fund_annual` and a managers insurance type. A required-document row SHALL count as the Menora managers insurance document when its name mentions Menora (מנורה / Menora, any case) and managers insurance or a savings policy (ביטוח מנהלים or פוליס). It SHALL count as the Menora pension document when its name mentions Menora and a pension or provident fund (פנסיה or גמל), and names neither a study fund nor managers insurance; it SHALL count as the Menora study-fund document when its name mentions Menora and קרן השתלמות / השתלמות. The fetch SHALL be offerable when at least one of the three kinds has a pending row. The client's consent is to the fetch itself, not per document type: one login SHALL always search everything the site holds for the tax year, whatever the checklist holds, and the agent's prompt block for Menora SHALL say so (the document-keys field is ignored for Menora).

#### Scenario: Pending Menora pension makes the fetch offerable
- **WHEN** a client with a resolvable national id and a WhatsApp number has a pending required document named "אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — מנורה מבטחים"
- **THEN** the Menora provider is available, the agent's prompt carries a Menora block listing the pension type as pending, and the agent may offer the fetch instead of asking for an upload

#### Scenario: Only the study fund is on the list
- **WHEN** the client has a pending Menora study-fund row and no Menora pension row, and agrees to the fetch
- **THEN** the session's document set is still every kind, and the site's pension annual report for the year is downloaded as well

#### Scenario: Pending Menora managers insurance makes the fetch offerable
- **WHEN** a client with a resolvable national id and a WhatsApp number has one pending Menora item, named "אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — מנורה מבטחים"
- **THEN** the Menora provider is available, and the agent's prompt carries a Menora block listing the managers insurance type as pending

#### Scenario: Non-Menora documents are untouched
- **WHEN** the only pending study-fund row names Meitav
- **THEN** the Menora provider is not available and no Menora block is added to the prompt

### Requirement: Menora login uses the client's national id and WhatsApp number with an SMS code
The Menora login SHALL be performed with the client's national id and the client's WhatsApp number, typed as one number (local form, no prefix split) into the site's single phone-or-email field; a WhatsApp number in international form (972…) SHALL be converted to its local form (0…) first. The code SHALL be requested by message (never by phone call), the provider's code channel SHALL be reported as SMS, and the canned "code sent" message SHALL tell the client the SMS came from מנורה מבטחים. The code SHALL be entered as six digits into the site's six code boxes and submitted with the "אישור" button. When the site rejects the code and still shows the code boxes, the platform SHALL treat it as a rejected code, clear the boxes and let the client send a new one; when the personal area does not load within the wait, the login SHALL fail with the canned login-failed message.

#### Scenario: Code is sent by SMS
- **WHEN** the worker starts a Menora login for a client whose WhatsApp number is 972501234567
- **THEN** the site receives the id and 0501234567, shows the six code boxes, and the client receives the canned message saying the code was just sent by SMS from מנורה מבטחים

#### Scenario: Wrong code can be retried
- **WHEN** the client forwards a wrong code and the site keeps the code boxes up
- **THEN** the client receives the canned rejected-code message and may send another code within the session's wait

### Requirement: Menora short annual reports are taken per sector for the tax year with the reports page's own filters
After login the platform SHALL open the personal area's reports page ("הדוחות שלי"). The page has a report type list, a sector list and a year list. Seen on the site (2026-11-24): 23 report types, among them "שנתי מקוצר / אישור מס והצהרת הון", "שנתי מפורט / אישור מס והצהרת הון", "דוח צבירות", "דוח צבירות – פטור חייב", "דוח הכנה ל-161", three quarterly reports and twelve monthly reports; and five sectors: "כל התחומים", "פנסיה", "גמל והשתלמות", "ביטוח חיים", "ביטוח בריאות". The page itself states that the tax certificate and the capital declaration are in the annual report.

The owner decided (2026-12-26) that the download runs one filter: the report type "שנתי מקוצר / אישור מס והצהרת הון", the three sectors "פנסיה", "גמל והשתלמות" and "ביטוח חיים", picked by their exact label, and the tax year, then "בצע סינון" is pressed. The platform SHALL NOT select any other report type, SHALL NOT tick "כל התחומים", and SHALL NOT tick "ביטוח בריאות". A sector list with no "פנסיה" option or no "גמל והשתלמות" option SHALL fail the download with a clear error, as today. A sector list with no "ביטוח חיים" option SHALL NOT fail the download: the platform SHALL log it and run the filter with the two other sectors. A tax year the year list does not offer SHALL fail the fetch loudly (never another year).

A filter answered with the site's no-results text SHALL end with the "no documents on the site" outcome. Otherwise every row the list shows SHALL be downloaded, except a row whose year is not the tax year, which SHALL be skipped and logged. The sector cell of a row SHALL only give the first guess of what the row is: `pension_annual` for the pension sector, `study_fund_annual` for the gemel/study-fund sector. A row of the sector "ביטוח חיים", where managers insurance is expected, has no first guess: it SHALL be downloaded, and what its file is, is decided from the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states. Every row of the tax year that is not of a health sector SHALL give its own file: the platform SHALL NOT drop a row because another row carries the same title (owner, 2026-12-26). When two rows give the same file, the second one is dropped after the download as a copy, by its content, as the requirement "Menora keeps only the files that hold the capital declaration certificate" states. The detailed annual report SHALL NOT be fetched.

#### Scenario: Short pension report for 2018
- **WHEN** the tax year is 2018 and the filter lists "דוח שנתי מקוצר 2018 — מנורה מבטחים פנסיה מקיפה — פנסיה"
- **THEN** the document is downloaded, tagged `pension_annual`, and attaches to the client's Menora pension row

#### Scenario: Two pension funds and a managers insurance policy
- **WHEN** the tax year is 2025 and the filter lists one row of the product "מנורה מבטחים פנסיה מקיפה" and one row of the product "מנורה מבטחים משלימה" in the sector "פנסיה", and one row in the sector "ביטוח חיים"
- **THEN** all three rows are downloaded: the two pension rows tagged `pension_annual`, and what the "ביטוח חיים" file is, is decided from the file

#### Scenario: Two rows with the same title
- **WHEN** the tax year is 2025 and the filter lists two rows with the same report type, year, product and sector "פנסיה"
- **THEN** both rows are downloaded, two files in all, both tagged `pension_annual`

#### Scenario: One report type of the 23
- **WHEN** the report type list offers the 23 types seen on the site
- **THEN** only "שנתי מקוצר / אישור מס והצהרת הון" is selected, and one filter is run

#### Scenario: Three sectors of the five
- **WHEN** the sector list offers the five sectors seen on the site
- **THEN** "פנסיה", "גמל והשתלמות" and "ביטוח חיים" are ticked, and "כל התחומים" and "ביטוח בריאות" are not

#### Scenario: A sector list without life insurance
- **WHEN** the sector list offers "כל התחומים", "פנסיה", "גמל והשתלמות" and "ביטוח בריאות", and no "ביטוח חיים"
- **THEN** the filter is run with "פנסיה" and "גמל והשתלמות", the missing sector is logged, and the download does not fail

#### Scenario: Study fund not held
- **WHEN** the filter lists only pension rows
- **THEN** nothing is recorded for the study fund and the pension document is still delivered

#### Scenario: No documents for the year
- **WHEN** the login worked and the filter answers "לצערנו, לא נמצאו תוצאות"
- **THEN** the session ends with the "no documents on the site" outcome and the client receives the canned Menora no-documents message, and the agent is told not to retry blindly

#### Scenario: Year the site does not list
- **WHEN** the tax year is 2004 and the year list offers 2005 to 2025 only
- **THEN** the fetch fails with the download-failed outcome and nothing is downloaded

### Requirement: A fetched kind with no Menora row creates its own checklist row
When the delivery of a Menora session holds files of a kind for which the client has no Menora row of that kind (pension: catalog type "pension or provident fund"; study fund: catalog type "study fund") in any status other than retired or not needed, the existing fetched-row creation SHALL apply with the site name "מנורה מבטחים": the client's catalog row of that type is settled as needed when it is still open or marked as not needed, otherwise a new item is added under it, named the catalog name for the tax year with "— מנורה מבטחים" appended; all fetched files of that kind attach to it; the row is marked received and verified like any fetched document; the confirmation adds one "also found … added to the list" sentence per created kind. When the client already has a Menora row of that kind, the files SHALL attach to it and no row is created.

#### Scenario: Study fund found that was not on the list
- **WHEN** the client has a pending Menora pension row, no study-fund item at all, and the fetch downloads a study-fund short annual report for the year
- **THEN** the study-fund catalog row is settled as needed with the name "אישור יתרת קרן השתלמות ליום 31.12.2025 — מנורה מבטחים", the file attaches to it and it is marked received; the confirmation says the study fund was also found at מנורה מבטחים and added to the list

#### Scenario: Menora row already exists
- **WHEN** the list holds a pending Menora pension row and the fetch finds a pension document
- **THEN** the file attaches to that row and no row is created

### Requirement: Menora downloads carry the on-site row title
Each downloaded file SHALL be the PDF the site itself serves for that row, titled "<report type> <year> — <product name>" as the row shows them (e.g. "דוח שנתי מקוצר 2018 — מנורה מבטחים פנסיה מקיפה"). The file label stored with the document SHALL be the title followed by "מנורה מבטחים" and the tax year. The WhatsApp confirmation and the email SHALL name the products fetched (הפנסיה / קרן ההשתלמות) and list the titles when more than one file was fetched.

#### Scenario: Two files delivered
- **WHEN** a pension and a study-fund short annual report for 2025 are delivered
- **THEN** each file is labelled "<its title> — מנורה מבטחים 2025", the WhatsApp line says the annual reports of the pension and the study fund were fetched from מנורה מבטחים, and the email lists both titles

### Requirement: Menora shows as built on the site-access screen
The admin site-access screen SHALL show the Menora pension and Menora study-fund cards as built once the provider is registered, with no catalog change.

#### Scenario: Built badge
- **WHEN** an admin opens the site-access screen after the change
- **THEN** the מנורה מבטחים card under pension and the מנורה מבטחים card under study funds both carry the built badge

### Requirement: Menora keeps only the files that hold the capital declaration certificate
Menora Mivtachim is a site that keeps only capital declaration files, as the shared requirement "A site that keeps only capital declaration files drops every other downloaded file" states (owner, 2026-12-26). Every file of a Menora download SHALL pass that rule first, before its product is read, before it is stored, and before its list item is chosen.

What the rule does with the files seen on the site (four short reports of pension funds, 2018 and 2025):

- The short report of a pension fund holds the words on its second page, and SHALL be kept. A client with the products "מנורה מבטחים פנסיה מקיפה" and "מנורה מבטחים משלימה" gets both files.
- A file of the sector "גמל והשתלמות" and a file of the sector "ביטוח חיים" were never seen. Each SHALL be kept when it holds the words and dropped when it does not, like any other file.

#### Scenario: Two pension funds
- **WHEN** a Menora download brings the short reports of "מנורה מבטחים פנסיה מקיפה" and of "מנורה מבטחים משלימה", and both hold the words
- **THEN** both files are kept

#### Scenario: A life insurance file without the words
- **WHEN** a row of the sector "ביטוח חיים" gives a file whose text is a risk policy report and does not hold the words
- **THEN** the file is dropped with the reason "words not found" and is not stored, and no model call is made for it

### Requirement: The sector of a Menora row does not decide what its file is
The Menora reports page lists provident funds (קופת גמל) and study funds (קרן השתלמות) under one sector, "גמל והשתלמות". The sector of a row SHALL be sent with its file and shown in the trace, and SHALL NOT decide what the file is. What every file of a Menora download is, SHALL be decided from the text of the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states. This holds for the sectors "פנסיה", "גמל והשתלמות" and "ביטוח חיים" alike.

The texts to the client and to the accountant SHALL name the products as decided from the files, not by the sector.

#### Scenario: A provident fund in the shared sector
- **WHEN** the client's list holds a waiting Menora provident fund item and no study fund item, and the download brings one file from the sector "גמל והשתלמות" that is decided as a provident fund
- **THEN** the file is attached to the provident fund item, no study fund item is created, and the confirmation does not say that a study fund report was fetched

#### Scenario: A study fund in the shared sector
- **WHEN** the download brings one file from the sector "גמל והשתלמות" that is decided as a study fund
- **THEN** the file is handled as the Menora study fund document

#### Scenario: A provident fund and a study fund in one download
- **WHEN** the download brings two files from the sector "גמל והשתלמות", one decided as a provident fund and one as a study fund
- **THEN** each file goes to the item of its own product

#### Scenario: A file of the shared sector that code does not recognise
- **WHEN** the download brings a file from the sector "גמל והשתלמות" in which code finds no mark
- **THEN** the file is not handled as a study fund, and it is kept with no item, as the shared requirement states
