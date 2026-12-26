# harel-fetch Specification

## Purpose

Governs how the platform fetches a client's annual study-fund and pension reports from the Harel personal area on the client's behalf. This file currently covers the channel of the Harel one-time login code, and how the product of an account in the shared "גמל והשתלמות" group is read from its files.

## Requirements

### Requirement: Harel sends the one-time code by SMS
When the platform logs in to the Harel personal area for a client, it SHALL ask Harel to send the one-time code by SMS (the נייד choice on Harel's login window), to the client's phone. The platform SHALL confirm that the SMS choice is the selected one before it submits the login form. If it cannot confirm this, it SHALL stop the login and fail the fetch, and it MUST NOT submit the form with the email choice selected.

#### Scenario: Login asks for an SMS code
- **WHEN** the worker starts a Harel login for a client
- **THEN** the login form is submitted with the SMS choice selected, and Harel sends the code by SMS

#### Scenario: Email choice is found selected
- **WHEN** the Harel login window opens with the email choice selected
- **THEN** the platform switches the choice to SMS before it submits the form

#### Scenario: SMS choice cannot be confirmed
- **WHEN** the platform cannot confirm that the SMS choice is selected
- **THEN** the login form is not submitted, the fetch fails with a login failure, and no code is sent by email

### Requirement: Client-facing Harel texts name SMS as the code channel
Every text the client receives about the Harel one-time code SHALL say the code arrives by SMS on their phone. No Harel text SHALL tell the client to look in their email for the code. The planner's Harel block SHALL state that Harel sends the code by SMS, so a client who reports no code is pointed to their text messages.

#### Scenario: Code-sent message
- **WHEN** the Harel login reaches the code step and the platform tells the client the code was sent
- **THEN** the message says the code was sent by SMS to their phone and asks them to send it in the WhatsApp chat

#### Scenario: Code-rejected message
- **WHEN** Harel rejects the code the client sent
- **THEN** the message asks the client to check the code they received by SMS from Harel and send it again

#### Scenario: Client says no code arrived
- **WHEN** a Harel fetch is waiting for the code and the client writes that no code arrived
- **THEN** the planner's Harel block names SMS as the channel, and the agent tells the client to check their text messages, not their email

### Requirement: The product of a Harel account in the shared group is read from its files
The Harel reports page lists provident funds (קופת גמל) and study funds (קרן השתלמות) in one group, "גמל והשתלמות", and shows no product per account. For every file downloaded from that group, the platform SHALL decide the product from the content of the downloaded files, before it chooses the list item of the file. The platform SHALL NOT decide the product from the group alone.

The product SHALL be decided per account number: when the content of one file of an account shows that the account is a provident fund or a study fund, every file of that account in the same download SHALL get that product. A file with no account number SHALL be decided on its own.

Code SHALL decide the product first, with no model call. It reads the text of the files of the account, in download order, and takes the title of the tax certificate: the words that follow "אישור מס עבור" on that line. A title that holds "השתלמות" SHALL decide a study fund. A title that holds "גמל" and not "השתלמות" SHALL decide a provident fund. The first file of the account that holds such a title decides the account. Words outside that title SHALL NOT decide the product: the heading of a Harel report can name several products. The same files SHALL always give the same answer.

Only when no file of the account gives a product this way (no readable text, no such title, a title that names neither product, or two titles in one file that name different products), the platform SHALL read the product with file classification calls, file by file, until one answer names a provident fund / pension or a study fund.

Files downloaded from the "פנסיה" group SHALL stay the pension / provident kind without a read.

#### Scenario: A provident fund account
- **WHEN** the download from the "גמל והשתלמות" group holds two files of account 167211295 for 2025, and the tax certificate among them is titled "אישור מס עבור קופת גמל"
- **THEN** both files are handled as the Harel pension / provident kind, none of them is handled as a study fund, and no model call is made for this decision

#### Scenario: The title is in the second file of the account
- **WHEN** the first file of an account is a short report with the heading "דוח שנתי בקופת הגמל" and no line with "אישור מס עבור", and the second file is the tax certificate titled "אישור מס עבור קופת גמל"
- **THEN** both files are handled as the pension / provident kind, decided from the text of the second file, and no model call is made

#### Scenario: A heading that names several products
- **WHEN** a file of an account has the heading "דוח שנתי מפורט בקופת גמל, בקרן השתלמות ובקופת גמל להשקעה" and no line with "אישור מס עבור"
- **THEN** that heading decides nothing, and the product comes from another file of the account or from a file classification call

#### Scenario: A study fund account
- **WHEN** the "גמל והשתלמות" group lists two files of one account, and their content shows a study fund
- **THEN** both files are handled as the Harel study fund kind, as before this change

#### Scenario: One provident fund and one study fund in the same download
- **WHEN** the group lists files of account A, a provident fund, and files of account B, a study fund
- **THEN** the files of account A are handled as the pension / provident kind and the files of account B as the study fund kind

#### Scenario: Only one file of the account shows the product
- **WHEN** no file of an account holds a line with "אישור מס עבור", and the file classification call reads the first file as another document type and the second file as a provident fund
- **THEN** both files of the account are handled as the pension / provident kind, decided by a file classification call

#### Scenario: Files of the pension group
- **WHEN** a file comes from the "פנסיה" group
- **THEN** it is handled as the pension / provident kind and its content is not read for this decision

### Requirement: Files of a provident fund account are filed under the provident fund item
A file that the read decided is a provident fund SHALL follow every rule of the Harel pension / provident kind: it is attached to the client's live Harel pension or provident fund item when the list has one; otherwise an item of the catalog type "קופת גמל / פנסיה" is created or settled as needed with "— הראל" in its name, as for any fetched kind the list lacks. The platform SHALL NOT create or settle a study fund item for a download that brought no study fund file. The file is then checked against the requirements of the item's own type.

The client-facing texts of the delivery (the WhatsApp confirmation, the email subject and body) SHALL name the products as decided by the read, not by the group.

#### Scenario: The list holds a Harel provident fund item
- **WHEN** the client has a pending item whose name mentions הראל and קופת גמל, no Harel study fund item, and the download brings three files of one provident fund account
- **THEN** the three files are attached to that item, the item is marked received, the files are checked as provident fund documents, and no study fund item is created

#### Scenario: The list holds no Harel provident fund item
- **WHEN** the client has no live Harel pension or provident fund item, and the download brings files of a provident fund account
- **THEN** an item of the type "קופת גמל / פנסיה" named with "— הראל" is created or settled as needed, the files are attached to it, and the confirmation tells the client it was found at הראל and added to the list

#### Scenario: The client said they have no study fund
- **WHEN** the client's study fund item is marked not needed, and the download brings only files of a provident fund account
- **THEN** the study fund item stays not needed

#### Scenario: Confirmation text
- **WHEN** the download brings only files of a provident fund account
- **THEN** the WhatsApp confirmation and the email do not say that a study fund report was fetched

### Requirement: An account whose product cannot be read is handled as before
When neither read gives a product for an account (no file of the account holds a title, and the reading call fails for every file of the account or every answer is a document type other than provident fund / pension and study fund), the files of that account SHALL be handled as the study fund kind, as before this change. A failed read SHALL NOT fail the delivery, SHALL NOT drop a file, and SHALL NOT delay the delivery beyond the time of the reads themselves.

#### Scenario: The reading call fails
- **WHEN** no file of an account holds a title and the reading call fails for every file of the account
- **THEN** the files of that account are delivered and filed as the study fund kind, and the delivery completes

#### Scenario: The answer is another document type
- **WHEN** no file of an account holds a title and every file of the account is read as a document type that is neither a provident fund / pension nor a study fund
- **THEN** the files of that account are filed as the study fund kind

#### Scenario: The text of the files cannot be read and the model reads them
- **WHEN** reading the text fails for every file of an account and the file classification call reads one of them as a provident fund
- **THEN** the files of that account are filed as the pension / provident kind

#### Scenario: One account is read and another is not
- **WHEN** account A is decided as a provident fund and neither read gives a product for account B
- **THEN** the files of account A are filed as the pension / provident kind and the files of account B as the study fund kind

### Requirement: The trace shows the product read of a Harel download
For every Harel delivery that holds at least one file from the "גמל והשתלמות" group, the client's trace SHALL carry one step, before the delivery step, that lists every account of that group with: the account number, the name of the file whose content decided the product (when one did), the product decided, how it was decided (from the text of the file, from a file classification call, or kept as before because nothing could be read), and the list item that was named (when one was). A file classification call made for this read SHALL appear in the client's list of model calls under the file classification stage; an account decided from the text adds no model call. A delivery with no file from that group SHALL carry no such step.

#### Scenario: A provident fund account was read
- **WHEN** a Harel delivery holds two files of account 167211295 and the title of its tax certificate decides a provident fund
- **THEN** the trace shows one step that names account 167211295, the file that decided it, and the provident fund / pension product, says the product was decided from the text of the file, and the step comes before the delivery step

#### Scenario: An account decided by a model call
- **WHEN** no file of an account holds a title and a file classification call reads one of them as a provident fund
- **THEN** the line of that account says the product was decided by a file classification call, and that call is in the client's list of model calls

#### Scenario: A list item was named
- **WHEN** the read of account 167211295 decides a provident fund and names the client's Harel provident fund item
- **THEN** the line of that account also shows the name of that item

#### Scenario: Nothing could be read
- **WHEN** no file of an account gives a product
- **THEN** the step lists that account as kept as a study fund because the product could not be read

#### Scenario: A pension-only delivery
- **WHEN** a Harel delivery holds only files from the "פנסיה" group
- **THEN** the trace carries no product-read step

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
