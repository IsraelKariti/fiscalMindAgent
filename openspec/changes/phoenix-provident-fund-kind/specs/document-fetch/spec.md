## ADDED Requirements

### Requirement: A downloaded file whose product was read goes to the list item the read named
Some sites list two products in one group, and the platform then reads the product of a downloaded file from the file's content before it chooses a list item (Harel, Phoenix). The read is done by code from the text of the file, or by a file classification call, as the site's own rules say. Either read can name the list item the file belongs to. When the read names an item, and that item is live (not replaced and not marked as not needed), names the site of the download, and is of the product kind decided for the file, the platform SHALL attach the file to that item.

A read by code names an item through the title it found in the file (the product words after "אישור מס עבור"): the live item of the site and of the file's kind whose name holds these words. It names an item only when exactly one such item exists. A read by a file classification call names the item that call matched.

In every other case the platform SHALL choose the item as it does without this rule: the read named no item, the named item is of another site or another kind, the named item is replaced or not needed, or the product of the file was not read at all.

When a site gives an account number per file and the product is decided once per account, every file of the account SHALL go to the item named for the file that decided the product.

This rule SHALL NOT change the list by itself: it never creates an item, never reopens an item, and never moves a file that was attached before the download. A file that gets a new item because the list had no live item of its kind for the site is not affected.

#### Scenario: Two items of one kind at the same site
- **WHEN** the client's list holds a pending Phoenix pension fund item and a pending Phoenix קופת גמל להשקעה item, and the read of a downloaded file decides a provident fund and names the קופת גמל להשקעה item
- **THEN** the file is attached to the קופת גמל להשקעה item, and the pension fund item gets no file from this download

#### Scenario: The title matches exactly one item
- **WHEN** code finds the title "אישור מס עבור קופת גמל" in a file downloaded from Harel, and the client's list holds one live Harel item whose name holds "קופת גמל" and one live Harel pension fund item
- **THEN** the file is attached to the Harel קופת גמל item

#### Scenario: Two items hold the words of the title
- **WHEN** code finds a title in a file, and two live items of the site and kind hold the words of that title in their names
- **THEN** the title names no item, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names no item
- **WHEN** the read decides the product of a file and names no list item
- **THEN** the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item of another site
- **WHEN** a file classification call that reads a file downloaded from Phoenix names a list item whose name mentions Harel
- **THEN** the named item is ignored, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item of another kind
- **WHEN** the read decides a provident fund for a file and a file classification call names a study fund item of the same site
- **THEN** the named item is ignored, and the file is attached to the item the platform chooses without this rule

#### Scenario: The read names an item marked as not needed
- **WHEN** the read names an item of the right site and kind that is marked as not needed
- **THEN** the named item is ignored and stays not needed

#### Scenario: A Harel account with several files
- **WHEN** a Harel download brings three files of one account, the read of one of them decides a provident fund and names the client's Harel provident fund item, and the list also holds a Harel pension item
- **THEN** all three files are attached to the Harel provident fund item

#### Scenario: A site that does not read the product
- **WHEN** a file is downloaded from a site that names the product of every file by itself
- **THEN** the file is attached as before this change
