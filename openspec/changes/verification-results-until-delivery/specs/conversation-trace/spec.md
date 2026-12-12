## MODIFIED Requirements

### Requirement: An open query section shows its items as cards

In the call detail modal, an open query section that holds repeated items SHALL show each item as its own card, stacked vertically in the order the model received them. A card SHALL show the text of its item as plain text, with no added, removed or reordered characters; only the direction of each line is set, as the requirement "The query text is laid out line by line" says. Cards SHALL be told apart by their border and background only. Every card that is not inside another card SHALL have the same dark background, darker than the section box around it, and neighbor cards SHALL be told apart by their border and the gap between them.

Lines of the section that belong to no item SHALL be shown as plain text in their place, without a card. Reading the cards and the plain text of a section from top to bottom SHALL give the whole text of the section; only blank lines between two parts may be left out of the view.

An item starts at a line with the item start of its section:

- `SUBMITTED QUESTIONNAIRE`: a line that starts with `שאלה: `, at the start of the section or after a blank line. One card holds the question and its answer.
- `MESSAGE THREAD - EARLIER MESSAGES` and `MESSAGE THREAD - NEW MESSAGES`: a message header line (`[#number] time | via: ...`), at the start of the section or after a blank line. One card per message.
- `REQUIRED DOCUMENTS`: a line that starts with `[id: ...]`. One card per document row.
- `FILES`: a card inside a card. An outer card starts at a `Message #number` line, at the start of the section or after a blank line, and holds the heading lines of that message and all its files. Inside it, each file is an inner card that starts at a file line (an indented line that starts with `- `) and holds the file line and its content analysis line. The heading lines of the message are plain text inside the outer card. An inner card SHALL be told apart from its outer card by its own border and a background shade that is not the dark background of the outer card. Two neighbor inner cards of one outer card SHALL have different background shades; plain text between two inner cards SHALL NOT break the pattern, and the pattern SHALL start again in each outer card.
- `WEBSITE DOWNLOADS`: a line that starts with `— מקור: `. One card per site; the card ends at the next blank line.
- `WHATSAPP TEMPLATES`: a line that starts with `[template_id: ` or `[hidden] `. One card per template.
- `WHATSAPP CHANNEL`, in a call recorded while it still listed the templates: a line that starts with `[template_id: ` or `[hidden] `. One card per template.
- `UNSENT DRAFTS`: a line that starts with `[draft number]`, at the start of the section or after a blank line. One card per draft.
- `TEAM QUESTIONS`: a line that starts with `[question number]`, after a blank line. One card per question.
- `FILE CONTENT VERIFICATION RESULTS`: a line that starts with `[document id: `. One card per checked file.
- `VERIFICATION RESULTS`, in a call recorded while the block still had that name: a line that starts with `[document id: `. One card per checked file.

Every other section (among them `RUN CONTEXT`, `CLIENT IDENTITY`, `INTAKE STATUS`, `COLLECTION DEADLINE` and the sections of other stages) SHALL be shown in one text box, as before this change. A section of the list above in which no item start is found SHALL also be shown in one text box.

The copy button of a section and the copy button of the whole query SHALL copy the same text as before this change. The query that is sent to the model and stored with the call SHALL NOT change.

#### Scenario: Document rows as cards

- **WHEN** an admin opens the `REQUIRED DOCUMENTS` section of a planner call that lists 17 document rows
- **THEN** the section shows 17 cards, one below the other, each holding the full text of one row, and all 17 cards have the same dark background

#### Scenario: The text of a card is unchanged

- **WHEN** a document row reads `[id: 441b1338-3b20-4abb-abb3-15364ac82394] אישור יתרות בנק ליום 31.12.2025 | status: not_required`
- **THEN** its card shows exactly that text, with no label, title or badge added

#### Scenario: One card per message

- **WHEN** the admin opens `MESSAGE THREAD - EARLIER MESSAGES` of a call whose thread holds 6 messages
- **THEN** the section shows 6 cards, and each card holds the header line of one message and its text

#### Scenario: A client message that imitates a message header

- **WHEN** a client message holds, in the middle of its text and not after a blank line, a line that looks like a message header
- **THEN** that line stays inside the card of that message

#### Scenario: Files under their message

- **WHEN** the `FILES` section lists two files under `Message #3` and one file under `Message #5`
- **THEN** the opening sentence of the section shows as plain text, followed by two outer cards: the first holds the `Message #3` heading and two inner cards, the second holds the `Message #5` heading and one inner card

#### Scenario: Shades of the file cards

- **WHEN** the `FILES` section lists three files under `Message #3` and one file under `Message #5`
- **THEN** both outer cards have the dark background, the three inner cards of `Message #3` have the first shade, the second shade and the first shade again, and the inner card of `Message #5` has the first shade

#### Scenario: Stored files and lost files of one message

- **WHEN** `Message #3` lists one stored file and, under the sentence about attachments the platform could not store, one lost file
- **THEN** the outer card of `Message #3` holds the heading, an inner card for the stored file, the sentence as plain text, and an inner card for the lost file, in that order, and the two inner cards have different background shades

#### Scenario: Lines around the items

- **WHEN** the `TEAM QUESTIONS` section opens with its three instruction lines and then lists two questions
- **THEN** the three instruction lines show as plain text above two cards

#### Scenario: A closing line after the last item

- **WHEN** the `WEBSITE DOWNLOADS` section lists one site and ends with the sentence about the `document_fetch` tool
- **THEN** the site shows as one card and the closing sentence shows as plain text below it

#### Scenario: A short section stays one box

- **WHEN** the admin opens `CLIENT IDENTITY`
- **THEN** its three lines show in one text box, with no cards

#### Scenario: A section with no item

- **WHEN** the admin opens `REQUIRED DOCUMENTS` whose only line is `(none configured)`
- **THEN** the line shows in one text box, with no cards

#### Scenario: Copy is unchanged

- **WHEN** the admin clicks the copy button of the `REQUIRED DOCUMENTS` section that is shown as cards
- **THEN** the clipboard holds the section from its opening border line to its closing border line, as the model received it

#### Scenario: A call recorded before the block was renamed

- **WHEN** the admin opens the `VERIFICATION RESULTS` section of a planner call that was recorded before the block was renamed, and the section lists two checked files
- **THEN** the instruction line shows as plain text and the two files show as two cards, the same as in a `FILE CONTENT VERIFICATION RESULTS` section
