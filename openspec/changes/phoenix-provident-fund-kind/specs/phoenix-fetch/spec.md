## ADDED Requirements

### Requirement: The product of a Phoenix file in the shared sector is read from the file
The Phoenix reports list shows study funds (קרן השתלמות) and provident funds (קופת גמל, קופת גמל להשקעה) under one sector, "גמל והשתלמות", and a row names no product. For every file downloaded from that sector, the platform SHALL decide the product from the content of the file, before it chooses the list item of the file and before it writes the confirmation to the client. The platform SHALL NOT decide the product from the sector alone.

Code SHALL decide the product first, with no model call. It reads the text of the file and takes the title of the tax certificate: the words that follow "אישור מס עבור" on that line. A title that holds "השתלמות" SHALL decide a study fund. A title that holds "גמל" and not "השתלמות" SHALL decide a provident fund. Words outside that title SHALL NOT decide the product: the company name "הפניקס פנסיה וגמל" and the words "קופת הגמל" appear in a study fund file too. The same file SHALL always give the same answer.

Code SHALL give no answer when the file has no readable text, when it holds no such title, when the title names neither product, or when two such titles in the file name different products. Only then the platform SHALL read the product with a file classification call.

The product SHALL be decided for each file on its own: the site shows no account number per row, so two files of that sector are never assumed to be one account.

Files downloaded from a sector that contains "פנסיה" SHALL stay the pension / provident kind without a read.

#### Scenario: A study fund and a provident fund under the same report name
- **WHEN** the download brings two files from the "גמל והשתלמות" sector, both named "דוח שנתי מקוצר ואישור מס 2025", the first holds the title "אישור מס עבור קרן השתלמות" and the second holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the first file is handled as the Phoenix study fund kind and the second as the Phoenix pension / provident kind, and no model call is made for this decision

#### Scenario: The word גמל outside the title
- **WHEN** a file holds the title "אישור מס עבור קרן השתלמות", the company name "הפניקס פנסיה וגמל בע"מ" and the words "קופת הגמל"
- **THEN** the file is handled as the study fund kind

#### Scenario: Two study funds
- **WHEN** the download brings two files from the "גמל והשתלמות" sector and both hold the title "אישור מס עבור קרן השתלמות"
- **THEN** both files are handled as the study fund kind, as before this change

#### Scenario: Only a provident fund
- **WHEN** the download brings one file from the "גמל והשתלמות" sector and it holds the title "אישור מס עבור קופת גמל"
- **THEN** the file is handled as the pension / provident kind and nothing is handled as a study fund

#### Scenario: A file with no title line
- **WHEN** a file of the "גמל והשתלמות" sector holds readable text and no line with "אישור מס עבור"
- **THEN** the product of that file is read with a file classification call, and the answer of that call decides the kind

#### Scenario: A file with no readable text
- **WHEN** a file of the "גמל והשתלמות" sector is a scanned image with no text, or its text cannot be read
- **THEN** the product of that file is read with a file classification call

#### Scenario: Two titles that disagree
- **WHEN** one file holds the title "אישור מס עבור קרן השתלמות" and also the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** code gives no answer for that file, and its product is read with a file classification call

#### Scenario: A file of the pension sector
- **WHEN** a file comes from the "חיים/פנסיה" sector
- **THEN** it is handled as the pension / provident kind and its content is not read for this decision

### Requirement: A Phoenix provident fund file is filed under the provident fund item
A file that the read decided is a provident fund SHALL follow every rule of the Phoenix pension / provident kind: it is attached to a live Phoenix pension or provident fund item of the client when the list has one; otherwise an item of the catalog type "קופת גמל / פנסיה" is created or settled as needed with "— הפניקס" in its name, as for any fetched kind the list lacks. The platform SHALL NOT attach the file to a study fund item, and SHALL NOT create or settle a study fund item for a download that brought no study fund file. The file is then checked against the requirements of its own item, so a provident fund file is opened and checked even when a study fund file of the same download passed its check.

When code decided the product from the title, the title SHALL also name the list item: the live Phoenix item of the file's kind whose name holds the product words of the title (for example "קופת גמל להשקעה"). The title names an item only when exactly one such item exists. When no item or several items hold these words, the title names no item, and the file is attached by the rule that holds without it.

#### Scenario: The list holds a study fund item and a provident fund item
- **WHEN** the client has a pending Phoenix study fund item and a pending item "אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025", and the download brings one study fund file and one provident fund file
- **THEN** the study fund file is attached to the study fund item, the provident fund file is attached to the קופת גמל להשקעה item, both items are marked received, and each file is checked for its own item

#### Scenario: The list also holds a Phoenix pension fund item
- **WHEN** the client has a pending Phoenix pension fund item and a pending Phoenix קופת גמל להשקעה item, and a downloaded file holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the file is attached to the קופת גמל להשקעה item, and the pension fund item gets no file from this download

#### Scenario: Two items hold the words of the title
- **WHEN** the client has two live Phoenix items whose names both hold "קופת גמל להשקעה", and a downloaded file holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the title names no item, and the file is attached by the rule that holds without it

#### Scenario: The follow-up does not ask for the provident fund report again
- **WHEN** a study fund file and a provident fund file of one download are each attached to their own item and both pass their checks
- **THEN** the planner sees both items as approved, and its reply does not ask the client to send the קופת גמל להשקעה report

