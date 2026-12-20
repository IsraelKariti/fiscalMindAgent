## ADDED Requirements

### Requirement: The full annual report of a Harel account is not downloaded
The Harel reports page lists, per account and year, rows of several report types (seen on the site: "דוחות תקופתיים", "דוח תקופתי מקוצר", "אישור מס דוח שנתי מקוצר"). The row whose report type is "דוחות תקופתיים" is the full annual report of the account. In both filter rounds ("גמל והשתלמות" and "פנסיה") the platform SHALL skip every row whose report type, with whitespace collapsed, is exactly "דוחות תקופתיים", or holds the word "מפורט" or the word "מלא" as a whole word. A skipped row SHALL be logged and SHALL never be downloaded. Every other row the filters list SHALL be downloaded as before: a report type worded in any other way SHALL NOT be dropped.

The skipped rows SHALL NOT take part in the product read of an account, in the delivery, or in the client-facing texts. An account whose only row for the year is the full annual report SHALL deliver no file. When no row at all is left in both rounds, the session SHALL end with the existing "no documents on the site" outcome.

#### Scenario: Account with three report types
- **WHEN** the "גמל והשתלמות" round lists, for account 167211295 and the tax year, the rows "דוחות תקופתיים", "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר"
- **THEN** "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר" are downloaded, "דוחות תקופתיים" is not, and the account's product is read from the two downloaded files

#### Scenario: Pension round
- **WHEN** the "פנסיה" round lists "דוחות תקופתיים" and "דוח תקופתי מקוצר" for one account
- **THEN** only "דוח תקופתי מקוצר" is downloaded

#### Scenario: A report type with another wording
- **WHEN** a round lists a row whose report type is none of the three known names and holds neither "מפורט" nor "מלא"
- **THEN** the row is downloaded as before

#### Scenario: Only the full report exists
- **WHEN** the login worked and the only rows both rounds list for the tax year are of the type "דוחות תקופתיים"
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome

## MODIFIED Requirements

### Requirement: The product of a Harel account in the shared group is read from its files
The Harel reports page lists provident funds (קופת גמל) and study funds (קרן השתלמות) in one group, "גמל והשתלמות", and shows no product per account. For every file downloaded from that group, the platform SHALL decide the product from the content of the downloaded files, before it chooses the list item of the file. The platform SHALL NOT decide the product from the group alone.

The product SHALL be decided per account number: when the content of one file of an account shows that the account is a provident fund or a study fund, every file of that account in the same download SHALL get that product. A file with no account number SHALL be decided on its own.

Files downloaded from the "פנסיה" group SHALL stay the pension / provident kind without a read.

#### Scenario: A provident fund account
- **WHEN** the download from the "גמל והשתלמות" group holds two files of account 167211295 for 2025, and the tax certificate among them is titled "אישור מס עבור קופת גמל"
- **THEN** both files are handled as the Harel pension / provident kind, and none of them is handled as a study fund

#### Scenario: A study fund account
- **WHEN** the "גמל והשתלמות" group lists two files of one account, and their content shows a study fund
- **THEN** both files are handled as the Harel study fund kind, as before this change

#### Scenario: One provident fund and one study fund in the same download
- **WHEN** the group lists files of account A, a provident fund, and files of account B, a study fund
- **THEN** the files of account A are handled as the pension / provident kind and the files of account B as the study fund kind

#### Scenario: Only one file of the account shows the product
- **WHEN** an account has two files, the first is read as another document type and the second is read as a provident fund
- **THEN** both files of the account are handled as the pension / provident kind

#### Scenario: Files of the pension group
- **WHEN** a file comes from the "פנסיה" group
- **THEN** it is handled as the pension / provident kind and its content is not read for this decision
