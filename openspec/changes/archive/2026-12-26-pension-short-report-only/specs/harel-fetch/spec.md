## ADDED Requirements

### Requirement: The Harel pension round takes only short report rows
In the "פנסיה" filter round of a Harel download, the platform SHALL download only the rows whose report type is a short annual report: the report type, with whitespace collapsed, holds the word "מקוצר" and does not open with the words "אישור מס" (seen on the site: "דוח תקופתי מקוצר"). It SHALL skip every other row of that round, also a stand-alone tax certificate row ("אישור מס דוח שנתי מקוצר") and a row whose report type has another wording. A skipped row SHALL be logged with its report type and SHALL never be downloaded.

The round SHALL download the short report row of every account it lists for the year: a client with two pension funds at Harel gets one file per fund.

A "פנסיה" round whose rows for the year hold no short report SHALL deliver no file. This SHALL NOT fail the session when the "גמל והשתלמות" round delivered a file. When no row at all is left in both rounds, the session SHALL end with the existing "no documents on the site" outcome.

The "גמל והשתלמות" round SHALL NOT change: it downloads the short report row and the tax certificate row of an account, as before.

#### Scenario: A pension account with three report types
- **WHEN** the "פנסיה" round lists, for one account and the tax year, the rows "דוחות תקופתיים", "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר"
- **THEN** only "דוח תקופתי מקוצר" is downloaded, and the other two rows are logged as skipped

#### Scenario: Two pension accounts
- **WHEN** the "פנסיה" round lists a row "דוח תקופתי מקוצר" for each of two accounts
- **THEN** both rows are downloaded, one file per account

#### Scenario: A pension row with another wording
- **WHEN** the "פנסיה" round lists a row whose report type holds neither "מקוצר", "מפורט" nor "מלא"
- **THEN** the row is not downloaded and its report type is logged

#### Scenario: The provident and study fund round
- **WHEN** the "גמל והשתלמות" round lists, for one account, the rows "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר"
- **THEN** both rows are downloaded, as before this change

## MODIFIED Requirements

### Requirement: The full annual report of a Harel account is not downloaded
The Harel reports page lists, per account and year, rows of several report types (seen on the site: "דוחות תקופתיים", "דוח תקופתי מקוצר", "אישור מס דוח שנתי מקוצר"). The row whose report type is "דוחות תקופתיים" is the full annual report of the account. In both filter rounds ("גמל והשתלמות" and "פנסיה") the platform SHALL skip every row whose report type, with whitespace collapsed, is exactly "דוחות תקופתיים", or holds the word "מפורט" or the word "מלא" as a whole word. A skipped row SHALL be logged and SHALL never be downloaded. In the "גמל והשתלמות" round every other row the filters list SHALL be downloaded as before: a report type worded in any other way SHALL NOT be dropped. In the "פנסיה" round the rows that are downloaded are stated in the requirement "The Harel pension round takes only short report rows".

The skipped rows SHALL NOT take part in the product read of an account, in the delivery, or in the client-facing texts. An account whose only row for the year is the full annual report SHALL deliver no file. When no row at all is left in both rounds, the session SHALL end with the existing "no documents on the site" outcome.

#### Scenario: Account with three report types
- **WHEN** the "גמל והשתלמות" round lists, for account 167211295 and the tax year, the rows "דוחות תקופתיים", "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר"
- **THEN** "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר" are downloaded, "דוחות תקופתיים" is not, and the account's product is read from the two downloaded files

#### Scenario: Pension round
- **WHEN** the "פנסיה" round lists "דוחות תקופתיים" and "דוח תקופתי מקוצר" for one account
- **THEN** only "דוח תקופתי מקוצר" is downloaded

#### Scenario: A report type with another wording
- **WHEN** the "גמל והשתלמות" round lists a row whose report type is none of the three known names and holds neither "מפורט" nor "מלא"
- **THEN** the row is downloaded as before

#### Scenario: Only the full report exists
- **WHEN** the login worked and the only rows both rounds list for the tax year are of the type "דוחות תקופתיים"
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome
