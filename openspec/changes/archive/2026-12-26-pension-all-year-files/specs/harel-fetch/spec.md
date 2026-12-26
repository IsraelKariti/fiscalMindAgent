## MODIFIED Requirements

### Requirement: The full annual report of a Harel account is not downloaded
The Harel reports page lists, per account and year, rows of several report types (seen on the site: "דוחות תקופתיים", "דוח תקופתי מקוצר", "אישור מס דוח שנתי מקוצר"). The row whose report type is "דוחות תקופתיים" is the full annual report of the account. In the search of the download the platform SHALL skip every row whose report type, with whitespace collapsed, is exactly "דוחות תקופתיים", or holds the word "מפורט" or the word "מלא" as a whole word. A skipped row SHALL be logged and SHALL never be downloaded. Every other row SHALL be downloaded, as the requirement "Harel documents are taken in three searches, one per named section" states: a report type worded in any other way SHALL NOT be dropped.

The skipped rows SHALL NOT take part in the product read of an account, in the delivery, or in the client-facing texts. An account whose only row for the year is the full annual report SHALL deliver no file. When no row at all is left to download, the session SHALL end with the existing "no documents on the site" outcome.

#### Scenario: Account with three report types
- **WHEN** the search of "גמל והשתלמות" lists, for account 167211295 and the tax year, the rows "דוחות תקופתיים", "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר"
- **THEN** "אישור מס דוח שנתי מקוצר" and "דוח תקופתי מקוצר" are downloaded, "דוחות תקופתיים" is not, and the account's product is read from the two downloaded files

#### Scenario: Pension round
- **WHEN** the search of "פנסיה" lists "דוחות תקופתיים" and "דוח תקופתי מקוצר" for one account
- **THEN** only "דוח תקופתי מקוצר" is downloaded

#### Scenario: A report type with another wording
- **WHEN** a search lists a row whose report type is none of the three known names and holds neither "מפורט" nor "מלא"
- **THEN** the row is downloaded as before

#### Scenario: Only the full report exists
- **WHEN** the login worked and the only rows the three searches list for the tax year are of the type "דוחות תקופתיים"
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome

## ADDED Requirements

### Requirement: Harel documents are taken in three searches, one per named section
The Harel reports page has a section filter. Seen on the site (2026-12-20): "הכל", "שיניים", "גמל והשתלמות", "פוליסות בריאות", "פוליסות חיים", "פנסיה", "פוליסות בריאות קבוצתיות". The owner decided (2026-12-26) that the download searches three of these sections by name, and not the "all sections" choice: "גמל והשתלמות", "פנסיה" and "פוליסות חיים". Managers insurance of Harel sits in "פוליסות חיים". The platform SHALL NOT search any other section.

The platform SHALL run the three searches in this order: "גמל והשתלמות", "פנסיה", "פוליסות חיים". For each search it SHALL choose the section option whose label holds the section name, set the period filter to the yearly choice and the year filter to the tax year, start the search, and wait until every row of the table shows that section and that year. The yearly choice is the site's own way to leave out quarterly reports. A year the filter does not offer SHALL fail the download with a clear error, as today.

A section list with no option for "גמל והשתלמות" or for "פנסיה" SHALL fail the download with an error that lists the labels seen, as today. A section list with no option for "פוליסות חיים" SHALL NOT fail the download: the platform SHALL log it, skip that search, and deliver the files of the other two searches.

In each search the platform SHALL walk every result page and SHALL download every row, except the rows the requirement "The full annual report of a Harel account is not downloaded" skips. It SHALL NOT pick a row by its report type name. A document the site lists in two searches SHALL be downloaded once. A search whose table is empty means the client has no document in that section; the session ends with the "no documents on the site" outcome only when no search brought a file.

Every downloaded row SHALL carry its section as the site prints it, its report type, and its account or policy number when the site shows one. The first guess of what a row is SHALL come from its search: "גמל והשתלמות" is the shared group of study funds and provident funds, handled as before; "פנסיה" is a pension fund, handled as before. A row of "פוליסות חיים" has no first guess, and what its file is, is decided from the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states: a managers insurance file is filed as "Managers insurance is a product of a download" states, and a file of life insurance with no savings is left out as "A downloaded file that is no document of the list is left out" states.

