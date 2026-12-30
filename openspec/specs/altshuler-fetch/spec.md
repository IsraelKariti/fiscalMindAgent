# altshuler-fetch Specification

## Purpose
How the platform downloads a client's fund reports from the Altshuler Shaham site: which site tab stands for which fund product, how code reads the fund of every page of a downloaded file, how a file that holds several funds is cut into one file per fund, where each part is filed, and what the trace shows.

## Requirements

### Requirement: An Altshuler list item names a fund product by its words
The platform SHALL tell four fund products apart: study fund (קרן השתלמות), provident fund (קופת גמל), investment provident fund (קופת גמל להשקעה) and pension fund (קרן פנסיה). The product a list item names SHALL be read by code from the item's name, and only for an item whose name holds "אלטשולר":

- a name that holds "השתלמות" names the study fund;
- else a name that holds "גמל להשקעה" and does not hold "פנסיה" names the investment provident fund;
- else a name that holds "גמל" and does not hold "פנסיה" names the provident fund;
- else a name that holds "פנסיה" and does not hold "גמל" names the pension fund;
- else a name that holds both "גמל" and "פנסיה" names no single product (a general item, for example the catalog name "אישור יתרות קופות גמל ופנסיה");
- any other name is not an Altshuler fund item.

#### Scenario: Provident fund item
- **WHEN** the list holds the item "קופת גמל באלטשולר שחם"
- **THEN** the item names the provident fund

#### Scenario: Pension fund item
- **WHEN** the list holds the item "אישור מס להצהרת הון — קרן פנסיה אלטשולר שחם ליום 31.12.2025"
- **THEN** the item names the pension fund

#### Scenario: General item
- **WHEN** the list holds the item "אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — אלטשולר שחם"
- **THEN** the item names no single product

#### Scenario: Item of another company
- **WHEN** the list holds the item "קופת גמל בהראל"
- **THEN** the item is not an Altshuler fund item

### Requirement: Each site tab is offered for the fund products it holds
The Altshuler Shaham download SHALL offer two documents, one per tab of the site's reports page, and the client SHALL be able to agree to one and not the other, as before. The document of the "פנסיה" tab SHALL wait for download when a pending list item names the pension fund or is a general Altshuler fund item. The document of the "גמל" tab SHALL wait for download when a pending list item names the study fund, the provident fund or the investment provident fund, or is a general Altshuler fund item. The description of the "גמל" document that the agent sees SHALL name all three products of that tab.

#### Scenario: Client with a provident fund only
- **WHEN** the only pending Altshuler item is "קופת גמל באלטשולר שחם"
- **THEN** the "גמל" document waits for download, the "פנסיה" document does not, and a download the client agrees to opens the "גמל" tab only

#### Scenario: Client with a pension fund only
- **WHEN** the only pending Altshuler item names the pension fund
- **THEN** the "פנסיה" document waits for download and the "גמל" document does not

#### Scenario: Client with a study fund and a pension fund
- **WHEN** the list holds a pending Altshuler study fund item and a pending Altshuler pension fund item
- **THEN** both documents wait for download, each with its own item listed under it

#### Scenario: General item
- **WHEN** the only pending Altshuler item is a general fund item
- **THEN** both documents wait for download, and the item is listed under each of them

### Requirement: Only the shortened annual report of the tax year is downloaded
In each tab the download agreed to, the platform SHALL choose the tax year and SHALL download the one report named "דוח שנתי מקוצר ואישורי מס". It SHALL NOT download a quarterly report ("דוח רבעון") or the detailed annual report ("דוח שנתי מפורט"). This is the behavior before this change, stated here because the general rule of fund downloads refers to each site's own specification.

#### Scenario: A tab with five reports for the tax year
- **WHEN** the "גמל" tab lists for the tax year three quarterly reports, a detailed annual report and "דוח שנתי מקוצר ואישורי מס"
- **THEN** only "דוח שנתי מקוצר ואישורי מס" is downloaded

### Requirement: A tab with no report for the tax year is skipped
A tab the download covers that is not shown for the client, that does not offer the tax year, or that lists no "דוח שנתי מקוצר ואישורי מס" for the tax year SHALL deliver no file. This SHALL NOT fail the download when the other tab delivered a file. When no tab delivered a file, the session SHALL end with the existing "no documents on the site" outcome, not as a failed download.

#### Scenario: General item, pension fund only at the site
- **WHEN** the client agreed to both documents because the list holds a general Altshuler fund item, and the "גמל" tab lists no report for the tax year
- **THEN** the pension file is delivered, nothing is delivered for the "גמל" tab, and the session does not fail

