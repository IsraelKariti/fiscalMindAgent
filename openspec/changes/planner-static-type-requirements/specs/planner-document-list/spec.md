## MODIFIED Requirements

### Requirement: Other statuses keep their full text
A document in any status other than `not_required` SHALL be printed with its stored description. When the stored description differs from the requirements paragraph of its type, the line SHALL NOT print that paragraph ("דרישות הסוג"); it SHALL print a short reference that names the DOCUMENT TYPE REQUIREMENTS section and the type's key, and the paragraph SHALL be present in that section under the same key. Every other part of the line (paper, discovery question, proven facts, company note, stated cost, failed-verification note) SHALL be printed as before this change.

#### Scenario: Pending document
- **WHEN** a pension document has status `pending` and a stored description that differs from the catalog text
- **THEN** its row shows the stored description and a reference to the pension type's entry in DOCUMENT TYPE REQUIREMENTS, and that section holds the pension requirements paragraph

#### Scenario: Reopened document
- **WHEN** a `not_required` document was set to required and now has a `pending` item
- **THEN** the next query shows that item with its description and the reference to its type's entry, and the entry is present in DOCUMENT TYPE REQUIREMENTS

#### Scenario: Two documents of one type
- **WHEN** the client has two pending bank balance documents of two banks
- **THEN** both rows carry the same reference, and the bank balance requirements paragraph appears once in the query

#### Scenario: Stored description equals the catalog text
- **WHEN** a pending document's stored description is the same text as the requirements paragraph of its type
- **THEN** its row shows the description and no reference, as before this change
