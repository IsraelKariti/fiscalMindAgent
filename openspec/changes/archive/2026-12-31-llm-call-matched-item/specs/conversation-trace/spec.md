## ADDED Requirements

### Requirement: A file classification call's modal shows the item its answer matched
The call detail modal of a `file_classification` call (opened from a trace chip, from the admin call browser, or from a call link) SHALL hold one more expandable section, titled in Hebrew, that tells a person which item of the client's document list the answer of the call names in `matched_document_id`. The section SHALL sit directly below the "model answer" section, as the last section of the details pane. It SHALL be closed when the modal opens, like the other sections of the modal, and SHALL open and close on a press of its title row.

When the answer names an id and the request of the same call holds an item line of that id, the opened section SHALL show the id, and the text of that item's line exactly as the request sent it to the model, without the id marker at its start. The section SHALL show this one item only: no other item of the list, and no count of the items.

The section SHALL be built only from the request and the answer that the call itself recorded. It SHALL show the item as the model received it at the moment of the call, also when the item was renamed, retired or deleted afterwards. It SHALL NOT show anything that happened after the call: not whether a code check kept or cancelled the match, not the reason of a cancelled match, and not the item the file was attached to in the end.

When the answer's `matched_document_id` is null, the opened section SHALL show one plain line that says the model named no item, and nothing else. When the answer names an id that no item line of the request holds, the opened section SHALL show that id and one plain line that says the list that was sent to the model does not hold it.

A call of any other stage SHALL show no such section. A `file_classification` call that recorded no answer, or an answer that is not one JSON object, SHALL show no such section. Everything else the modal shows SHALL stay as it is.

#### Scenario: The answer names an item of the list
- **WHEN** an admin opens the modal of a `file_classification` call whose request holds the line `[id: df9ea532-87ac-496a-aabf-839c8567d242] אישור יתרות בנק פפר ליום 31.12.2025 — …` and whose answer holds `"matched_document_id": "df9ea532-87ac-496a-aabf-839c8567d242"`, and presses the title of the new section
- **THEN** the section shows the id `df9ea532-87ac-496a-aabf-839c8567d242` and the text `אישור יתרות בנק פפר ליום 31.12.2025 — …` of that line, and no other item

#### Scenario: Closed when the modal opens
- **WHEN** an admin opens the modal of a `file_classification` call
- **THEN** the new section is the last section of the details pane, directly below the "model answer" section, and it is closed like the sections above it

#### Scenario: The answer names no item
- **WHEN** the answer of the call holds `"matched_document_id": null` and the admin opens the section
- **THEN** the section shows one line that says the model named no item

#### Scenario: The answer names an id the list does not hold
- **WHEN** the answer of the call holds `"matched_document_id": "00000000-0000-0000-0000-000000000000"`, the request holds no item line of that id, and the admin opens the section
- **THEN** the section shows that id and one line that says the list that was sent to the model does not hold it

#### Scenario: The code cancelled the match after the call
- **WHEN** the answer of the call named an item, the `validate_classification` check cancelled that match because the companies differ, and the admin opens the section
- **THEN** the section shows the item the model named, exactly as for a match that was kept, with no mark and no reason of the cancellation

#### Scenario: The item was renamed after the call
- **WHEN** the item the answer named was renamed after the call ran, and the admin opens the section
- **THEN** the section shows the item's line as the request of the call sent it, with the name the item had at that moment

#### Scenario: A call of another stage
- **WHEN** an admin opens the modal of a `planner` call or of a `file_content_extraction` call
- **THEN** the modal shows no such section

#### Scenario: A failed file classification call
- **WHEN** an admin opens the modal of a `file_classification` call that failed and recorded no answer
- **THEN** the modal shows no such section, and the "model answer" section says there is no answer as it does today
