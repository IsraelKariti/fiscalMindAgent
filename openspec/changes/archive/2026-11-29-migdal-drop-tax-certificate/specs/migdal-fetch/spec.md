## MODIFIED Requirements

### Requirement: Migdal documents are taken per report type and product with the site's own filters
After login the platform SHALL open the reports page "הדוחות והאישורים שלי" and SHALL run four annual-report filter rounds, in this order: report type "דוח שנתי" with product "פנסיה", "דוח שנתי" with "השתלמות", "דוח שנתי מקוצר" with "פנסיה", "דוח שנתי מקוצר" with "השתלמות". Each round SHALL pick the report type and the product by their visible labels in the page's dropdowns, pick the year by the rule below and press "הצג אישור". A product label the site does not offer for that report type (the product list is per account) SHALL end that round with nothing, not fail the fetch.

These four rounds SHALL be the only searches of the fetch. The report type "אישור מס" SHALL never be selected and no file of that report type SHALL be downloaded: the tax certificate is a part of the short annual report, not a document of its own.

The year SHALL be picked as follows. When the tax year is an option of the year dropdown, that option SHALL be selected. When it is not an option and the dropdown offers "כל השנים", "כל השנים" SHALL be selected. When the dropdown offers neither, the round SHALL end with nothing. A missing year SHALL never fail the fetch and SHALL never cause another year's document to be downloaded.

A round answered with "לא מצאנו נתונים לתצוגה" SHALL append nothing. Otherwise the rows the list shows SHALL be downloaded, tagged `pension_annual` for the פנסיה rounds and `study_fund_annual` for the השתלמות rounds, subject to the title check, which is the same for every search: only a row whose on-site title carries the tax year as a four-digit number SHALL be taken, wherever in the title the year stands; a title where those four digits are part of a longer number does not carry the year; every other row SHALL be skipped and logged. In a round searched with "כל השנים" the title is the only thing that tells the year. Rows with the same title within one kind SHALL be downloaded once. A list with a single result (the site then shows no results count) SHALL be read like any other list. Health-insurance reports (product "בריאות") SHALL never be requested.

When the login worked and none of the four rounds delivered a document, the session SHALL end with the "no documents on the site" outcome.

#### Scenario: Full and short pension reports for 2024
- **WHEN** the tax year is 2024 and the "דוח שנתי" / "פנסיה" round lists "דוח שנתי לעמית- מקפת אישית - לשנת 2024" and the "דוח שנתי מקוצר" / "פנסיה" round lists "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024"
- **THEN** both documents are downloaded and tagged `pension_annual`, and both files attach to the client's Migdal pension row

#### Scenario: Study fund not held
- **WHEN** the product dropdown for "דוח שנתי" offers "פנסיה" and "בריאות" but not "השתלמות"
- **THEN** the study-fund rounds append nothing and the pension documents are still delivered

#### Scenario: The tax certificate type is never searched
- **WHEN** the four annual-report rounds have run and the report-type dropdown also offers "אישור מס"
- **THEN** the fetch ends without selecting "אישור מס", and the delivery holds the annual reports only

#### Scenario: Year the site does not list
- **WHEN** the tax year is 2016, the year dropdown offers "כל השנים" and 2019 to 2026, and the "דוח שנתי" / "פנסיה" search with "כל השנים" lists "דוח שנתי לעמית- מקפת אישית - לשנת 2016"
- **THEN** the round is searched with "כל השנים", that document is downloaded and tagged `pension_annual`, and the fetch does not fail

#### Scenario: All-years list holds other years
- **WHEN** the tax year is 2016 and a round searched with "כל השנים" lists reports titled "לשנת 2020", "לשנת 2017" and "לשנת 2016"
- **THEN** only the report titled "לשנת 2016" is downloaded and the others are skipped

#### Scenario: The year stands elsewhere in the title
- **WHEN** the tax year is 2016 and a round searched with "כל השנים" lists a report titled "דוח שנתי 2016 לעמית - מקפת אישית"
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

### Requirement: Migdal downloads carry the on-site report title
Each downloaded file SHALL be the PDF the site itself serves for that row, with the row's on-site title (whitespace collapsed) kept as the document title. The file label stored with the document SHALL be the title followed by "מגדל" and the tax year. The WhatsApp confirmation and the email SHALL name the products fetched (הפנסיה / קרן ההשתלמות) and list the titles when more than one file was fetched. The wording SHALL always call the files annual reports ("דוח שנתי" / "דוחות שנתיים"). The description of the two offered Migdal document types SHALL name the full annual report and the short annual report, and SHALL NOT name a tax certificate.

#### Scenario: Two pension files delivered
- **WHEN** "דוח שנתי לעמית- מקפת אישית - לשנת 2024" and "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024" are delivered for the pension
- **THEN** the files are labelled "דוח שנתי לעמית- מקפת אישית - לשנת 2024 — מגדל 2024" and "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024 — מגדל 2024", the WhatsApp line says two annual reports of the pension were fetched from מגדל, and the email lists both titles

#### Scenario: Tax certificate among the files
- **WHEN** a Migdal fetch delivers the full and the short pension report of 2024 and the site also offers "אישור מס לשנת 2024 עבור מקפת אישית"
- **THEN** no delivered file is titled "אישור מס …", and the WhatsApp line and the email call the two files annual reports

#### Scenario: Offered document description
- **WHEN** the agent's prompt lists the Migdal pension and study-fund document types
- **THEN** each description names the full annual report and the short annual report, and does not hold the words "אישור מס"

## REMOVED Requirements

### Requirement: Migdal tax certificates are taken for the pension and the study fund
**Reason**: The owner's rule (2026-11-29): the tax certificate is a paragraph inside the short annual report, not a document or a file of its own. The separate search also failed a production fetch on 2026-11-29 and lost the annual reports found before it.
**Migration**: None needed. The short annual report, which the fetch already downloads, carries the tax certificate. Files a past fetch delivered under an "אישור מס …" title stay on their checklist rows.
