# questionnaire-pdf Specification

## Purpose
The questionnaire of an annual report client as a designed PDF file, so the office can attach the client's answers to the documents of the report, print them and keep them outside the system.

## Requirements

### Requirement: The file says whose questionnaire it is
The first page SHALL show, above the questions: the office's name as the client knows it from the WhatsApp messages, the title "שאלון לדוח השנתי", the tax year, the client's name, the client's ID number, the client's phone number and the date on which the client approved the answers (Israel time). The ID number SHALL be shown with nine digits. A missing ID number or phone number SHALL be shown as not on file, never left blank. Every later page SHALL repeat the title, the tax year and the client's name. Every page SHALL show its number, the number of pages and the date on which the file was made.

#### Scenario: Approved questionnaire
- **WHEN** the client approved the answers on 17.12.2026
- **THEN** the top of the file shows the office, the year, the client's name, ID number and phone, and the approval date 17.12.2026

#### Scenario: No ID number on file
- **WHEN** the client has no ID number in the system
- **THEN** the ID number field says "לא רשומה"

#### Scenario: ID number that lost its leading zero
- **WHEN** the stored ID number has eight digits
- **THEN** the file shows it with a zero in front

### Requirement: The file holds every question asked and its answer
The file SHALL show the same questions as the answers tab, in the same order and the same words, with the spouse questions and the follow-up questions the client was due, and no question that was not due. The questions SHALL be grouped under topic titles; a topic with no due question SHALL NOT be shown. Each question SHALL show its chosen options or its free text in full. When the agent read the answer from the client's text, the client's own words SHALL be printed under the chosen options. A due question with no answer SHALL show "טרם נענתה".

#### Scenario: Married client
- **WHEN** a married client answered 18 questions
- **THEN** the file shows the 18 questions with their answers, the spouse questions included

#### Scenario: Single client
- **WHEN** the client is single
- **THEN** the file shows no spouse question

#### Scenario: Corrected answer
- **WHEN** the client wrote a correction and the agent changed the number of rented apartments to 3
- **THEN** the file shows 3, and under it the client's words

#### Scenario: Long free text
- **WHEN** a free-text answer is longer than one page
- **THEN** the whole text is printed, over as many pages as it needs

### Requirement: The file shows how far the client approved it
A file made before the client's approval SHALL say at the top, before the first question, that it is a draft the client has not approved. An approved file SHALL NOT say so. An answer that changed after the approval SHALL carry a note with the date of the change.

#### Scenario: Before the approval
- **WHEN** the file is made while the client is still answering
- **THEN** the top says it is a draft, and the open questions show "טרם נענתה"

#### Scenario: Change after the approval
- **WHEN** the client approved on 17.12.2026 and a tax credit was added on 20.12.2026
- **THEN** the tax credits question shows the new answer and a note that it changed after the approval, on 20.12.2026

### Requirement: The file is designed for reading and printing in Hebrew
The file SHALL be A4 with a white background and SHALL read from right to left. Hebrew, English, numbers, dates, sums and brackets in one line SHALL appear in their correct order. A positive answer SHALL stand out from a "no" also in a black and white print. A question SHALL NOT be cut between two pages unless it is longer than a page, and a topic title SHALL NOT stand alone at the bottom of a page. Text SHALL be printed as plain text: no part of an answer SHALL become a link or markup. A character the font does not hold, such as an emoji, SHALL be left out without failing the file.

#### Scenario: Mixed line
- **WHEN** an answer is "קיבלתי $1,200 מ-Amazon KDP (תמלוגים)"
- **THEN** the sum, the English name and the brackets are shown in the right order and direction

#### Scenario: Emoji in an answer
- **WHEN** the client's text holds an emoji
- **THEN** the file is made, with the text and without the emoji

### Requirement: The download follows the access rules of the answers
The file SHALL be served only to someone who may read the client's answers tab: the accountant, a staff viewer within their clients, and an admin viewing as, also for a soft-deleted client. Anyone else SHALL get "not found". An agent type without intake questions SHALL get "not found". The file SHALL be made from the answers stored at that moment, SHALL NOT be stored by the system or by caches on the way, and SHALL make no AI call. Its name SHALL hold the client's name and the tax year.

#### Scenario: Client of another accountant
- **WHEN** an accountant asks for the file of a client that is not theirs
- **THEN** the answer is "not found"

#### Scenario: Capital declaration client
- **WHEN** the file of a capital declaration client is asked for
- **THEN** the answer is "not found"

#### Scenario: New answer between two downloads
- **WHEN** an answer changed after the first download
- **THEN** the second download holds the new answer

#### Scenario: File name
- **WHEN** the file of the client "ישראל ישראלי" for 2025 is downloaded
- **THEN** it is saved as "ישראל ישראלי - שאלון דוח שנתי 2025.pdf"
