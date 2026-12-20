# migdal-fetch Specification

## Purpose

Governs the Migdal (מגדל) document-fetch provider: how the platform logs in to "מגדל שלי" on the client's behalf, which of the client's documents it takes for a tax year, and what the client and accountant receive.

## Requirements

### Requirement: Migdal fetch offers pension and study-fund annual documents in one login
The platform SHALL register a fetch provider with id `migdal` and site name "מגדל" that offers two document types: `pension_annual` and `study_fund_annual`. A required-document row SHALL count as the Migdal pension document when its name mentions Migdal (מגדל / מקפת / Migdal, any case) and a pension or provident fund (פנסיה, גמל or מקפת) and not a study fund; it SHALL count as the Migdal study-fund document when its name mentions Migdal and קרן השתלמות / השתלמות. The fetch SHALL be offerable when at least one of the two kinds has a pending row. The client's consent is to the fetch itself, not per document type: one login SHALL always search both products for the tax year, whatever the checklist holds, and the agent's prompt block for Migdal SHALL say so (the document-keys field is ignored for Migdal).

#### Scenario: Pending Migdal pension makes the fetch offerable
- **WHEN** a client with a resolvable national id and a WhatsApp number has a pending required document named "אישור יתרה בקופת גמל / קרן פנסיה ליום 31.12.2025 — מגדל מקפת"
- **THEN** the Migdal provider is available, the agent's prompt carries a Migdal block listing the pension type as pending, and the agent may offer the fetch instead of asking for an upload

#### Scenario: Only the study fund is on the list
- **WHEN** the client has a pending Migdal study-fund row and no Migdal pension row, and agrees to the fetch
- **THEN** the session's document set is still both kinds, and the site's pension annual documents for the year are downloaded as well

#### Scenario: Non-Migdal documents are untouched
- **WHEN** the only pending study-fund row names Harel
- **THEN** the Migdal provider is not available and no Migdal block is added to the prompt

### Requirement: Migdal login uses the client's national id with an SMS code to the number registered at Migdal
The Migdal login SHALL be performed with the client's national id only, typed into the login form's id field with the code channel left on "נייד" (SMS). No phone number SHALL be sent to the site: Migdal sends the code to the mobile number it holds for that id. The provider's code channel SHALL be reported as SMS, and the canned "code sent" message SHALL tell the client the SMS went to the mobile number registered at Migdal. The code SHALL be entered as six single digits into the site's six code boxes and submitted with the same "המשך" button. When the site rejects the code and still shows the code boxes, the platform SHALL treat it as a rejected code, clear the boxes and let the client send a new one; when the personal area ("מגדל שלי" lobby) does not load within the wait, the login SHALL fail with the canned login-failed message.

#### Scenario: Code is sent by SMS to the registered number
- **WHEN** the worker starts a Migdal login for a client who agreed
- **THEN** the site shows the six code boxes and the client receives the canned message saying the code was just sent by SMS from מגדל to the mobile number registered there

#### Scenario: Wrong code can be retried
- **WHEN** the client forwards a wrong code and the site keeps the code boxes up
- **THEN** the client receives the canned rejected-code message and may send another code within the session's wait

### Requirement: Migdal documents are taken per report type and product with the site's own filters
After login the platform SHALL open the reports page "הדוחות והאישורים שלי" and SHALL run two annual-report filter rounds, in this order: report type "דוח שנתי מקוצר" with product "פנסיה", then "דוח שנתי מקוצר" with "השתלמות". Each round SHALL pick the report type and the product by their visible labels in the page's dropdowns, pick the year by the rule below and press "הצג אישור". A product label the site does not offer for that report type (the product list is per account) SHALL end that round with nothing, not fail the fetch.

These two rounds SHALL be the only searches of the fetch. The report type "דוח שנתי" (the full annual report) SHALL never be selected and no file of that report type SHALL be downloaded. The report type "אישור מס" SHALL never be selected and no file of that report type SHALL be downloaded: the tax certificate is a part of the short annual report, not a document of its own.

The year SHALL be picked as follows. When the tax year is an option of the year dropdown, that option SHALL be selected. When it is not an option and the dropdown offers "כל השנים", "כל השנים" SHALL be selected. When the dropdown offers neither, the round SHALL end with nothing. A missing year SHALL never fail the fetch and SHALL never cause another year's document to be downloaded.

A round answered with "לא מצאנו נתונים לתצוגה" SHALL append nothing. Otherwise the rows the list shows SHALL be downloaded, tagged `pension_annual` for the פנסיה round and `study_fund_annual` for the השתלמות round, subject to the title check, which is the same for every search: only a row whose on-site title carries the tax year as a four-digit number SHALL be taken, wherever in the title the year stands; a title where those four digits are part of a longer number does not carry the year; every other row SHALL be skipped and logged. In a round searched with "כל השנים" the title is the only thing that tells the year. Rows with the same title within one kind SHALL be downloaded once. A list with a single result (the site then shows no results count) SHALL be read like any other list. Health-insurance reports (product "בריאות") SHALL never be requested.

When the login worked and neither round delivered a document, the session SHALL end with the "no documents on the site" outcome.

#### Scenario: Full and short pension reports for 2024
- **WHEN** the tax year is 2024, the "דוח שנתי מקוצר" / "פנסיה" round lists "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024", and the site also holds "דוח שנתי לעמית- מקפת אישית - לשנת 2024" under the report type "דוח שנתי"
- **THEN** only the short report is downloaded and tagged `pension_annual`, it attaches to the client's Migdal pension row, and the full report is not downloaded

