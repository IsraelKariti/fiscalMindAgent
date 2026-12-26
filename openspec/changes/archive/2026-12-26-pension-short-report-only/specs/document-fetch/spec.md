## ADDED Requirements

### Requirement: A pension or managers insurance download takes only the short annual report
When the platform downloads, from a fund site, the documents of a client's pension fund (a comprehensive fund, פנסיה מקיפה, or a supplementary fund, פנסיה משלימה, also printed "כללית") or of a client's managers insurance (ביטוח מנהלים), it SHALL download only the short annual report of each fund or policy for the tax year. It SHALL NOT download a stand-alone tax certificate of such a product, and it SHALL NOT download the detailed annual report.

A row of a site is a short annual report when the site's own name for it holds the word "מקוצר" and does not open with the words "אישור מס". A site whose pension screen offers the short report as one fixed choice (a report type, a tab, a card row) follows this rule by taking that choice only. How each site applies the rule is stated in that site's own specification.

A row that is skipped by this rule SHALL be logged with its name and SHALL never be downloaded. A fund whose rows for the tax year hold no short annual report SHALL deliver no file. This SHALL NOT fail the session when another product delivered a file. When no file at all is left to deliver, the session SHALL end with the existing "no documents on the site" outcome.

The rule covers pension funds and managers insurance only. A download of a provident fund or of a study fund SHALL take the rows it takes without this rule. The rule covers downloads only: a file the client sends by hand SHALL be handled as before.

#### Scenario: A short report and a tax certificate of one pension fund
- **WHEN** a site lists, for the tax year, a short annual report and a stand-alone tax certificate of the client's pension fund
- **THEN** only the short annual report is downloaded, and the tax certificate row is logged as skipped

#### Scenario: Two pension funds at one site
- **WHEN** a site lists, for the tax year, a short annual report of the client's comprehensive pension fund and a short annual report of the client's supplementary pension fund
- **THEN** both short reports are downloaded, one file per fund

#### Scenario: A pension fund with no short report for the year
- **WHEN** a site lists a short annual report for the study fund, and for the pension fund only a tax certificate row
- **THEN** the study fund report is delivered, nothing is delivered for the pension fund, the pension fund item stays as it was, and the session does not fail

#### Scenario: A study fund tax certificate
- **WHEN** a site lists, under its provident and study fund group, a short report row and a stand-alone tax certificate row of a study fund
- **THEN** both rows are handled as before this change

#### Scenario: The client sends a tax certificate by hand
- **WHEN** the client sends a stand-alone tax certificate of a pension fund as a file in the chat
- **THEN** the file is read and checked as before this change

### Requirement: A pension fund file goes to the item of its own fund when the list holds two
A client can hold two pension funds at one company: a comprehensive fund and a supplementary fund. For a downloaded file that is decided to be a pension fund report, code SHALL read which of the two funds the file is, from the text of the file and with no model call: from the line that names the fund ("שם קרן הפנסיה:") or from the title of the annual report. A fund name that holds "משלימה" or "כללית" is a supplementary fund. Any other pension fund name is a comprehensive fund. Every line SHALL be tested as it was read, with its words in the opposite order, and with its letters in the opposite order.

When the client's list holds two or more live pension fund items of the site of the download (not replaced and not marked as not needed), and exactly one of them names the supplementary fund in its name ("משלימה" or "כללית"), the platform SHALL attach a supplementary fund file to that item. It SHALL attach a comprehensive fund file to the live item of the site whose name names a pension fund and not the supplementary fund, when exactly one such item exists.

In every other case the platform SHALL choose the item as it does without this rule: the list holds one pension fund item of the site, no item names the supplementary fund, two items name it, the file has no readable text, or the file names no fund.

The rule SHALL apply to every site whose download gives one file per fund. It SHALL NOT apply to a site whose files are cut into parts by fund (Altshuler Shaham): there the item of a part is chosen as before.

This rule SHALL NOT change the list by itself: it never creates an item, never reopens an item, and never moves a file that was attached before the download. When the list holds one pension fund item of the site and the download brings a report of each fund, both files SHALL be attached to that item, as before this change.

#### Scenario: Two items and two files
- **WHEN** the client's list holds the live items "קרן פנסיה מקיפה — מגדל" and "קרן פנסיה משלימה — מגדל", and a Migdal download brings a short report whose text names the fund "מגדל מקפת משלימה" and a short report of the comprehensive fund
- **THEN** the supplementary fund file is attached to "קרן פנסיה משלימה — מגדל", and the other file is attached to "קרן פנסיה מקיפה — מגדל"

#### Scenario: The fund is printed as כללית
- **WHEN** a file downloaded from Menora Mivtachim holds the line "שם קרן הפנסיה: קרן הפנסיה חדשה כללית - "מנורה מבטחים משלימה"", and the list holds one live Menora item that names "משלימה" and one live Menora pension fund item that does not
- **THEN** the file is attached to the item that names "משלימה"

#### Scenario: One pension fund item for the company
- **WHEN** the client's list holds one live pension fund item of the site, and the download brings a report of the comprehensive fund and a report of the supplementary fund
- **THEN** both files are attached to that item, and no item is created

#### Scenario: The words of the line come in the opposite order
- **WHEN** the text of a file holds the fund name line with its words in the opposite order
- **THEN** the fund is read from that line as if the words were in their normal order

#### Scenario: A file with no readable text
- **WHEN** a pension fund file is a scanned image with no text
- **THEN** no fund is read, and the file is attached to the item the platform chooses without this rule
