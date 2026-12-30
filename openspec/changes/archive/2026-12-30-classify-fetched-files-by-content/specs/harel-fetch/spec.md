## MODIFIED Requirements

### Requirement: Harel documents are taken in three searches, one per named section
The Harel reports page has a section filter. Seen on the site (2026-12-20): "הכל", "שיניים", "גמל והשתלמות", "פוליסות בריאות", "פוליסות חיים", "פנסיה", "פוליסות בריאות קבוצתיות". The owner decided (2026-12-26) that the download searches three of these sections by name, and not the "all sections" choice: "גמל והשתלמות", "פנסיה" and "פוליסות חיים". Managers insurance of Harel sits in "פוליסות חיים". The platform SHALL NOT search any other section.

The platform SHALL run the three searches in this order: "גמל והשתלמות", "פנסיה", "פוליסות חיים". For each search it SHALL choose the section option whose label holds the section name, set the period filter to the yearly choice and the year filter to the tax year, start the search, and wait until every row of the table shows that section and that year. The yearly choice is the site's own way to leave out quarterly reports. A year the filter does not offer SHALL fail the download with a clear error, as today.

A section list with no option for "גמל והשתלמות" or for "פנסיה" SHALL fail the download with an error that lists the labels seen, as today. A section list with no option for "פוליסות חיים" SHALL NOT fail the download: the platform SHALL log it, skip that search, and deliver the files of the other two searches.

In each search the platform SHALL walk every result page and SHALL download every row, except the rows the requirement "The full annual report of a Harel account is not downloaded" skips. It SHALL NOT pick a row by its report type name. A document the site lists in two searches SHALL be downloaded once. A search whose table is empty means the client has no document in that section; the session ends with the "no documents on the site" outcome only when no search brought a file.

Every downloaded row SHALL carry its section as the site prints it, its report type, and its account or policy number when the site shows one. The search a row came from SHALL NOT decide what its file is. What the file of every row is, in all three searches, is decided from the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states: a file of an account takes the product that the files of that account number show, a managers insurance file is filed as "Managers insurance is a product of a download" states, and a file of life insurance with no savings is left out as "A downloaded file that is no document of the list is left out" states.

The Harel fetch provider SHALL offer a third document type, managers insurance. A list item SHALL count as the Harel managers insurance document when its name mentions Harel (הראל / Harel, any case) and managers insurance or a savings policy (ביטוח מנהלים or פוליס).

#### Scenario: A client with a study fund, a pension fund and managers insurance
- **WHEN** the tax year is 2025 and each of the three searches lists the rows "דוחות תקופתיים", "דוח תקופתי מקוצר" and "אישור מס דוח שנתי מקוצר"
- **THEN** six rows are downloaded ("דוח תקופתי מקוצר" and "אישור מס דוח שנתי מקוצר" of each search), the three "דוחות תקופתיים" rows are not, and all six files are decided from their content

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
- **THEN** all four rows are downloaded, and what each file is, is decided from the files of its account

#### Scenario: A study fund file in the pension search
- **WHEN** the search of "פנסיה" brings a file whose text holds the title "אישור מס עבור קרן השתלמות"
- **THEN** the file is decided as a study fund, whatever its search was

#### Scenario: Results on several pages
- **WHEN** one search answers with 23 rows on three result pages
- **THEN** every page is walked, and every row that is not dropped is downloaded once

## REMOVED Requirements

### Requirement: The product of a Harel account in the shared group is read from its files
**Reason**: What a Harel file is, is now decided for every file of every section by the one shared rule, by code only. The group "פנסיה" is no longer kept as a pension fund without a read, and the file classification call is no longer made.
**Migration**: The shared requirement "What a downloaded file is, is decided from the file when its place does not say" of `document-fetch` holds the title rule and the account rule (a file with no mark takes the product of the other files of its account number).

### Requirement: An account whose product cannot be read is handled as before
**Reason**: An account whose files hold no mark is no longer filed as a study fund.
**Migration**: The shared requirement "A downloaded file that code does not recognise is kept and attached to no item" of `document-fetch` says what happens to such files.

### Requirement: The trace shows the product read of a Harel download
**Reason**: The summary step per download is replaced by one step per file.
**Migration**: The shared requirement "The trace shows every downloaded file and what was decided for it" of `document-fetch` describes the step `classify_fetched_file`.
