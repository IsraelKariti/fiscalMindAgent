## MODIFIED Requirements

### Requirement: Phoenix keeps only the files that hold the capital declaration certificate
Phoenix is a site that keeps only capital declaration files, as the shared requirement "A site that keeps only capital declaration files drops every other downloaded file" states (owner, 2026-12-26). Every file of a Phoenix download SHALL pass that rule first, before its product is read, before it is stored, and before its list item is chosen.

The download itself SHALL still take only the rows of the tax year (owner, 2026-12-26): the report name holds the tax year as a four-digit string, as the selection requirement states. A row of another year SHALL NOT be downloaded, so no file of another year reaches this rule.

What the rule does with the files seen on the site:

- A short report of a pension fund, of managers insurance, of a study fund, of a provident fund and of an investment provident fund holds the words, and SHALL be kept.
- A report of life insurance with no savings does not hold the words, and SHALL be dropped. It is never stored.
- A file of a sector that is no savings product (seen on the site: "ביטוח כללי") does not hold the words, and SHALL be dropped. No model reads it.
- The one-page file of the row "אישור מס פנסיה לשנת <year>" holds the words, and SHALL be kept next to the short report of the same fund. The two files have different bytes, so neither is a copy of the other, and the pension fund item gets both.

What every kept file is, SHALL then be decided from the text of the file, whatever its sector is, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states.

#### Scenario: A pension fund, managers insurance and a risk policy
- **WHEN** a Phoenix download brings three files from the "חיים/פנסיה" sector: a pension fund short report, a managers insurance short report and a report of life insurance with no savings
- **THEN** the first two files are kept and each goes to its own item, and the third file is dropped and is not stored

#### Scenario: A car insurance file
- **WHEN** a Phoenix download brings a file from the "ביטוח כללי" sector whose text does not hold the words
- **THEN** the file is dropped with the reason "words not found", and no model reads it

#### Scenario: The words come with the words of the line reversed
- **WHEN** the text of a "חיים/פנסיה" file gives the line as "הון: להצהרת מס אישור"
- **THEN** the file is kept

#### Scenario: The short report and the one-page tax certificate
- **WHEN** a Phoenix download brings "דוח מקוצר לשנת 2025" and "אישור מס פנסיה לשנת 2025" of the same pension fund, and both hold the words
- **THEN** both files are kept and both are attached to the pension fund item

#### Scenario: A row of another year
- **WHEN** the tax year is 2025 and the list holds "דוח מקוצר לשנת 2024"
- **THEN** that row is not downloaded

## REMOVED Requirements

### Requirement: The product of a Phoenix file in the shared sector is read from the file
**Reason**: What a Phoenix file is, is now decided for every file of every sector by the one shared rule, by code only. The file classification call is no longer made.
**Migration**: The shared requirement "What a downloaded file is, is decided from the file when its place does not say" of `document-fetch` holds the title rule ("אישור מס עבור …").

### Requirement: A Phoenix file whose product cannot be read is handled as before
**Reason**: A file of the sector "גמל והשתלמות" that holds no mark is no longer filed as a study fund.
**Migration**: The shared requirement "A downloaded file that code does not recognise is kept and attached to no item" of `document-fetch` says what happens to such a file.

### Requirement: The trace shows the product read of a Phoenix download
**Reason**: The summary step per download is replaced by one step per file.
**Migration**: The shared requirement "The trace shows every downloaded file and what was decided for it" of `document-fetch` describes the step `classify_fetched_file`.

### Requirement: The product of a Phoenix file of the pension sector is read from the file
**Reason**: The marks of this requirement (a pension fund, managers insurance, life insurance with no savings) are now part of the one shared list of marks, tested on every file of every site. The sector no longer limits which product a file can be, the file classification call is no longer made, and a file with no mark is no longer filed as a pension fund. For a client of the annual report agent a managers insurance file is no longer filed as a pension fund: it is left out.
**Migration**: The shared requirements "What a downloaded file is, is decided from the file when its place does not say", "A downloaded file that is no document of the list is left out" and "A downloaded file that code does not recognise is kept and attached to no item" of `document-fetch`.
