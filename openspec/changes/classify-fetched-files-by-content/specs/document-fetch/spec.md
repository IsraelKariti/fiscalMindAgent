## MODIFIED Requirements

### Requirement: What a downloaded file is, is decided from the file when its place does not say
A site shows every document in a place: a section, a sector, a product, a tab, a card. The download SHALL send the name of that place with the file, as the site prints it, and the trace SHALL show it. The place SHALL NOT decide what a file is. Neither SHALL the name of its row, of its report type or of its search (owner, 2026-12-30). Where the rules of a site name a "first guess" for a place, that guess is only what the download wrote next to the file: the delivery SHALL NOT use it, also when the name of the place holds a word the platform knows (a pension fund, a study fund).

This requirement covers the downloads from all six fund sites: Altshuler Shaham, Harel, Phoenix, Migdal, Meitav and Menora Mivtachim. The work on a download SHALL have the same two stages on every site (owner, 2026-12-30):

1. **Get the files.** The download code of the site gets the files from the site. This code is written for that site: how it logs in, where it looks and which rows it takes are the rules of that site. It hands over every file with its place and the name of its row. It does not say what a file is.
2. **Classify the files by code.** Code decides what every file is from the text of the file. This code is written for that site too: every site has its own rules, made of the marks that the files of that site print. A change of the rules of one site SHALL NOT change what is decided for a file of another site.

What is the same for every site: the two stages and their order, what a classification can answer, what happens to a file after each answer, and the trace step. For every file of a download that the rule "A site that keeps only capital declaration files drops every other downloaded file" kept, and for every downloaded file when that rule does not run for the client, the classification SHALL run before the list item of the file is chosen and before the confirmation to the client is written. No model SHALL be called for it.

The rules of a site SHALL read only the text of the files of the download: the text of the file, page by page when the rules need it, and the text of the other files of the same download. They SHALL NOT read the place of the file, the name of its row, or the kind the download code wrote. Every line SHALL be tested as it was read, with its words in the opposite order, and with its letters in the opposite order. The same file SHALL always give the same answer. A mark SHALL be added to the rules of a site only from the text of a real file of that site.

The classification of a file SHALL answer one of these, on every site:

- one product: a pension fund, a provident fund, an investment provident fund, a study fund, managers insurance, or life insurance with no savings;
- several products: the file is cut into one part per product, and each part is one product;
- no answer, with the reason: no readable text, no mark, a page with titles of two products, marks of two products, too many pages.

A file with no answer is not recognised, and the requirement "A downloaded file that code does not recognise is kept and attached to no item" says what happens to it.

The rules of each site, as this change starts them:

- **Altshuler Shaham.** The site gives one file per tab, and a file can hold several funds. Code reads each page. Two titles name the product of a page: the title of an annual report ("דוח שנתי לעמית ב", the product words, then the name of the fund in quotation marks) and the title of a tax certificate ("אישור מס עבור" and the product words). Only the product words decide: words that hold "השתלמות" name a study fund, else "גמל להשקעה" an investment provident fund, else "גמל" a provident fund, else "פנסיה" a pension fund. A page with no title belongs to the page before it, and pages with no title at the start belong to the first page that has one. A file whose pages name one product is that product. A file whose pages name two or more products is cut into one part per product; the cut follows the titles only, and two accounts of one product stay in one part. A file with no title, a file in which one page prints titles of two products, and a file with more pages than code reads whose pages name several products get no answer.
- **Phoenix.** Code reads the whole file. The words "ללא מרכיב חיסכון", or the title "אישור מס על תשלום פרמיה" with no title "אישור מס להצהרת הון", decide life insurance with no savings, whatever else the file prints. The title of a tax certificate ("אישור מס עבור" and the product words) decides a study fund when the words hold "השתלמות", an investment provident fund when they hold "גמל להשקעה", and a provident fund when they hold "גמל"; words outside that title never decide a fund, because a company name and the words "קופת הגמל" appear in a study fund file too. A line naming a pension fund ("שם קרן הפנסיה") or the annual report title of a pension fund ("דוח שנתי לעמית בקרן הפנסיה") decides a pension fund. A line naming an insurance company ("שם חברת הביטוח") with the title "אישור מס להצהרת הון", or the words "ביטוח חיים הכוללות חיסכון", decide managers insurance. A file whose marks name two products gets no answer.
- **Harel.** The same marks as Phoenix. The site gives an account or policy number per file, and the title often sits in one file of an account only. So a file in which code finds no mark takes the product of the other files of the same download with the same number, when their marks name one product. A file with no number is decided on its own.
- **Menora Mivtachim.** Real files of 2026-12-30 show that a Menora file prints no tax certificate title. Code reads each page. The annual report title ("דוח שנתי לעמית ב" and the product words) decides a study fund, an investment provident fund or a provident fund, by the same product words rule; the provident fund file of the case of 2026-12-30 prints "דוח שנתי לעמית בקופת הגמל" on every report page, and its certificate page has no title of its own. A line naming a pension fund ("שם קרן הפנסיה") decides a pension fund; it is the only mark of the 2025 pension fund files. The marks of life insurance with no savings and of managers insurance are those of Phoenix. A file whose marks name two products gets no answer. No study fund file of Menora was read yet.
- **Meitav.** Real files of 2026-12-30 show both titles and the pension fund line. The tax certificate title and the annual report title decide a fund product by the product words rule, and a title whose words hold "פנסיה", or a line naming a pension fund, decides a pension fund. A Meitav study fund file also prints the line "שם קופת הגמל" with the name of the study fund, so a line that names a fund never decides a fund product. The marks of life insurance with no savings and of managers insurance are those of Phoenix. A file whose marks name two products gets no answer. No provident fund file of Meitav was read yet.
- **Migdal.** Real pension fund files of 2026-12-30 show the tax certificate title "אישור מס עבור קרן פנסיה", the annual report title of the pension fund and the pension fund line. The rules are those of Meitav. No provident fund file, no study fund file and no insurance file of Migdal was read yet; the rules of Migdal change alone when one is read.

