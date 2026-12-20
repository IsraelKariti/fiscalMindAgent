## ADDED Requirements

### Requirement: The product of a Harel account in the shared group is read from its files
The Harel reports page lists provident funds (קופת גמל) and study funds (קרן השתלמות) in one group, "גמל והשתלמות", and shows no product per account. For every file downloaded from that group, the platform SHALL decide the product from the content of the downloaded files, before it chooses the list item of the file. The platform SHALL NOT decide the product from the group alone.

The product SHALL be decided per account number: when the content of one file of an account shows that the account is a provident fund or a study fund, every file of that account in the same download SHALL get that product. A file with no account number SHALL be decided on its own.

Files downloaded from the "פנסיה" group SHALL stay the pension / provident kind without a read.

#### Scenario: A provident fund account
- **WHEN** the "גמל והשתלמות" group lists three files of account 167211295 for 2025, and the tax certificate among them is titled "אישור מס עבור קופת גמל"
- **THEN** all three files are handled as the Harel pension / provident kind, and none of them is handled as a study fund

#### Scenario: A study fund account
- **WHEN** the "גמל והשתלמות" group lists two files of one account, and their content shows a study fund
- **THEN** both files are handled as the Harel study fund kind, as before this change

#### Scenario: One provident fund and one study fund in the same download
- **WHEN** the group lists files of account A, a provident fund, and files of account B, a study fund
- **THEN** the files of account A are handled as the pension / provident kind and the files of account B as the study fund kind

#### Scenario: Only one file of the account shows the product
- **WHEN** an account has two files, the first is read as another document type and the second is read as a provident fund
- **THEN** both files of the account are handled as the pension / provident kind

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
When the read gives no product for an account (the reading call fails for every file of the account, or every answer is a document type other than provident fund / pension and study fund), the files of that account SHALL be handled as the study fund kind, as before this change. A failed read SHALL NOT fail the delivery, SHALL NOT drop a file, and SHALL NOT delay the delivery beyond the time of the reading calls themselves.

#### Scenario: The reading call fails
- **WHEN** the reading call fails for every file of an account
- **THEN** the files of that account are delivered and filed as the study fund kind, and the delivery completes

#### Scenario: The answer is another document type
- **WHEN** every file of an account is read as a document type that is neither a provident fund / pension nor a study fund
- **THEN** the files of that account are filed as the study fund kind

#### Scenario: One account is read and another is not
- **WHEN** account A is read as a provident fund and no file of account B gives a product
- **THEN** the files of account A are filed as the pension / provident kind and the files of account B as the study fund kind

### Requirement: The trace shows the product read of a Harel download
For every Harel delivery that holds at least one file from the "גמל והשתלמות" group, the client's trace SHALL carry one step, before the delivery step, that lists every account of that group with: the account number, the name of the file whose content decided the product (when one did), the product decided, and whether the product was read or kept as before because nothing could be read. Each reading call SHALL appear in the client's list of model calls under the file classification stage. A delivery with no file from that group SHALL carry no such step.

#### Scenario: A provident fund account was read
- **WHEN** a Harel delivery holds three files of account 167211295 and the read decides a provident fund
- **THEN** the trace shows one step that names account 167211295, the file that decided it, and the provident fund / pension product, and the step comes before the delivery step

#### Scenario: Nothing could be read
- **WHEN** no file of an account gives a product
- **THEN** the step lists that account as kept as a study fund because the product could not be read

#### Scenario: A pension-only delivery
- **WHEN** a Harel delivery holds only files from the "פנסיה" group
- **THEN** the trace carries no product-read step