#### Scenario: The list holds no Phoenix provident fund item
- **WHEN** the client has no live Phoenix pension or provident fund item, and the download brings a provident fund file from the "גמל והשתלמות" sector
- **THEN** an item of the type "קופת גמל / פנסיה" named with "— הפניקס" is created or settled as needed, the file is attached to it, and the confirmation tells the client it was found at הפניקס and added to the list

#### Scenario: The client said they have no study fund
- **WHEN** the client's study fund item is marked not needed, and the download brings only a provident fund file from the "גמל והשתלמות" sector
- **THEN** the study fund item stays not needed

### Requirement: A Phoenix file whose product cannot be read is handled as before
When neither read gives a product for a file (code finds no title, and the file classification call fails or answers a document type other than provident fund / pension and study fund), the file SHALL be handled as the study fund kind, as before this change. A failed read SHALL NOT fail the delivery, SHALL NOT drop a file, and SHALL NOT delay the delivery beyond the time of the reads themselves.

#### Scenario: No title and the reading call fails
- **WHEN** a file of the "גמל והשתלמות" sector holds no title line and the file classification call for it fails
- **THEN** the file is delivered and filed as the study fund kind, and the delivery completes

#### Scenario: No title and the answer is another document type
- **WHEN** a file of the "גמל והשתלמות" sector holds no title line and the file classification call reads it as a document type that is neither a provident fund / pension nor a study fund
- **THEN** the file is filed as the study fund kind

#### Scenario: The text of the file cannot be read and the model reads it
- **WHEN** reading the text of a file fails and the file classification call reads the file as a provident fund
- **THEN** the file is filed as the pension / provident kind

#### Scenario: One file is decided and another is not
- **WHEN** the first file of the sector holds a provident fund title, and the second file holds no title and its file classification call fails
- **THEN** the first file is filed as the pension / provident kind and the second as the study fund kind

### Requirement: The trace shows the product read of a Phoenix download
For every Phoenix delivery that holds at least one file from the "גמל והשתלמות" sector, the client's trace SHALL carry one step, before the delivery step, with one line per file of that sector. The line SHALL give the name of the file, the product decided, how it was decided (from the text of the file, from a file classification call, or kept as before because nothing could be read), and the list item that was named, when one was. A file classification call made for this read SHALL appear in the client's list of model calls under the file classification stage; a file decided from its text adds no model call. A delivery with no file from that sector SHALL carry no such step.

#### Scenario: A study fund and a provident fund decided from the text
- **WHEN** a Phoenix delivery holds one study fund file and one provident fund file from the "גמל והשתלמות" sector, and both hold a title line
- **THEN** the trace shows one step with two lines, one with the study fund product and one with the provident fund / pension product, each line says the product was decided from the text of the file, the step comes before the delivery step, and the client's list of model calls gets no new call for it

#### Scenario: A file decided by a model call
- **WHEN** a file holds no title line and the file classification call reads it as a provident fund
- **THEN** the line of that file says the product was decided by a file classification call, and that call is in the client's list of model calls

#### Scenario: Nothing could be read
- **WHEN** neither read gives a product for a file
- **THEN** the line of that file says it was kept as a study fund because the product could not be read

#### Scenario: A pension-only delivery
- **WHEN** a Phoenix delivery holds only files from the "חיים/פנסיה" sector
- **THEN** the trace carries no product-read step

## MODIFIED Requirements

### Requirement: Phoenix downloads carry the on-site report name
Each downloaded file SHALL be the PDF the site itself serves for that row, with its on-site report name kept as the document title. The file label stored with the document SHALL be the report name followed by "הפניקס" and the tax year. The WhatsApp confirmation and the email SHALL name the products fetched and list the report names when more than one file was fetched.

The product words SHALL follow the product decided for each file, not the sector alone: "קרן ההשתלמות" for a study fund file, "קופת הגמל" for a file of the "גמל והשתלמות" sector that was read as a provident fund, and "הפנסיה" for a file of a pension sector. The sentence that tells the client a document was also found at הפניקס and added to the list SHALL use the same words.

#### Scenario: Two study-fund files delivered
- **WHEN** the client holds two study funds at Phoenix and two rows named "דוח שנתי מקוצר ואישור מס 2024" are delivered for the study fund
- **THEN** both files are labelled "דוח שנתי מקוצר ואישור מס 2024 — הפניקס 2024", the WhatsApp line says the study-fund documents were fetched from הפניקס, and the email lists both names

#### Scenario: A study fund file and a provident fund file delivered
- **WHEN** the download brings one study fund file and one file read as a provident fund, both from the "גמל והשתלמות" sector
- **THEN** the WhatsApp confirmation says that 2 annual reports of "קרן ההשתלמות וקופת הגמל" were fetched from הפניקס, and it does not say that 2 study fund reports were fetched

#### Scenario: Only a provident fund file delivered
- **WHEN** the download brings only a file read as a provident fund
- **THEN** the WhatsApp confirmation, the email subject and the email body name "קופת הגמל" and do not name a study fund

#### Scenario: A file whose product could not be read
- **WHEN** neither read gives a product for a file of the "גמל והשתלמות" sector
- **THEN** the client texts name it as a study fund, as before this change