#### Scenario: The full report type is never searched
- **WHEN** the two short-report rounds have run and the report-type dropdown also offers "דוח שנתי"
- **THEN** the fetch ends without selecting "דוח שנתי", and the delivery holds short annual reports only

#### Scenario: Study fund not held
- **WHEN** the product dropdown for "דוח שנתי מקוצר" offers "פנסיה" and "בריאות" but not "השתלמות"
- **THEN** the study-fund round appends nothing and the pension document is still delivered

#### Scenario: The tax certificate type is never searched
- **WHEN** the two short-report rounds have run and the report-type dropdown also offers "אישור מס"
- **THEN** the fetch ends without selecting "אישור מס", and the delivery holds the annual reports only

#### Scenario: Year the site does not list
- **WHEN** the tax year is 2016, the year dropdown offers "כל השנים" and 2019 to 2026, and the "דוח שנתי מקוצר" / "פנסיה" search with "כל השנים" lists "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2016"
- **THEN** the round is searched with "כל השנים", that document is downloaded and tagged `pension_annual`, and the fetch does not fail

#### Scenario: All-years list holds other years
- **WHEN** the tax year is 2016 and a round searched with "כל השנים" lists reports titled "לשנת 2020", "לשנת 2017" and "לשנת 2016"
- **THEN** only the report titled "לשנת 2016" is downloaded and the others are skipped

#### Scenario: The year stands elsewhere in the title
- **WHEN** the tax year is 2016 and a round searched with "כל השנים" lists a report titled "דוח שנתי מקוצר 2016 לעמית - מקפת אישית"
- **THEN** that report is downloaded, although the title does not read "לשנת 2016"

#### Scenario: The digits are part of a longer number
- **WHEN** the tax year is 2016 and a listed title holds "120165" and no other number
- **THEN** that row is skipped

#### Scenario: All-years list has nothing for the year
- **WHEN** the tax year is 2012 and every round searched with "כל השנים" lists only reports of other years or answers "לא מצאנו נתונים לתצוגה"
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome

#### Scenario: Single result
- **WHEN** a round's search finds exactly one report and the page shows "תהליך הפקת האישור הסתיים בהצלחה" with one row and no results count
- **THEN** that row is read and downloaded like a row of a longer list

#### Scenario: No documents in any round
- **WHEN** the login worked and every round answered "לא מצאנו נתונים לתצוגה", had no matching product or held no row for the tax year
- **THEN** the session ends with the "no documents on the site" outcome and the client receives the canned Migdal no-documents message, and the agent is told not to retry blindly

### Requirement: A fetched kind with no Migdal row creates its own checklist row
When the delivery of a Migdal session holds files of a kind for which the client has no Migdal row of that kind (pension: catalog type "pension or provident fund"; study fund: catalog type "study fund") in any status other than retired or not needed, the existing fetched-row creation SHALL apply with the site name "מגדל": the client's catalog row of that type is settled as needed when it is still open or marked as not needed, otherwise a new item is added under it, named the catalog name for the tax year with "— מגדל" appended; all fetched files of that kind attach to it; the row is marked received and verified like any fetched document; the confirmation adds one "also found … added to the list" sentence per created kind. When the client already has a Migdal row of that kind, the files SHALL attach to it and no row is created.

#### Scenario: Pension found that was not on the list
- **WHEN** the client has a pending Migdal study-fund row, no pension item at all, and the fetch downloads the short pension report for the year
- **THEN** the pension catalog row is settled as needed with the name "אישור יתרה בקופת גמל / קרן פנסיה ליום 31.12.2024 — מגדל", the file attaches to it and it is marked received; the confirmation says the pension was also found at מגדל and added to the list

#### Scenario: Migdal row already exists
- **WHEN** the list holds a pending Migdal pension row and the fetch finds pension documents
- **THEN** the files attach to that row and no row is created

### Requirement: Migdal downloads carry the on-site report title
Each downloaded file SHALL be the PDF the site itself serves for that row, with the row's on-site title (whitespace collapsed) kept as the document title. The file label stored with the document SHALL be the title followed by "מגדל" and the tax year. The WhatsApp confirmation and the email SHALL name the products fetched (הפנסיה / קרן ההשתלמות) and list the titles when more than one file was fetched. The wording SHALL always call the files annual reports ("דוח שנתי" / "דוחות שנתיים"). The description of the two offered Migdal document types SHALL name the short annual report, SHALL NOT name the full annual report, and SHALL NOT name a tax certificate.

#### Scenario: Two pension files delivered
- **WHEN** the client holds two pension accounts at Migdal and the short annual reports "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024" and "דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2024" are delivered for the pension
- **THEN** the files are labelled "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024 — מגדל 2024" and "דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2024 — מגדל 2024", the WhatsApp line says two annual reports of the pension were fetched from מגדל, and the email lists both titles

#### Scenario: Tax certificate among the files
- **WHEN** a Migdal fetch delivers the short pension report of 2024 and the site also offers "אישור מס לשנת 2024 עבור מקפת אישית"
- **THEN** no delivered file is titled "אישור מס …", and the WhatsApp line and the email call the file an annual report

#### Scenario: Offered document description
- **WHEN** the agent's prompt lists the Migdal pension and study-fund document types
- **THEN** each description names the short annual report, and does not hold the words "מלא" or "אישור מס"

### Requirement: Migdal shows as built on the site-access screen
The admin site-access screen SHALL show the Migdal pension and Migdal study-fund cards as built once the provider is registered, with no catalog change.

#### Scenario: Built badge
- **WHEN** an admin opens the site-access screen after the change
- **THEN** the מגדל card under pension and the מגדל card under study funds both carry the built badge
