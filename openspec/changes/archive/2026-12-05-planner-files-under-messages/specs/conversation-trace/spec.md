## ADDED Requirements

### Requirement: A message card of the query shows its files as inner cards
In an open `MESSAGE THREAD - EARLIER MESSAGES` or `MESSAGE THREAD - NEW MESSAGES` section of the call detail modal, a message card whose message lists files SHALL show each file as an inner card, in the same form as the inner cards of the `FILES` section: an inner card starts at a file line (an indented line that starts with `- `) that comes after an attachments heading line of that message, and holds the file line and its content analysis line. The text of the message and the attachments heading lines SHALL be plain text inside the message card. An indented line in the text of the message itself, before any attachments heading, SHALL NOT start an inner card. An inner card SHALL be told apart from its message card by its own border and a background shade that is not the dark background of the message card; two neighbor inner cards of one message SHALL have different background shades, and the pattern SHALL start again in each message card.

The number of cards shown for a message thread section SHALL stay the number of messages; inner file cards SHALL NOT be counted.

A planner call recorded before this change still holds a `FILES` section; it SHALL be shown with the `FILES` cards as before.

#### Scenario: Message with two files
- **WHEN** message `[#5]` of the earlier messages lists two files under its text
- **THEN** the card of message 5 shows the text, the attachments heading, and two inner cards, one per file, each with its content analysis line

#### Scenario: Message with no file
- **WHEN** message `[#3]` has text only
- **THEN** its card shows the text with no inner card

#### Scenario: Indented dash in the client's text
- **WHEN** the client's message text holds a line that starts with two spaces and `- `, and the message has no file
- **THEN** the line is shown as text of the message and no inner card appears

#### Scenario: Card count
- **WHEN** the earlier messages section holds 8 messages and 5 files
- **THEN** the section is counted as 8 cards

#### Scenario: Older recorded call
- **WHEN** a planner call recorded before this change is opened
- **THEN** its `FILES` section shows a card per message with inner cards per file, as before
