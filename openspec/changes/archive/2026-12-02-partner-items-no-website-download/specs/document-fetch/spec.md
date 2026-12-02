## ADDED Requirements

### Requirement: A download is offered only for the client's own items
The planner's system instructions SHALL state that a website download logs in with the client's own ID number and phone number, and so brings only documents of the client's own accounts. They SHALL instruct the agent that a list item that belongs to the spouse is never offered for download, never gets the action that records the client's agreement, and never gets the action that starts a login. They SHALL instruct the agent to ask the client to send the spouse's document as a file instead. The agent SHALL judge who owns an item from the item's title and description in `REQUIRED DOCUMENTS` and from the client's own words in `SUBMITTED QUESTIONNAIRE` and in the conversation.

When one site holds a waiting document of the client and a waiting document of the spouse, the instructions SHALL tell the agent to offer and download only the client's documents, and to ask for the spouse's document as a file.

When an agreement was already recorded for a download that covers only items of the spouse, the instructions SHALL tell the agent to cancel that download and to ask for the file instead.

This requirement is a rule for the agent. The platform's code SHALL keep deciding which documents wait for download as before; it does not read the owner of an item.

#### Scenario: The only waiting item at a site belongs to the spouse
- **WHEN** the `WEBSITE DOWNLOADS` section shows the Altshuler Shaham pension as waiting for download, and the item behind it has the description "קרן פנסיה של בן הזוג"
- **THEN** the agent's message does not offer a download from Altshuler Shaham, the agent takes no download action, and the message asks the client to send the spouse's pension document

#### Scenario: The client and the spouse each have a waiting item at the same site
- **WHEN** the `WEBSITE DOWNLOADS` section shows the Harel study fund as waiting for download, with one item of the client and one item of the spouse behind it
- **THEN** the agent may offer the download for the client's study fund, and asks the client to send the spouse's study fund document as a file

#### Scenario: The client's own item is offered as before
- **WHEN** the `WEBSITE DOWNLOADS` section shows a waiting document whose item names no spouse and nothing in the questionnaire or the conversation gives it to the spouse
- **THEN** the agent may offer the download as before

#### Scenario: An agreement exists for a spouse-only download
- **WHEN** a site's state in `WEBSITE DOWNLOADS` is "the client agreed" and every waiting item of that site belongs to the spouse
- **THEN** the agent cancels the download, does not start the login, and asks the client to send the file

### Requirement: The downloads section names the list items behind each waiting document
For every document line of a site in the `WEBSITE DOWNLOADS` section whose status is "waiting for download", the section SHALL list, directly under that line, every pending item of `REQUIRED DOCUMENTS` that the line stands for. Each such item line SHALL show the item's id, its title, and its description when it has one. The title and the description SHALL be the same texts the item's line in `REQUIRED DOCUMENTS` shows. A document line whose status is not "waiting for download" SHALL have no item lines.

A site block that has at least one document line waiting for download SHALL carry, after its document and item lines, one line that says the login is with the client's own details only and that an item of the spouse is not downloaded but asked from the client as a file. A site block with no waiting document line SHALL NOT carry that line.

The note of the state "no download is running" SHALL say that the login details on file are the client's own only. The notes of the two states in which the client already agreed and only the login is left SHALL say that when the waiting item belongs to the spouse the agent does not start the login, cancels, tells the client a download reaches only the client's own accounts, and asks for the file.

#### Scenario: One waiting item with a description
- **WHEN** a client has a pending item "אישור מס להצהרת הון — קרן פנסיה אלטשולר שחם ליום 31.12.2025" with the description "קרן פנסיה של בן הזוג", and Altshuler Shaham is available
- **THEN** the Altshuler Shaham block shows the pension line as waiting for download, and under it one item line with that item's id, that title and that description

#### Scenario: Two waiting items behind one document line
- **WHEN** a client has two pending items that both name a Harel study fund
- **THEN** the Harel study fund line is followed by two item lines, one per item

#### Scenario: A collected or not needed document has no item lines
- **WHEN** a site's document line has the status "already collected" or "not needed"
- **THEN** no item line follows it

#### Scenario: The agreed state repeats the rule
- **WHEN** a site's state is "the client agreed" and a document line of it waits for download
- **THEN** the state note says not to start the login for an item of the spouse, to cancel, and to ask for the file
