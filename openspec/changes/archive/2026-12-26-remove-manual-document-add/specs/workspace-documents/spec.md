## ADDED Requirements

### Requirement: The documents tab offers no way to add an item by hand
The documents card SHALL NOT show a form, a field or a button that adds an item to the client's list. The card SHALL end with the list of items and files. This holds for the accountant, for an admin viewing as the accountant, for a staff viewer and for the workspace inside monday. The server SHALL NOT accept a request that adds one item to the list of an existing client: such a request SHALL be answered as an unknown route and SHALL leave the list unchanged. The other ways an item is created are not affected: the catalog items a new client starts with, the documents named when a client is added, the items the questionnaire, the planner and a client import create, and the split of an item per company or per employer. The actions of an existing row (requirement "Actions offered per status") are not affected. An item that has no catalog type, created before this change or in one of those other ways, SHALL keep being shown and handled as before.

#### Scenario: Accountant opens the documents tab
- **WHEN** an accountant opens the documents tab of a client
- **THEN** the card shows the list of items and files, and below the list there is no name field, no description field and no "הוספת מסמך" button

#### Scenario: Client with an empty list
- **WHEN** the documents tab of a client with no items is opened
- **THEN** the card shows its "no documents" text and no control to add an item

#### Scenario: Request to add an item
- **WHEN** a request to add an item named "טופס 106" to an existing client's list reaches the server under the accountant's session
- **THEN** the server answers that the route does not exist, and the client's list holds the same items as before

#### Scenario: Row actions still work
- **WHEN** the accountant opens the actions menu of a pending row and chooses "mark as not required"
- **THEN** the row moves to the not-required group, as before this change

#### Scenario: Item without a catalog type
- **WHEN** the documents tab of a client that already holds an item with no catalog type is opened
- **THEN** the item is listed with its name, its status and its actions menu, as before this change

#### Scenario: Documents named when a client is added
- **WHEN** an accountant opens the "add client" modal
- **THEN** the modal still offers its own list of documents to collect, with its name field and its "הוספת מסמך" button
