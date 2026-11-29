# planner-document-list Specification

## Purpose

Defines what the planner query shows for each document of the client in the REQUIRED DOCUMENTS section, so the model gets the text it needs for a document and no text it cannot use.

## Requirements

### Requirement: A document the client does not have is listed by name only
When the planner query is built, a document with status `not_required` SHALL appear in the REQUIRED DOCUMENTS section with its id, its name and its status, and with nothing else. The section SHALL NOT print the document's stored description and SHALL NOT print the requirements paragraph of its type ("דרישות הסוג").

#### Scenario: Catalog row the client answered "no" to
- **WHEN** the client has a contents insurance document with status `not_required` and a stored description
- **THEN** its row in the section is the id, the name and `status: not_required`, with no description and no "דרישות הסוג" text

#### Scenario: Row whose stored description is older than the catalog
- **WHEN** a study fund document has status `not_required` and its stored description differs from the current catalog text
- **THEN** its row shows neither the stored description nor the "דרישות הסוג" paragraph

### Requirement: A document the client does not have stays in the list
A `not_required` document SHALL stay in the REQUIRED DOCUMENTS section, so the model can reopen it by its id when the client corrects themself and can name it among the "do not have" items of the final summary.

#### Scenario: Client corrects an earlier "no"
- **WHEN** the vehicle document is `not_required` and the client writes "actually I do have a car"
- **THEN** the query built for that message still contains the vehicle row with its id, and the model can set it to required

#### Scenario: Final summary
- **WHEN** every document is settled and three of them are `not_required`
- **THEN** the query contains the three rows with their names, and the summary message can list them

### Requirement: Other statuses keep their full text
A document in any status other than `not_required` SHALL be printed with the same text as before this change: its stored description, and the requirements paragraph of its type when the stored description differs from it.

#### Scenario: Pending document
- **WHEN** a pension document has status `pending` and a stored description that differs from the catalog text
- **THEN** its row shows the stored description and the "דרישות הסוג" paragraph

#### Scenario: Reopened document
- **WHEN** a `not_required` document was set to required and now has a `pending` item
- **THEN** the next query shows that item with its description and its "דרישות הסוג" paragraph