What the decision means for the client's list SHALL NOT change with this requirement: the file, or each part of it, is filed by the rules of its site for its product. On the five sites other than Altshuler Shaham a provident fund file and an investment provident fund file are files of the site's pension and provident fund document, as a pension fund file is. A file of life insurance with no savings is left out as the requirement "A downloaded file that is no document of the list is left out" states, and a managers insurance file is filed as the requirement "Managers insurance is a product of a download" states.

The tax authority download is not covered: that site names every file itself.

#### Scenario: A provident fund report in a place named for two products
- **WHEN** a Menora Mivtachim download brings one file from the sector "גמל והשתלמות", and the text of the file holds the title "אישור מס עבור קופת גמל"
- **THEN** the file is decided as a provident fund, it goes to the client's pension and provident fund item of that site, no study fund item is created or changed, and no model call is made for this decision

#### Scenario: A study fund report in a place named for pensions
- **WHEN** a download brings a file from a place whose name holds "פנסיה", and the text of the file holds the title "אישור מס עבור קרן השתלמות" and no other mark
- **THEN** the file is decided as a study fund

#### Scenario: A pension fund report in a place nobody mapped
- **WHEN** a download brings a file from a section the platform has no word for, and the text of the file holds the line "שם קרן הפנסיה"
- **THEN** the file is decided as a pension fund

#### Scenario: A managers insurance report from an unknown section
- **WHEN** a download brings a file from a section the platform has no word for, and the file holds "שם חברת הביטוח" and the title "אישור מס להצהרת הון", and no line naming a pension fund
- **THEN** the file is decided as managers insurance by code, and no model call is made for this decision

#### Scenario: A file from the pension section
- **WHEN** a download brings a file from a section whose name holds "פנסיה", and the text of the file holds the line "שם קרן הפנסיה"
- **THEN** the file is decided as a pension fund by that line, and the name of the section decides nothing

#### Scenario: The word גמל outside the title
- **WHEN** a file holds the title "אישור מס עבור קרן השתלמות", a company name with the word "גמל" and the words "קופת הגמל"
- **THEN** the file is decided as a study fund

#### Scenario: The words of a line come in the opposite order
- **WHEN** the text of a pension fund file holds the line "מקיפה פנסיה הפניקס :הפנסיה קרן שם"
- **THEN** the file is decided as a pension fund

#### Scenario: Marks of two products in one file
- **WHEN** one file holds a line naming a pension fund and a line naming an insurance company
- **THEN** code gives no answer for that file, no model call is made, and the file is handled as a file code does not recognise

#### Scenario: A file code cannot decide
- **WHEN** a file holds readable text and none of the marks, and the site gave it no account number
- **THEN** code gives no answer for that file, no model call is made, and the file is handled as a file code does not recognise

