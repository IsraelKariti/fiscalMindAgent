## ADDED Requirements

### Requirement: A website download never takes the detailed annual report of a fund
When the platform downloads a client's pension, provident-fund or study-fund documents from a fund site (Altshuler Shaham, Harel, Phoenix, Migdal, Meitav, Menora Mivtachim), it SHALL NOT download the detailed annual report of a product (the report a site names "מפורט" or "מלא", or lists as its full annual report next to a shortened one). It SHALL download the shortened annual report ("מקוצר"), and a stand-alone tax certificate where the site's own rules already take one. How each site's detailed report is recognised is stated in that site's own specification.

A product whose only annual report for the tax year is the detailed one SHALL deliver no file for that product. This SHALL NOT fail the session when another product delivered a file. When no file at all is left to deliver, the session SHALL end with the existing "no documents on the site" outcome.

The rule covers downloads only. A file the client sends by hand SHALL be handled as before.

#### Scenario: Site lists a detailed and a shortened report for a product
- **WHEN** a fund site lists, for the tax year, a detailed annual report and a shortened annual report of the client's pension
- **THEN** only the shortened report is downloaded, and the client's pension item receives one file

#### Scenario: Only the detailed report exists for one product
- **WHEN** the site lists a shortened annual report for the study fund and only a detailed annual report for the pension
- **THEN** the study-fund report is delivered, nothing is delivered for the pension, the pension item stays as it was, and the session does not fail

#### Scenario: Only detailed reports exist on the site
- **WHEN** the login worked and every annual report the site lists for the tax year is a detailed report
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome

#### Scenario: Client uploads a detailed report by hand
- **WHEN** the client sends a detailed annual report as a file in the chat
- **THEN** the file is read and checked as before this change
