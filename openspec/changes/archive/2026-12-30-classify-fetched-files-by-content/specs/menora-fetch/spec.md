## ADDED Requirements

### Requirement: The sector of a Menora row does not decide what its file is
The Menora reports page lists provident funds (קופת גמל) and study funds (קרן השתלמות) under one sector, "גמל והשתלמות". The sector of a row SHALL be sent with its file and shown in the trace, and SHALL NOT decide what the file is. What every file of a Menora download is, SHALL be decided from the text of the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states. This holds for the sectors "פנסיה", "גמל והשתלמות" and "ביטוח חיים" alike.

The texts to the client and to the accountant SHALL name the products as decided from the files, not by the sector.

#### Scenario: A provident fund in the shared sector
- **WHEN** the client's list holds a waiting Menora provident fund item and no study fund item, and the download brings one file from the sector "גמל והשתלמות" that is decided as a provident fund
- **THEN** the file is attached to the provident fund item, no study fund item is created, and the confirmation does not say that a study fund report was fetched

#### Scenario: A study fund in the shared sector
- **WHEN** the download brings one file from the sector "גמל והשתלמות" that is decided as a study fund
- **THEN** the file is handled as the Menora study fund document

#### Scenario: A provident fund and a study fund in one download
- **WHEN** the download brings two files from the sector "גמל והשתלמות", one decided as a provident fund and one as a study fund
- **THEN** each file goes to the item of its own product

#### Scenario: A file of the shared sector that code does not recognise
- **WHEN** the download brings a file from the sector "גמל והשתלמות" in which code finds no mark
- **THEN** the file is not handled as a study fund, and it is kept with no item, as the shared requirement states