#### Scenario: The mark is in another file of the same account
- **WHEN** a Harel download brings two files of account 167211295, the first is a short report with no mark, and the second is a tax certificate titled "אישור מס עבור קופת גמל"
- **THEN** both files are decided as a provident fund

#### Scenario: Two accounts in one download
- **WHEN** a Harel download brings files of account A whose title names a provident fund and files of account B whose title names a study fund
- **THEN** the files of account A are decided as a provident fund and the files of account B as a study fund

#### Scenario: One file of three funds
- **WHEN** an Altshuler Shaham download brings a seven-page file from the tab "גמל": two annual report pages of the study fund, one of the investment provident fund, one of the provident fund, and then the tax certificate pages of the three products
- **THEN** the file is cut into three parts: the study fund part with pages 1, 2 and 5, the investment provident fund part with pages 3 and 6, and the provident fund part with pages 4 and 7, and no model call is made

#### Scenario: Two titles of different products in a Phoenix file
- **WHEN** one Phoenix file holds the title "אישור מס עבור קרן השתלמות" and the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** code gives no answer for that file, it is not cut, and it is handled as a file code does not recognise

#### Scenario: A pension file from the tab of the provident funds
- **WHEN** an Altshuler Shaham download brings from the tab "גמל" a file whose pages all print titles of the pension fund
- **THEN** the file is decided as a pension fund and is not cut, and the tab decides nothing

#### Scenario: One page with titles of two products
- **WHEN** one page of an Altshuler Shaham file prints the titles "אישור מס עבור קרן השתלמות" and "אישור מס עבור קופת גמל"
- **THEN** code gives no answer for that file, it is not cut, and it is handled as a file code does not recognise

#### Scenario: The same two stages on every site
- **WHEN** a download from Altshuler Shaham and a download from Meitav each bring one file
- **THEN** in both, the download code hands the file over with its place and says nothing of what it is, and then code classifies the file from its text with the rules of its own site

#### Scenario: The rules of one site change alone
- **WHEN** a mark is added to the rules of Menora Mivtachim, from a real Menora file
- **THEN** what is decided for a file of Phoenix, with the same text as before, does not change

#### Scenario: A file of an Altshuler tab with no title
- **WHEN** an Altshuler Shaham download brings a file in which code finds no mark
- **THEN** no model call is made, the file is not filed by the tab it came from, and it is handled as a file code does not recognise

### Requirement: A downloaded file that is no document of the list is left out
A wide download also brings files the list has no use for. A file SHALL be left out when code decided it as life insurance with no savings. A file SHALL also be left out when code decided a product for which the client's list has no document type at that site: managers insurance at a site that is no insurance company, and managers insurance for a client of an agent type whose list has no managers insurance type.

A file that is left out SHALL NOT be attached to any item, SHALL NOT cause an item to be created, SHALL NOT be kept among the client's files, and SHALL NOT be counted in the texts to the client and to the accountant. The other files of the download SHALL be delivered as usual. When every file of a download was left out, the session SHALL end with the existing "no documents on the site" outcome.

A file that code does not recognise SHALL NOT be left out by this rule. It is kept, as the requirement "A downloaded file that code does not recognise is kept and attached to no item" states.

#### Scenario: A savings policy and a risk policy
- **WHEN** a download brings two files, the first is decided as managers insurance and the second holds the words "ללא מרכיב חיסכון"
- **THEN** the first file is attached to the managers insurance item, the second file is attached to no item and is not stored, and the confirmation counts one document

#### Scenario: Managers insurance for a client of the annual report agent
- **WHEN** a Phoenix download for a client of the annual report agent brings a pension fund file and a managers insurance file
- **THEN** the pension fund file is attached to the pension item, and the managers insurance file is left out

#### Scenario: Only files that are left out
- **WHEN** every file of a download is left out
- **THEN** no item changes, no item is created, and the session ends with the "no documents on the site" outcome

#### Scenario: A list of deposits
- **WHEN** a download for a client of the annual report agent brings a file that lists deposits and holds no mark
- **THEN** the file is not left out by this rule: it is kept with no item, as a file code does not recognise, and no model reads it

#### Scenario: The read fails
- **WHEN** a downloaded file has no text that code can read
- **THEN** no model reads the file, and it is not left out by this rule: it is kept with no item, as a file code does not recognise, and the other files are delivered

