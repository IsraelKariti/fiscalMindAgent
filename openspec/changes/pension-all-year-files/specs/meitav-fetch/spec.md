## MODIFIED Requirements

### Requirement: Meitav annual reports are taken per product for the tax year from the periodic-reports page
After login the platform SHALL open the personal area's periodic-reports page ("דוחות תקופתיים") and SHALL narrow it to the tax year with the page's own year picker. The page lists the account's reports in one card per product. The platform SHALL walk every card, whatever its header says, and SHALL take from each card every row whose on-site title carries the tax year as a four-digit string, whatever the title says, except:

- a quarterly report (the title holds "רבעונ");
- the detailed annual report ("דוח שנתי מפורט דצמבר <year>"), which SHALL be skipped and logged, and SHALL never be downloaded.

A row with a name the platform does not know SHALL be downloaded, not dropped. A row whose title does not carry the tax year SHALL be skipped and logged.

The header of a card SHALL only give the first guess of what its rows are: `pension_annual` when the header names a pension or provident fund (פנסיה / גמל), `study_fund_annual` when it names a study fund (השתלמות). A card with any other header SHALL NOT be skipped: its rows are downloaded, and what each file is, is decided from the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states.

Every row SHALL give its own file. The platform SHALL NOT drop a row because another row carries the same title, in another card or in the same card (owner, 2026-12-26): nobody has seen how the site shows two pension funds, and two short reports with one title may stand in one card. A client with a comprehensive and a supplementary pension fund at Meitav SHALL so get the files of both funds. When two rows give the same file, the second one is dropped after the download as a copy, by its content, as the requirement "Meitav keeps only the files that hold the capital declaration certificate" states.

A product the account does not hold simply has no card and SHALL not fail the fetch. The year picker offers only the years the account has reports for: a tax year it does not offer means the account has no reports for that year, and the fetch SHALL end with the "no documents on the site" outcome without downloading anything (never another year). Documents of the Meitav Trade (securities) area SHALL never be taken by this provider.

#### Scenario: Detailed and short pension reports for 2023
- **WHEN** the tax year is 2023 and the pension card lists "דוח שנתי מפורט דצמבר 2023" and "דוח שנתי מקוצר דצמבר 2023"
- **THEN** only "דוח שנתי מקוצר דצמבר 2023" is downloaded, tagged `pension_annual`, and attaches to the client's Meitav pension row; the detailed report is not downloaded

#### Scenario: Two pension fund cards with the same report title
- **WHEN** the tax year is 2025, the page shows two cards whose headers hold "פנסיה", and each card lists "דוח שנתי מקוצר דצמבר 2025"
- **THEN** the short report of each card is downloaded, two files in all, both tagged `pension_annual`

#### Scenario: Two rows with the same title in one card
- **WHEN** the tax year is 2025 and one card whose header holds "פנסיה" lists "דוח שנתי מקוצר דצמבר 2025" twice
- **THEN** both rows are downloaded, two files in all, both tagged `pension_annual`

#### Scenario: A row with another name
- **WHEN** the tax year is 2025 and a card lists "דוח שנתי מפורט דצמבר 2025", "דוח שנתי מקוצר דצמבר 2025" and "אישור מס 2025"
- **THEN** "דוח שנתי מקוצר דצמבר 2025" and "אישור מס 2025" are downloaded, and the detailed report is not

#### Scenario: A card with a header the platform has no word for
- **WHEN** the tax year is 2025 and the page shows a card whose header holds neither "פנסיה", "גמל" nor "השתלמות", and the card lists "דוח שנתי מקוצר דצמבר 2025"
- **THEN** the report is downloaded, and what the file is, is decided from the file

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

## ADDED Requirements

### Requirement: Meitav keeps only the files that hold the capital declaration certificate
Meitav is a site that keeps only capital declaration files, as the shared requirement "A site that keeps only capital declaration files drops every other downloaded file" states (owner, 2026-12-26). Every file of a Meitav download SHALL pass that rule first, before its product is read, before it is stored, and before its list item is chosen.

The owner's reason for this site: the download takes every card, also a card whose name nobody has seen, so a file that is of no use can arrive. The rule drops it.

What the rule does with the files seen on the site (four short reports of four clients, 2023 and 2025: three of a pension fund and one of a study fund):

- The short report "דוח שנתי מקוצר דצמבר <year>" of a pension fund and of a study fund holds the words on its last page, and SHALL be kept.
- A client with two cards of the same kind gets the file of each card, when each holds the words.
- The short report of a provident fund and of an investment provident fund was never seen. It SHALL be kept when it holds the words and dropped when it does not, like any other file.
- A file of a card with a name nobody has seen SHALL be kept when it holds the words and dropped when it does not.

#### Scenario: The short report of a pension fund
- **WHEN** a Meitav download brings "דוח שנתי מקוצר דצמבר 2025" of the card "פנסיה", and its last page holds the words
- **THEN** the file is kept

#### Scenario: Two pension cards
- **WHEN** a Meitav download brings the short report of each of two pension cards, and both hold the words
- **THEN** both files are kept

#### Scenario: A card with an unknown name and a file without the words
- **WHEN** a card with a name the platform has no word for gives a file of the tax year whose text does not hold the words
- **THEN** the file is dropped with the reason "words not found" and is not stored
