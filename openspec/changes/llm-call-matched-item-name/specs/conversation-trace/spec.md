## MODIFIED Requirements

### Requirement: A file classification call's modal shows the item its answer matched
The call detail modal of a `file_classification` call (opened from a trace chip, from the admin call browser, or from a call link) SHALL hold one more expandable section, titled in Hebrew, that tells a person which item of the client's document list the answer of the call names in `matched_document_id`. The section SHALL sit directly below the "model answer" section, as the last section of the details pane. It SHALL be closed when the modal opens, like the other sections of the modal, and SHALL open and close on a press of its title row.

When the answer names an id, the request of the same call holds an item line of that id, and the name of the item of that id is known, the opened section SHALL show the id and the name of the item, and nothing else in view: not the description of the item and not the rules of its document type. The name SHALL be the name the item has at the moment the modal is opened, read by the item's id; it SHALL NOT be cut out of the text of the sent line. Below the name the section SHALL hold one toggle, closed when the section opens, whose title says it holds the whole line as it was sent to the model. A press on the toggle SHALL show the text of that item's line exactly as the request sent it to the model, without the id marker at its start; a second press SHALL hide it again.

When the sent line of the item does not start with the name shown, the section SHALL add one plain line, between the name and the toggle, that says the name is the item's name today and that it was different when the call was made. When the sent line starts with the name shown, the section SHALL show no such line.

When the answer names an id and the request holds an item line of that id, but the name of the item is not known (the item no longer exists, or the call belongs to no client), the opened section SHALL show the id and the text of that item's line exactly as the request sent it to the model, without the id marker at its start, in view and with no toggle.

The section SHALL show this one item only: no other item of the list, and no count of the items. Apart from the name of the item, the section SHALL be built only from the request and the answer that the call itself recorded. The whole line SHALL show the item as the model received it at the moment of the call, also when the item was renamed, retired or deleted afterwards. The section SHALL NOT show anything else that happened after the call: not whether a code check kept or cancelled the match, not the reason of a cancelled match, and not the item the file was attached to in the end.

When the answer's `matched_document_id` is null, the opened section SHALL show one plain line that says the model named no item, and nothing else. When the answer names an id that no item line of the request holds, the opened section SHALL show that id and one plain line that says the list that was sent to the model does not hold it, and no name.

A call of any other stage SHALL show no such section. A `file_classification` call that recorded no answer, or an answer that is not one JSON object, SHALL show no such section. Everything else the modal shows SHALL stay as it is.

#### Scenario: The answer names an item of the list
- **WHEN** an admin opens the modal of a `file_classification` call whose request holds the line `[id: df9ea532-87ac-496a-aabf-839c8567d242] אישור יתרות בנק פפר ליום 31.12.2025 — …`, whose answer holds `"matched_document_id": "df9ea532-87ac-496a-aabf-839c8567d242"`, and the item of that id is named "אישור יתרות בנק פפר ליום 31.12.2025", and presses the title of the section
- **THEN** the section shows the id `df9ea532-87ac-496a-aabf-839c8567d242` and the name "אישור יתרות בנק פפר ליום 31.12.2025", a closed toggle below them, no description, no rules of the type, no line about a changed name, and no other item

#### Scenario: The whole line is one press away
- **WHEN** the admin presses the toggle of the opened section
- **THEN** the section shows the text `אישור יתרות בנק פפר ליום 31.12.2025 — …` of that line exactly as the request sent it, without the id marker, and a second press hides it

#### Scenario: A name that holds a dash is shown whole
- **WHEN** the matched item is named "אישור יתרת קרן השתלמות — הראל" and its sent line is `אישור יתרת קרן השתלמות — הראל — דוח שנתי לעמית (…)`
- **THEN** the section shows the name "אישור יתרת קרן השתלמות — הראל", whole, and no line about a changed name

#### Scenario: The item was renamed after the call
- **WHEN** the sent line of the matched item starts with "ביטוח מנהלים ניב — …", the item of that id is named "ביטוח מנהלים ניב — הראל" today, and the admin opens the section
- **THEN** the section shows the name "ביטוח מנהלים ניב — הראל" and one line that says this is the item's name today and that it was different when the call was made, and the toggle holds the line that starts with "ביטוח מנהלים ניב — …"

#### Scenario: The item no longer exists
- **WHEN** the request holds an item line of the id the answer names, no item of that id exists any more, and the admin opens the section
- **THEN** the section shows the id and the whole text of that line in view, with no toggle and no name line

#### Scenario: Closed when the modal opens
- **WHEN** an admin opens the modal of a `file_classification` call
- **THEN** the section is the last section of the details pane, directly below the "model answer" section, and it is closed like the sections above it

#### Scenario: The answer names no item
- **WHEN** the answer of the call holds `"matched_document_id": null` and the admin opens the section
- **THEN** the section shows one line that says the model named no item

#### Scenario: The answer names an id the list does not hold
- **WHEN** the answer of the call holds `"matched_document_id": "00000000-0000-0000-0000-000000000000"`, the request holds no item line of that id, and the admin opens the section
- **THEN** the section shows that id and one line that says the list that was sent to the model does not hold it

#### Scenario: The code cancelled the match after the call
- **WHEN** the answer of the call named an item, the `validate_classification` check cancelled that match because the companies differ, and the admin opens the section
- **THEN** the section shows the item the model named, exactly as for a match that was kept, with no mark and no reason of the cancellation

#### Scenario: A call of another stage
- **WHEN** an admin opens the modal of a `planner` call or of a `file_content_extraction` call
- **THEN** the modal shows no such section

#### Scenario: A failed file classification call
- **WHEN** an admin opens the modal of a `file_classification` call that failed and recorded no answer
- **THEN** the modal shows no such section, and the "model answer" section says there is no answer as it does today