### Requirement: The trace shows every downloaded file and what was decided for it
Every file of a download from one of the six fund sites that reached the decision of what it is SHALL have one trace step of its own, named `classify_fetched_file`. The step SHALL have the same form for every site; the marks it lists are the marks of the rules of that site. For a file that is stored, the step SHALL belong to that file: it is shown in the block of the file, before the call that reads the content of the file. For a file that is not stored (a file that was left out), the step SHALL be shown in the main list, before the delivery step.

The step SHALL show what code was given and what code decided:

- the site, the place on the site the file came from as the site prints it, and the name of the row;
- every mark code looked for, and for each one whether it was found in the text;
- when the rules of the site read page by page: the number of pages, and for each page the product its title names and whether that title is an annual report title or a tax certificate title;
- the product that was decided, or that the file was cut and into which parts (the product and the pages of each), or that the file was not recognised and why: no readable text, no mark, a page with titles of two products, marks of two products, too many pages, or a cut that failed;
- whether the product came from the marks of the file itself or from another file of the same account, and then the name of that file;
- the document type the product stands for in the client's list;
- what happened to the file: attached to which list item, whether the delivery created that item, left out and why, or kept with no item.

A file that was cut SHALL have the step in its own block, and the files cut from it SHALL be shown on the row of that step, as chips in page order. Each file cut from it SHALL have a `classify_fetched_file` step in its own block, with its product, its pages in the original, and its list item.

A step of a file that was not recognised SHALL be a warning. The step SHALL hold no personal detail of the client: of a deciding line, only the fixed words of the mark and the product words of a title are kept. For a stored file, the window of the step SHALL show the file next to the step, as it does for every step of a file.

The summary step of the product read (`document_fetch.product_read`) and the step of a cut Altshuler Shaham file (`document_fetch.file_split`) SHALL NOT be written any more. Such steps of older downloads SHALL stay readable.

The download itself SHALL log every section, product and report type the site offered, and every row it dropped with the reason. This is how a new kind of document is found.

#### Scenario: A file that was attached
- **WHEN** a file from the Menora sector "גמל והשתלמות" is decided as a provident fund by the title "אישור מס עבור קופת גמל" and attached to the client's provident fund item
- **THEN** the block of the file shows a `classify_fetched_file` step before its `File Content Extraction` call, and the step names the site, the sector "גמל והשתלמות", the row, the mark that was found, the provident fund product and the item

#### Scenario: A file that was left out
- **WHEN** a file is decided as life insurance with no savings
- **THEN** a `classify_fetched_file` step in the main list names the file, that product and the mark that was found, and says the file was left out

#### Scenario: A file that was not recognised
- **WHEN** code finds no mark in a file
- **THEN** the block of the file shows a `classify_fetched_file` step that is a warning, lists every mark as not found, and says the file was kept with no item

#### Scenario: A product taken from the account
- **WHEN** a Harel short report with no mark takes the product of the tax certificate of the same account
- **THEN** the step of the short report says the product came from the account, and names the tax certificate file

#### Scenario: Two files of one download
- **WHEN** a download delivers a pension fund file and a study fund file
- **THEN** each file has its own step in its own block, and no summary step of the product read is written

#### Scenario: A file that was cut
- **WHEN** an Altshuler Shaham file of seven pages is cut into three parts
- **THEN** the block of the file shows a `classify_fetched_file` step with the product of each of the seven pages and three chips, the block of each part shows its own `classify_fetched_file` step with its product, its pages and its item, and no `document_fetch.file_split` step is written

#### Scenario: The same step for every site
- **WHEN** an Altshuler Shaham download and a Menora Mivtachim download each deliver one pension fund file
- **THEN** the two files have steps of the same name, with the same rows

### Requirement: A downloaded file whose product was read goes to the list item the read named
The decision of what a downloaded file is can also name the list item the file belongs to. Code names an item through the title it found in the file (the product words after "אישור מס עבור"): the live item of the site and of the file's kind whose name holds these words. It names an item only when exactly one such item exists. When the decision names an item, and that item is live (not replaced and not marked as not needed), names the site of the download, and is of the product kind decided for the file, the platform SHALL attach the file to that item.

In every other case the platform SHALL choose the item as it does without this rule: the decision named no item, the file was decided by a mark that is no title, the named item is replaced or not needed, or two items hold the words of the title.

When a site gives an account number per file and a file took its product from another file of the account, the file SHALL go to the item named for the file that decided the product.

This rule SHALL NOT change the list by itself: it never creates an item, never reopens an item, and never moves a file that was attached before the download. A file that gets a new item because the list had no live item of its kind for the site is not affected.

