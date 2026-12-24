## MODIFIED Requirements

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