#### Scenario: No report in any tab
- **WHEN** the login worked and neither tab lists "דוח שנתי מקוצר ואישורי מס" for the tax year
- **THEN** nothing is downloaded and the session ends with the "no documents on the site" outcome

### Requirement: The fund product of every page is read by code from its title
For every file downloaded from Altshuler Shaham, code SHALL read the fund product of each page from the text of the file, with no model call. Two printed titles SHALL decide: the annual report title, "דוח שנתי לעמית ב" followed by the product words and then the fund's name in quotation marks, and the tax certificate title, "אישור מס עבור" followed by the product words. Only the product words of a title SHALL decide; the fund's name in quotation marks and every other text of the page SHALL NOT. The product words SHALL be read with the same word rule as an item's name, and a title that holds "פנסיה" names the pension fund.

A page with no such title SHALL belong to the page before it. Pages with no title at the start of the file SHALL belong to the first page that has one. The read SHALL also record, for each page, whether its title is an annual report title or a tax certificate title.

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

### Requirement: A file that holds several fund products is cut into one file per product
When the pages of a downloaded Altshuler file name two or more fund products, code SHALL cut the file into one child file per product. A child SHALL hold every page of its product, annual report pages and tax certificate pages, in the order of the original file. Two accounts of one product SHALL stay in the same child. The cut SHALL follow the titles and SHALL NOT assume fixed page numbers or a fixed order of the pages. A file whose pages name one product SHALL NOT be cut.

The original file and its children SHALL be stored as the `document-fetch` capability states for a file cut by code.

#### Scenario: The "גמל" file of 2026-12-25
- **WHEN** a downloaded file has seven pages: two annual report pages of the study fund (two accounts), one of the investment provident fund, one of the provident fund, and then the tax certificate pages of the study fund, the investment provident fund and the provident fund
- **THEN** three child files exist: the study fund file with pages 1, 2 and 5, the investment provident fund file with pages 3 and 6, and the provident fund file with pages 4 and 7

#### Scenario: Another page order
- **WHEN** a downloaded file prints, for each product, its annual report page and then its tax certificate page (study fund on pages 1-2, provident fund on pages 3-4)
- **THEN** two child files exist: the study fund file with pages 1-2 and the provident fund file with pages 3-4

#### Scenario: The pension file
- **WHEN** a downloaded file has three pages that all belong to the pension fund
- **THEN** the file is not cut and is handled as one pension fund file

### Requirement: Each part is filed under the list item of its own fund product
Every part of an Altshuler download (a child file, or an uncut file of one product) SHALL be attached to a live list item (not replaced and not marked as not needed) that names Altshuler, chosen in this order:

1. an item that names the part's product; when several do, the choice among them is made as for any downloaded file (by the employer the file names, else the first);
2. else, for a provident fund part or an investment provident fund part, an item that names the other of these two products, when no part of the same download is of that item's product;
3. else, for a part that is not a study fund, a general Altshuler fund item.

A pension fund part SHALL NOT be attached to an item that names the provident fund or the investment provident fund. A study fund part SHALL be attached only to a study fund item. An item that received a part SHALL be marked collected and its file SHALL go through the file check, as for every downloaded file.

#### Scenario: The download of 2026-12-25
- **WHEN** the list holds the pending Altshuler items "קרן השתלמות", "קופת גמל" and "קרן פנסיה", and the download brings the pension file and the seven-page "גמל" file
- **THEN** the pension file is attached to the pension fund item, the study fund child to the study fund item and the provident fund child to the provident fund item, and no file of another product is attached to any of the three items

#### Scenario: The provident fund item comes first on the list
- **WHEN** the provident fund item stands before the pension fund item on the list, and the pension file is delivered
- **THEN** the pension file is attached to the pension fund item

#### Scenario: The client called an investment provident fund a provident fund
- **WHEN** the list holds one pending Altshuler item, "קופת גמל", and the "גמל" file holds the investment provident fund only
- **THEN** the file is attached to the "קופת גמל" item

#### Scenario: Both provident products are in the file
- **WHEN** the list holds the item "קופת גמל" and no investment provident fund item, and the "גמל" file holds a provident fund and an investment provident fund
- **THEN** the provident fund child is attached to the "קופת גמל" item, and the investment provident fund child is not attached to it

#### Scenario: General item
- **WHEN** the only live Altshuler item is a general fund item, and the download brings the pension file
- **THEN** the pension file is attached to the general item