#### Scenario: Two items of one kind at the same site
- **WHEN** the client's list holds a pending Phoenix pension fund item and a pending Phoenix קופת גמל להשקעה item, and a downloaded file holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the file is attached to the קופת גמל להשקעה item, and the pension fund item gets no file from this download

#### Scenario: The title matches exactly one item
- **WHEN** code finds the title "אישור מס עבור קופת גמל" in a file downloaded from Harel, and the client's list holds one live Harel item whose name holds "קופת גמל" and one live Harel pension fund item
- **THEN** the file is attached to the Harel קופת גמל item

#### Scenario: Two items hold the words of the title
- **WHEN** code finds a title in a file, and two live items of the site and kind hold the words of that title in their names
- **THEN** the title names no item, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names no item
- **WHEN** a file is decided as a pension fund by the line "שם קרן הפנסיה", which is no title
- **THEN** the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item of another site
- **WHEN** a file downloaded from Phoenix holds the title "אישור מס עבור קופת גמל להשקעה", and the only list item whose name holds "קופת גמל להשקעה" names Harel
- **THEN** the title names no item, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item of another kind
- **WHEN** a file is decided as a provident fund, and the only live item of the site whose name holds the words of its title is a study fund item
- **THEN** that item is not named, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item marked as not needed
- **WHEN** the only item of the site and kind whose name holds the words of the title is marked as not needed
- **THEN** the named item is ignored and stays not needed

#### Scenario: A site that does not read the product
- **WHEN** a file is downloaded from the tax authority, or is a file of an Altshuler Shaham download, whose own rules choose the item by the fund product
- **THEN** the file is attached as the rules of that site state

#### Scenario: A Harel account with several files
- **WHEN** a Harel download brings three files of one account, the title of one of them decides a provident fund and names the client's Harel provident fund item, and the list also holds a Harel pension item
- **THEN** all three files are attached to the Harel provident fund item

### Requirement: Fetched files are exempt from content analysis
A file the platform fetches from an external site on the client's behalf SHALL be stored with the analysis status "not needed" from the moment it is saved. It SHALL never be visible with the status "pending". Such a file SHALL NOT be quarantined and SHALL NOT count as client-supplied evidence for any planner-proposed state change. The agent's transcript view of a fetched file that is linked to a document SHALL state that content analysis does not apply because the platform fetched the file itself and linked it to its document. The view of a fetched file that code did not recognise is stated in the requirement "A downloaded file that code does not recognise is kept and attached to no item".

One exception: the original of a fetched file that code cut into one file per product SHALL be stored with the analysis status "split" from the moment it is saved, and every file cut from it SHALL be stored with the status "not needed". The agent's transcript view of such an original SHALL state that the platform split it into separate files and that it is never matched to a document.

#### Scenario: A fetched file that code cut
- **WHEN** a fetch session delivers a file that code cut into three files
- **THEN** the original carries the status "split" and is linked to no document, and each of the three files cut from it carries the status "not needed"

#### Scenario: Delivery of a fetched document
- **WHEN** a fetch session delivers one or more documents for a client
- **THEN** every saved file carries analysis status "not needed", and every file that was recognised is linked to its target document as today

#### Scenario: Agent reads a fetched file
- **WHEN** the agent prompt lists a file with status "not needed" that is linked to a document
- **THEN** the file's analysis line says content analysis is not applicable because the platform fetched the file and linked it, not that analysis is unavailable or pending

#### Scenario: Existing fetched files
- **WHEN** the backfill migration runs against a database holding fetched files still marked "pending"
- **THEN** those files are updated to "not needed" and files from other sources are left unchanged

### Requirement: A downloaded file cut by code keeps its original and gives one file per part
Where the classification rules of a site answer that a downloaded file holds several products (today: Altshuler Shaham), the cut SHALL be decided by code alone, from the text of the file, with no model call. The original file SHALL be stored unchanged. The original SHALL NOT be attached to a list item, SHALL NOT count as evidence for collecting a document, SHALL NOT be sent to the file check, and SHALL NOT be attached by a planner action. The agent SHALL see the original marked as split into separate files.

Each part SHALL be stored as a file of the same client and of the same delivery message as the original. It SHALL hold exactly the pages of its part, in the order of the original, and SHALL record its original and its pages. A part SHALL be treated like any downloaded file: attached to a list item by the site's rule, and sent to the file check on its own.

