## MODIFIED Requirements

### Requirement: Meitav annual reports are taken per product for the tax year from the periodic-reports page
After login the platform SHALL open the personal area's periodic-reports page ("דוחות תקופתיים") and SHALL narrow it to the tax year with the page's own year picker. The page lists the account's reports in one card per product; the platform SHALL walk every card and take, from each, the short annual report of the tax year ("דוח שנתי מקוצר דצמבר <year>"). The detailed annual report ("דוח שנתי מפורט דצמבר <year>") SHALL be skipped and logged, and SHALL never be downloaded. Quarterly reports ("דוח רבעוני …") SHALL be skipped. A report SHALL be tagged `pension_annual` when its card is a pension or provident fund (פנסיה / גמל) and `study_fund_annual` when its card is a study fund (השתלמות); a card of any other product SHALL be skipped and logged. A product the account does not hold simply has no card and SHALL not fail the fetch. The year picker offers only the years the account has reports for: a tax year it does not offer means the account has no reports for that year, and the fetch SHALL end with the "no documents on the site" outcome without downloading anything (never another year). A listed report whose on-site title does not carry the tax year as a four-digit string SHALL be skipped and logged. Reports with the same title within one kind SHALL be downloaded once, with one exception: every card whose header names a pension fund (the header holds "פנסיה") SHALL give its own short annual report, also when another pension fund card lists a report with the same title. A client with a comprehensive and a supplementary pension fund at Meitav SHALL so get one file per fund. A card whose header names a provident fund (גמל) and no pension fund SHALL keep the rule of one download per title, as before. Documents of the Meitav Trade (securities) area SHALL never be taken by this provider.

#### Scenario: Detailed and short pension reports for 2023
- **WHEN** the tax year is 2023 and the pension card lists "דוח שנתי מפורט דצמבר 2023" and "דוח שנתי מקוצר דצמבר 2023"
- **THEN** only "דוח שנתי מקוצר דצמבר 2023" is downloaded, tagged `pension_annual`, and attaches to the client's Meitav pension row; the detailed report is not downloaded

#### Scenario: Two pension fund cards with the same report title
- **WHEN** the tax year is 2025, the page shows two cards whose headers hold "פנסיה", and each card lists "דוח שנתי מקוצר דצמבר 2025"
- **THEN** the short report of each card is downloaded, two files in all, both tagged `pension_annual`

#### Scenario: A provident fund card after a pension fund card
- **WHEN** the page shows a card whose header holds "פנסיה" and a card whose header holds "גמל" and not "פנסיה", and both list "דוח שנתי מקוצר דצמבר 2025"
- **THEN** the report of the pension fund card is downloaded, and the report of the provident fund card is handled as before this change

#### Scenario: Quarterly reports are left alone
- **WHEN** the year picker is on 2026 by default and the pension card lists "דוח רבעוני ספטמבר 2026"
- **THEN** the platform switches the picker to the tax year and the quarterly report is never downloaded

#### Scenario: Study fund not held
- **WHEN** the account shows a pension card and no study-fund card
- **THEN** the pension report is delivered and nothing is recorded for the study fund

#### Scenario: Year the account has no reports for
- **WHEN** the tax year is 2016 and the year picker offers 2018 to 2023 and 2026 only
- **THEN** nothing is downloaded, the session ends with the "no documents on the site" outcome, the client receives the canned Meitav no-documents message, and the agent is told not to retry blindly

#### Scenario: Year offered but only quarterly reports listed
- **WHEN** the tax year is offered and every card lists only quarterly reports for it
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome

#### Scenario: Year offered but only the detailed report listed
- **WHEN** the tax year is offered and every card lists, for it, only "דוח שנתי מפורט דצמבר <year>"
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome
