## MODIFIED Requirements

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

### Requirement: Phoenix downloads carry the on-site report name
Each downloaded file SHALL be the PDF the site itself serves for that row, with its on-site report name kept as the document title. The file label stored with the document SHALL be the report name followed by "הפניקס" and the tax year. The WhatsApp confirmation and the email SHALL name the products fetched (הפנסיה / קרן ההשתלמות) and list the report names when more than one file was fetched.

#### Scenario: Two study-fund files delivered
- **WHEN** the client holds two study funds at Phoenix and two rows named "דוח שנתי מקוצר ואישור מס 2024" are delivered for the study fund
- **THEN** both files are labelled "דוח שנתי מקוצר ואישור מס 2024 — הפניקס 2024", the WhatsApp line says the study-fund documents were fetched from הפניקס, and the email lists both names