The Harel fetch provider SHALL offer a third document type, managers insurance. A list item SHALL count as the Harel managers insurance document when its name mentions Harel (הראל / Harel, any case) and managers insurance or a savings policy (ביטוח מנהלים or פוליס).

#### Scenario: A client with a study fund, a pension fund and managers insurance
- **WHEN** the tax year is 2025 and each of the three searches lists the rows "דוחות תקופתיים", "דוח תקופתי מקוצר" and "אישור מס דוח שנתי מקוצר"
- **THEN** six rows are downloaded ("דוח תקופתי מקוצר" and "אישור מס דוח שנתי מקוצר" of each search), the three "דוחות תקופתיים" rows are not, and the two files of "פוליסות חיים" are decided from their content

#### Scenario: No life policy
- **WHEN** the search of "פוליסות חיים" answers with an empty table, and the other two searches list rows
- **THEN** the files of the other two searches are delivered, and the download does not fail

#### Scenario: The section list has no life policies option
- **WHEN** the section list offers "גמל והשתלמות" and "פנסיה" and no option whose label holds "פוליסות חיים"
- **THEN** the two searches run as today, the missing option is logged, and the download does not fail

#### Scenario: A life policy with no savings
- **WHEN** the search of "פוליסות חיים" brings a file whose text shows life insurance with no savings
- **THEN** the file is left out, as the shared requirement states

#### Scenario: Sections that are never searched
- **WHEN** the client has documents in the sections "פוליסות בריאות" and "שיניים"
- **THEN** no search is run for these sections and none of their rows is downloaded

#### Scenario: Two pension funds
- **WHEN** the search of "פנסיה" lists a short report row and a tax certificate row for each of two accounts
- **THEN** all four rows are downloaded as the pension kind

#### Scenario: Results on several pages
- **WHEN** one search answers with 23 rows on three result pages
- **THEN** every page is walked, and every row that is not dropped is downloaded once

### Requirement: Harel keeps only the files that hold the capital declaration certificate
Harel is a site that keeps only capital declaration files, as the shared requirement "A site that keeps only capital declaration files drops every other downloaded file" states (owner, 2026-12-26: a short report that does not hold the certificate is of no use to the accountant). Every file of a Harel download SHALL pass that rule first, before its product is read, before it is stored, and before its list item is chosen.

What the rule does with the files seen on the site:

- The tax certificate file of the section "גמל והשתלמות" (report type "אישור מס דוח שנתי מקוצר") holds the words, and SHALL be kept. Its title "אישור מס עבור <product>" still gives the product of the fund.
- The short report of an account of the section "גמל והשתלמות" (report type "דוח תקופתי מקוצר") does not hold the words, and SHALL be dropped. It is never stored. So a study fund or a provident fund item of Harel gets its tax certificate file only.
- The short report of the section "פנסיה" holds the words (seen on the second page of the file), and SHALL be kept.
- A file of the section "פוליסות חיים" SHALL be kept only when it holds the words. A file of life insurance with no savings does not hold them, and SHALL be dropped with no model call.

The product of every kept file SHALL then be read as today, and as the shared requirements of this change state for a file of "פוליסות חיים".

An item whose only kept file is the tax certificate file SHALL be checked from that file alone. When the file check does not approve the item from it, the item stays open and the conversation goes on as for any item whose file was not approved.

#### Scenario: A study fund with three accounts
- **WHEN** the search of "גמל והשתלמות" brings one tax certificate file that holds the words and three short reports that do not
- **THEN** the tax certificate file is kept and attached to the study fund item, and the three short reports are dropped and not stored

#### Scenario: A pension fund
- **WHEN** the search of "פנסיה" brings one short report whose second page holds "אישור מס להצהרת הון:"
- **THEN** the file is kept and attached to the pension fund item

#### Scenario: A life policy with no savings
- **WHEN** the search of "פוליסות חיים" brings a file whose text does not hold the words
- **THEN** the file is dropped with the reason "words not found", and no model reads it

#### Scenario: No file holds the words
- **WHEN** every file of a Harel download is dropped by this rule
- **THEN** the session ends with the "no documents on the site" outcome