### Requirement: A fund product the list lacks gets its own list item
When a part finds no item by the filing rule, the platform SHALL create a list item for it, by code, with the download as its evidence, and SHALL attach the part to the new item. The item SHALL be of the catalog type of the product (the study fund type for a study fund, the pension and provident type for the other three). Its name SHALL hold the product words, the date 31.12 of the tax year and "אלטשולר שחם", and SHALL NOT hold the words of another fund product, so that the new item names its own product by the word rule of this capability (for example "אישור יתרת קופת גמל להשקעה ליום 31.12.2025 — אלטשולר שחם"). The item SHALL be created as for the other fund sites: the client's still-open row of that type is settled as needed, or the item is added next to a settled row of the type. When the client's list has no row of that type at all, no item SHALL be created and the part SHALL stay unattached, visible in the documents list.

The new item SHALL be marked collected and its file SHALL go through the file check. The trace SHALL record the creation as it does for the other fund sites.

#### Scenario: The investment provident fund the client did not mention
- **WHEN** the list holds an Altshuler study fund item and an Altshuler provident fund item, and the "גמל" file also holds an investment provident fund
- **THEN** a new item whose name holds "קופת גמל להשקעה" and "אלטשולר שחם" is created, the investment provident fund child is attached to it, and the item goes through the file check

#### Scenario: The list has no row of the type
- **WHEN** a study fund part finds no item and the client's list has no study fund row at all
- **THEN** no item is created, and the study fund child stays unattached in the documents list

### Requirement: A file that code cannot read is read by a model call or filed as before
When code finds no fund title on any page of a downloaded Altshuler file, the platform SHALL read the file with one file classification call. When the call names a live Altshuler item of the catalog type it read, the file SHALL be attached whole to that item. In every other case (the call fails, names no item, or names an item of another company or type) the file SHALL be attached whole to the item chosen by the site tab it came from, as before this change.

When a single page prints titles of two different fund products, the file SHALL NOT be cut and SHALL be attached whole to the item chosen by the site tab, as before this change.

Neither case SHALL fail the delivery. No model call SHALL be made for a file in which code found a title.

#### Scenario: A file with no text layer
- **WHEN** the "פנסיה" file is a scanned PDF with no text, and the file classification call reads a pension document and names the client's Altshuler pension fund item
- **THEN** the file is attached whole to that item

#### Scenario: The model read gives no item
- **WHEN** code finds no title in the "גמל" file and the file classification call fails
- **THEN** the file is attached whole to the item chosen by the "גמל" tab as before, and the delivery completes

#### Scenario: A file code could read
- **WHEN** code finds a title on at least one page of a file
- **THEN** no file classification call is made for that file

### Requirement: The client texts name the fund products that were found
The WhatsApp confirmation of an Altshuler delivery SHALL name the fund products of the parts that were delivered, each product once, in the order found. For every product that got a new list item, the confirmation SHALL say that it was found on the site and added to the list. The email to the client SHALL attach the files exactly as the site gave them, not the child files, and its subject and body SHALL name the products found.

#### Scenario: The download of 2026-12-25
- **WHEN** the delivery holds a pension file and a "גמל" file with a study fund, a provident fund and an investment provident fund that the list lacked
- **THEN** the confirmation names the study fund, the investment provident fund, the provident fund and the pension fund, says the investment provident fund was added to the list, and the email attaches the two files as downloaded

#### Scenario: One product
- **WHEN** the delivery holds the pension file only
- **THEN** the confirmation names the pension fund only

### Requirement: The trace shows how each downloaded Altshuler file was read and filed
For every file of an Altshuler delivery the trace SHALL hold one step, `document_fetch.file_split`. The step SHALL show the file name, the number of pages, the product and the title kind read for each page, whether the file was cut, and for each part its product, its pages, the list item it was attached to and whether that item was created by this delivery. A file that was not cut SHALL show the reason: one product, no title found (and whether the model read named an item), or a page with titles of two products. A step for a file that could not be read by code, or that has a page with two products, SHALL be shown as a warning.

#### Scenario: A file that was cut
- **WHEN** an admin opens the step of the seven-page "גמל" file
- **THEN** the step shows the product of each of the seven pages, three parts with their pages, and the list item of each part

#### Scenario: A file of one product
- **WHEN** an admin opens the step of the pension file
- **THEN** the step shows that the file was not cut because it holds one product, and names the pension fund item it was attached to

#### Scenario: A file read by the model
- **WHEN** code found no title in a file and a file classification call read it
- **THEN** the step is shown as a warning and says that no title was found and which item the model read named
