## MODIFIED Requirements

### Requirement: Not-required rows are split by their source
The capital-declaration documents card SHALL NOT show a "not required" row in any tab, whatever settled it: the intake questionnaire (the client answered the question or left it empty), the client's words in the conversation, or a mark by hand. The tabs "לא נדרשים — לפי השאלון", "לא נדרשים — לפי השיחה" and "לא נדרשים — סומנו ידנית" SHALL NOT exist. A row that is marked "not required" from its actions menu SHALL leave the card when the list refreshes. Because no "not required" row is shown, the card SHALL offer no control that returns such a row to required. A file linked to a "not required" row SHALL NOT be shown on the card, under any tab, and SHALL stay in the "download all" zip. The stored status and the stored source of every "not required" decision SHALL be unchanged. The progress count SHALL be unchanged: "not required" rows of every source stay outside the goal.

#### Scenario: Settled by a written answer on the questionnaire
- **WHEN** the intake questionnaire check settled "אישור יתרה — קרן השתלמות" as not required from the client's answer "אין לי קרן השתלמות"
- **THEN** the row is not shown on the documents card and no "לא נדרשים — לפי השאלון" tab exists

#### Scenario: Settled by an empty question on the questionnaire
- **WHEN** the intake questionnaire check settled a row as not required because the client left its question empty
- **THEN** the row is not shown on the documents card

#### Scenario: One source only
- **WHEN** every "not required" row of a client came from the questionnaire
- **THEN** the card shows no "not required" tab at all

#### Scenario: Settled in the conversation
- **WHEN** the planner settled a row as not required from the client's WhatsApp message "אין לי רכב"
- **THEN** the row is not shown on the documents card and no "לא נדרשים — לפי השיחה" tab exists

#### Scenario: Marked by hand
- **WHEN** the accountant chose "mark as not required" on the pending row "נסח טאבו — הדירה בהר חומה"
- **THEN** the row leaves the "נדרשים" tab, is shown in no other tab, and the card has no "לא נדרשים — סומנו ידנית" tab

#### Scenario: All three on one client
- **WHEN** a client has 10 rows settled by the questionnaire, 1 by the conversation and 1 by hand
- **THEN** the card shows no "not required" tab and none of the 12 rows

#### Scenario: Row marked by hand before this change
- **WHEN** the card of a client that holds two rows marked by hand before this change is opened
- **THEN** the two rows are not shown and the card has no "לא נדרשים — סומנו ידנית" tab

#### Scenario: File linked to a hand-marked row
- **WHEN** a row that holds the linked file "tabu.pdf" is marked "not required" by hand
- **THEN** the card shows neither the row nor "tabu.pdf", the file is not listed under "קבצים ללא שיוך", and the "download all" zip still holds "tabu.pdf"

#### Scenario: Progress count
- **WHEN** a client has 18 of 22 in-goal rows done and 11 hidden "not required" rows
- **THEN** the header badge still reads 18 / 22

#### Scenario: Progress count after a mark by hand
- **WHEN** a client has 9 of 12 in-goal rows done and the accountant marks one pending row "not required"
- **THEN** the header badge reads 9 / 11

### Requirement: A manual not-required mark carries no client quote
When the accountant marks a row "not required" by hand, the system SHALL drop any client quote stored on the row, so the row is counted as marked by hand in the admin documents and cost screens. The dropped quote SHALL remain in the audit trail of the earlier event that stored it.

#### Scenario: Row created by the planner, then marked by hand
- **WHEN** the planner created a pending row from the client's message "יש לי פנסיה במנורה" and the accountant then marks that row not required
- **THEN** the stored row holds no quote, is counted as marked by hand, and is not shown on the documents card

#### Scenario: Row seeded by the catalog, then marked by hand
- **WHEN** the accountant marks a catalog-seeded unresolved row not required
- **THEN** the stored row holds no quote, is counted as marked by hand, and is not shown on the documents card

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
- **THEN** the row becomes "not required" and leaves the card

#### Scenario: Item without a catalog type
- **WHEN** the documents tab of a client that already holds an item with no catalog type is opened
- **THEN** the item is listed with its name, its status and its actions menu, as before this change

#### Scenario: Documents named when a client is added
- **WHEN** an accountant opens the "add client" modal
- **THEN** the modal still offers its own list of documents to collect, with its name field and its "הוספת מסמך" button

### Requirement: The collected tab is the first tab
The capital-declaration documents card SHALL show the "נאספו" tab (approved rows) as the first status tab — the rightmost one in the right-to-left layout — whenever it has at least one row. The other tabs SHALL follow in this order: "בבירור מול הלקוח", "נדרשים", "סופקו ישירות למשרד", "התקבלו — באימות", "הוצהרו בצ'אט", "קבצים ללא שיוך". No tab for "not required" rows SHALL be in the row of tabs. When the accountant has not chosen a tab, the first shown tab SHALL be the one in view.

#### Scenario: Collected and required rows
- **WHEN** a client has 17 approved rows and 3 pending rows
- **THEN** the first tab is "נאספו" with count 17, the next is "נדרשים" with count 3, and the card opens on "נאספו"

#### Scenario: No collected row yet
- **WHEN** a client has 3 pending rows and no approved row
- **THEN** no "נאספו" tab is shown and the card opens on "נדרשים"

#### Scenario: Accountant chose another tab
- **WHEN** the accountant clicks "נדרשים" and the list then refreshes
- **THEN** "נדרשים" stays in view and "נאספו" stays first in the row of tabs
