## MODIFIED Requirements

### Requirement: An open query section shows its items as cards

In the call detail modal, an open query section that holds repeated items SHALL show each item as its own card, stacked vertically in the order the model received them. A card SHALL show the text of its item as plain text, with no added, removed or reordered characters; only the direction of each line is set, as the requirement "The query text is laid out line by line" says. Cards SHALL be told apart by their border and background only, and two neighbor cards SHALL have different background shades.

Lines of the section that belong to no item SHALL be shown as plain text in their place, without a card. Reading the cards and the plain text of a section from top to bottom SHALL give the whole text of the section; only blank lines between two parts may be left out of the view.

An item starts at a line with the item start of its section:

- `SUBMITTED QUESTIONNAIRE`: a line that starts with `שאלה: `, at the start of the section or after a blank line. One card holds the question and its answer.
- `MESSAGE THREAD - EARLIER MESSAGES` and `MESSAGE THREAD - NEW MESSAGES`: a message header line (`[#number] time | via: ...`), at the start of the section or after a blank line. One card per message.
- `REQUIRED DOCUMENTS`: a line that starts with `[id: ...]`. One card per document row.
- `FILES`: a card inside a card. An outer card starts at a `Message #number` line, at the start of the section or after a blank line, and holds the heading lines of that message and all its files. Inside it, each file is an inner card that starts at a file line (an indented line that starts with `- `) and holds the file line and its content analysis line. The heading lines of the message are plain text inside the outer card. An inner card SHALL be told apart from its outer card by its own border and a different background shade.
- `WEBSITE DOWNLOADS`: a line that starts with `— מקור: `. One card per site; the card ends at the next blank line.
- `WHATSAPP CHANNEL`: a line that starts with `[template_id: ` or `[hidden] `. One card per template.
- `UNSENT DRAFTS`: a line that starts with `[draft number]`, at the start of the section or after a blank line. One card per draft.
- `TEAM QUESTIONS`: a line that starts with `[question number]`, after a blank line. One card per question.
- `VERIFICATION RESULTS`: a line that starts with `[document id: `. One card per checked file.

Every other section (among them `RUN CONTEXT`, `CLIENT IDENTITY`, `INTAKE STATUS`, `COLLECTION DEADLINE` and the sections of other stages) SHALL be shown in one text box, as before this change. A section of the list above in which no item start is found SHALL also be shown in one text box.

The copy button of a section and the copy button of the whole query SHALL copy the same text as before this change. The query that is sent to the model and stored with the call SHALL NOT change.

#### Scenario: Document rows as cards

- **WHEN** an admin opens the `REQUIRED DOCUMENTS` section of a planner call that lists 17 document rows
- **THEN** the section shows 17 cards, one below the other, each holding the full text of one row, and neighbor cards have different background shades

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

#### Scenario: Stored files and lost files of one message

- **WHEN** `Message #3` lists one stored file and, under the sentence about attachments the platform could not store, one lost file
- **THEN** the outer card of `Message #3` holds the heading, an inner card for the stored file, the sentence as plain text, and an inner card for the lost file, in that order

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

## ADDED Requirements

### Requirement: The query text is laid out line by line

In the call detail modal, every text of the query SHALL be laid out line by line: the text of a card, the plain text of a section, a section shown in one box, the text outside the sections, and a query without sections. Each line SHALL have its own direction, and SHALL be aligned to the side where its direction starts: a right-to-left line to the right, a left-to-right line to the left. The first letter of a text SHALL NOT set the direction of the lines after it.

The direction of a line SHALL be set by its words:

- A word that holds a Hebrew letter counts as a Hebrew word.
- A word that holds a Latin letter and no Hebrew letter counts as an English word.
- Words inside a bracket piece that holds no Hebrew letter (`[id: ...]`, `[file_id: ...]`, `[#3]`) are not counted.
- The line is right to left when more than 40% of the counted words are Hebrew words. Otherwise it is left to right.
- A line with no counted word takes the direction of the line before it in the same box. When it is the first line, it is right to left.

Inside a line, a piece in the other direction (an id, `status: pending`, a file name, a Hebrew name inside an English line) SHALL read in its own direction as one unit, and SHALL NOT change the order of the words around it. The separators ` | ` and ` — ` are never part of such a piece.

No character of a line SHALL be added, removed or replaced by this layout, and the leading spaces of a line SHALL be kept. The copy buttons SHALL copy the same text as before this change.

#### Scenario: A Hebrew line that starts with a machine value

- **WHEN** a line reads `[draft 1] טיוטה שלא נשלחה ללקוח, נכתבה מחדש.`
- **THEN** the line is right to left and aligned to the right, `[draft 1]` shows at its right end, and the period shows after the last Hebrew word, at the left end of the text

#### Scenario: An English header line above a Hebrew message

- **WHEN** a card of `MESSAGE THREAD - NEW MESSAGES` holds the header line `[#3] 2026-12-04T10:00:00.000Z | via: whatsapp | FROM: client (inbound) [message id: 9f2a]` and below it the text `שלחתי את האישור מהבנק.`
- **THEN** the header line is left to right and aligned to the left, and the message line is right to left and aligned to the right, in the same card

#### Scenario: An English piece inside a Hebrew line

- **WHEN** a line reads `נייר: חוזה רכישה (paper_key: purchase_contract)`
- **THEN** the line is right to left, `paper_key: purchase_contract` reads left to right as one unit inside the parentheses, and the Hebrew words keep their order

#### Scenario: A Hebrew name inside an English line

- **WHEN** a line reads `[document id: 441b1338] אישור יתרות בנק | file just received: [file_id: 7c1d] bank.pdf | result: APPROVED — the document is closed`
- **THEN** the line is left to right, its parts show from left to right in the order they were written, and the words `אישור יתרות בנק` read right to left as one unit between `[document id: 441b1338]` and the first ` | `

#### Scenario: A line with no words

- **WHEN** a Hebrew line is followed by a line that holds only `31.12.2025`
- **THEN** the second line is right to left, like the line before it

#### Scenario: An indented line keeps its indent

- **WHEN** a file line of `FILES` starts with two spaces, `  - [file id: 7c1d] bank.pdf (application/pdf)`
- **THEN** the line is left to right and shows its two leading spaces

#### Scenario: A section in one box

- **WHEN** the admin opens a section that is shown in one text box and one of its lines reads `Client name on file: ישראל ישראלי`
- **THEN** the section still shows in one text box, that line is left to right, and the name `ישראל ישראלי` reads right to left as one unit at the end of the line

#### Scenario: A document row keeps its text

- **WHEN** a row of `REQUIRED DOCUMENTS` reads `[id: 0cb0b2ae-2c8c-4363-818e-f33400830734] אישור יתרת משכנתא ליום 31.12.2025 — בנק הפועלים | status: pending | דרישות הסוג: אישור יתרת הלוואת משכנתא מהבנק או מהגוף המלווה.`
- **THEN** its card shows every character of the row, the brackets and both ` | ` separators included, with no tag or label added; the row is right to left, `[id: 0cb0b2ae-2c8c-4363-818e-f33400830734]` shows at its right end, `status: pending` reads left to right between the two separators, and the period shows after the last Hebrew word
