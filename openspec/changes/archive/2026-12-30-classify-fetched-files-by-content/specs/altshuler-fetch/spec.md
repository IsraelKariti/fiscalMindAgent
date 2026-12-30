## MODIFIED Requirements

### Requirement: The fund product of every page is read by code from its title
For every file downloaded from Altshuler Shaham, code SHALL read the fund product of each page from the text of the file, with no model call. Two printed titles SHALL decide: the annual report title, "דוח שנתי לעמית ב" followed by the product words and then the fund's name in quotation marks, and the tax certificate title, "אישור מס עבור" followed by the product words. Only the product words of a title SHALL decide; the fund's name in quotation marks and every other text of the page SHALL NOT. The product words SHALL be read with the same word rule as an item's name, and a title that holds "פנסיה" names the pension fund.

A page with no such title SHALL belong to the page before it. Pages with no title at the start of the file SHALL belong to the first page that has one. The read SHALL also record, for each page, whether its title is an annual report title or a tax certificate title.

This read is the classification rule of Altshuler Shaham, as the `document-fetch` capability states it for every fund site ("What a downloaded file is, is decided from the file when its place does not say"). The tab a file came from SHALL NOT decide what the file is.

#### Scenario: Annual report page of the investment provident fund
- **WHEN** a page prints the title "דוח שנתי לעמית בקופת הגמל להשקעה "אלטשולר שחם חיסכון פלוס" לשנת 2025"
- **THEN** the page is read as an annual report page of the investment provident fund

#### Scenario: Annual report page of the provident fund
- **WHEN** a page prints the title "דוח שנתי לעמית בקופת הגמל "אלטשולר שחם גמל" לשנת 2025"
- **THEN** the page is read as an annual report page of the provident fund

#### Scenario: The fund's name does not decide
- **WHEN** a page prints the title "דוח שנתי לעמית בקרן השתלמות "אלטשולר שחם השתלמות" לשנת 2025" and its body prints the words "קופת הגמל"
- **THEN** the page is read as a study fund page

#### Scenario: Tax certificate page of the pension fund
- **WHEN** a page prints the title "אישור מס עבור קרן פנסיה חדשה"
- **THEN** the page is read as a tax certificate page of the pension fund

#### Scenario: Page with no title
- **WHEN** page 2 of a pension file prints the end of the annual report and no title
- **THEN** page 2 belongs to the same part as page 1

#### Scenario: A pension file from the tab "גמל"
- **WHEN** a file that came from the tab "גמל" prints titles of the pension fund on all its pages
- **THEN** the file is read as a pension fund file

### Requirement: The trace shows how each downloaded Altshuler file was read and filed
Every file of an Altshuler delivery, and every file cut from it, SHALL have the trace step `classify_fetched_file`, as the `document-fetch` capability states it for every fund site ("The trace shows every downloaded file and what was decided for it"). The step of a downloaded file SHALL show the file name, the number of pages, the product and the title kind read for each page, whether the file was cut, and for each part its product, its pages, the list item it was attached to and whether that item was created by this delivery. A file that was not recognised SHALL show the reason: no title found, a page with titles of two products, too many pages, or a cut that failed; its step SHALL be shown as a warning.

The step `document_fetch.file_split` SHALL NOT be written any more. Such steps of older downloads SHALL stay readable.

#### Scenario: A file that was cut
- **WHEN** an admin opens the step of the seven-page "גמל" file
- **THEN** the step shows the product of each of the seven pages, three parts with their pages, and the list item of each part

#### Scenario: A file of one product
- **WHEN** an admin opens the step of the pension file
- **THEN** the step shows that the file is a pension fund file that was not cut, and names the pension fund item it was attached to

#### Scenario: A file read by the model
- **WHEN** code found no title in a file, which a file classification call read before this change
- **THEN** no model call is made, and the step is shown as a warning, says that no title was found, and says that the file was kept with no item

## REMOVED Requirements

### Requirement: A file that code cannot read is read by a model call or filed as before
**Reason**: The owner decided (2026-12-30) that what a downloaded file is, is decided by code only, and never by the place of the file on the site. A model call and the item of the tab were the two things this requirement fell back to.
**Migration**: A file in which code finds no fund title, a file in which one page prints titles of two products, and a file whose cut fails are handled as the `document-fetch` requirement "A downloaded file that code does not recognise is kept and attached to no item" states: the file is stored, attached to no item, and its step is a warning.