Delivering the same session again SHALL NOT create a second copy of the original or of any part. When the cut or the storing of a part fails, no part of that file SHALL stay stored, and the whole file SHALL be kept as a file code does not recognise: stored, attached to no item, with a warning step that says the cut failed. It SHALL NOT be filed by the place it came from.

#### Scenario: A file cut into three parts
- **WHEN** code cuts a downloaded seven-page file into three parts
- **THEN** four files are stored for the delivery: the original, linked to no item, and three files that each hold the pages of one part and point to the original

#### Scenario: The file check reads one part
- **WHEN** the provident fund part of a cut file is attached to the client's provident fund item
- **THEN** the file check of that item reads the two pages of the provident fund part only, not the pages of the other funds

#### Scenario: The planner tries to attach the original
- **WHEN** the planner's answer attaches the original of a cut file to a list item
- **THEN** the attach is refused, the original stays unlinked, and the item is not collected because of it

#### Scenario: The same session is delivered twice
- **WHEN** the delivery of a session runs a second time after it stored the original and three parts
- **THEN** no additional file is stored

#### Scenario: The cut fails
- **WHEN** the PDF library fails while it builds the second of three parts
- **THEN** no part of that file stays stored, the file is stored whole with no item and a warning step, and the delivery completes

## ADDED Requirements

### Requirement: A downloaded file that code does not recognise is kept and attached to no item
A file of a download from one of the six fund sites is not recognised when code gives no answer for it: it has no readable text, it holds no mark, one of its pages prints titles of two products, or its marks name two products in a way code cannot cut, and no other file of its account decides for it. A file that code decided to cut is also not recognised when the cut fails or a part cannot be stored: no part of it stays, and the file is kept whole. The platform SHALL NOT read such a file with a model, and SHALL NOT fall back to the place of the file on the site (a sector, a product, a card, a tab). This holds for Altshuler Shaham as for the other sites: a file is no longer filed by the tab it came from.

A file that is not recognised SHALL be stored with the client's files, so that the owner can open it from the trace and add the missing mark. It SHALL be attached to no list item. It SHALL NOT cause an item to be created, reopened or marked as received. It SHALL NOT be counted in the texts to the client and to the accountant, and SHALL NOT be attached to the email that carries the copies. The file check of a list item SHALL NOT run for it. The other files of the download SHALL be delivered as usual.

The agent's view of such a file SHALL say that the platform downloaded the file from the site, that code could not tell what the file is, and that it is attached to no item. It SHALL tell the agent not to tie the file to an item, not to tell the client that a document was received because of it, and that the item the download was for is still missing.

When a download holds no file that is attached to an item, and at least one file was not recognised, the session SHALL end with the existing "no documents on the site" outcome. The stored error text and the failure step in the trace SHALL say that files were downloaded and none was recognised. The files that were not recognised SHALL still be stored.

#### Scenario: One file is recognised and one is not
- **WHEN** a Meitav download brings a file decided as a pension fund and a file in which code finds no mark
- **THEN** the pension fund file is attached to the pension item and checked, the second file is stored and attached to no item, the confirmation counts one document, the email carries one file, and no model call is made for the second file

#### Scenario: The study fund item stays as it was
- **WHEN** the client's list holds a waiting study fund item of the site, and the only file from the site's study fund place is not recognised
- **THEN** the study fund item stays waiting, and no item is created

#### Scenario: No file is recognised
- **WHEN** a download brings two files and code recognises neither
- **THEN** both files are stored with no item, the session ends with the "no documents on the site" outcome, and the failure step says that two files were downloaded and none was recognised

#### Scenario: The agent sees the file
- **WHEN** the planner runs after a download that left a file with no item
- **THEN** the line of that file says the platform downloaded it and could not tell what it is, and the agent does not tie it and does not tell the client it was received

#### Scenario: An Altshuler file with no title
- **WHEN** an Altshuler Shaham download brings a pension fund file that is decided, and a file from the tab "גמל" in which code finds no title
- **THEN** the pension fund file is delivered as usual, the second file is stored with no item and a warning, and it is not attached to the item the tab stands for

#### Scenario: The cut fails
- **WHEN** code decides to cut a file into three parts, and building the second part fails
- **THEN** no part of that file stays stored, the file is stored whole with no item, its step is a warning that says the cut failed, and the other files are delivered

#### Scenario: A file with no readable text for a client of the annual report agent
- **WHEN** a download for a client of the annual report agent brings a scanned file with no text
- **THEN** the file is stored with no item, and no model reads it
