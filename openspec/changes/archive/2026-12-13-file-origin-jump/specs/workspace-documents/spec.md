## ADDED Requirements

### Requirement: Each file has a "show in conversation" control
Every file entry on the documents card (a sub-row under a checklist item, and an entry of the "קבצים ללא שיוך" group) SHALL show a third icon control beside the view and download controls. Its tooltip and accessible name SHALL be "הצגה בשיחה". The control SHALL be shown only for a file that belongs to a message of the conversation; a file with no message SHALL show the view and download controls alone. The control SHALL be available to every user who can see the documents tab, including a read-only viewer and an admin viewing a deleted client, because it changes no data. The control SHALL be reachable and operable with the keyboard and SHALL NOT open a browser dialog.

#### Scenario: File the client sent
- **WHEN** an accountant opens the documents tab of a client who sent "whatsapp-media-20261201-175922.pdf"
- **THEN** the file's entry shows three icon controls: view, download and "הצגה בשיחה"

#### Scenario: Read-only viewer
- **WHEN** a staff viewer opens the documents tab in read-only mode
- **THEN** every file entry shows the "הצגה בשיחה" control and it works

#### Scenario: File with no message
- **WHEN** a file is stored with no message of the conversation
- **THEN** its entry shows the view and download controls and no "הצגה בשיחה" control

#### Scenario: Unmatched file
- **WHEN** a file matched no checklist item and sits in the "קבצים ללא שיוך" group
- **THEN** its entry shows the "הצגה בשיחה" control, the same as a linked file

### Requirement: The control opens the conversation at the place the file was created
Activating "הצגה בשיחה" SHALL open the conversation tab, SHALL scroll the timeline so the file's place of origin is in the middle of the view, and SHALL highlight that place for about two seconds. The timeline SHALL keep that place in view while the panel settles (trace rows loading, previews decoding) and SHALL NOT jump to the latest message during that time. The place of origin SHALL be:

- for a file the client sent: the file's chip on the client's message that carried it;
- for a file the platform downloaded from a website: the file's chip on the agent's message that delivered the download;
- for a document cut out of a larger file: the document's own chip under the `validate_file_split` step row when that row is shown to the viewer; otherwise the chip of the original file on the client's message that carried it;
- for a file whose chip the timeline does not show (a small image that is not listed on its message): the message bubble itself.

When the conversation does not hold the file's message, the conversation tab SHALL still open, at its usual position, and nothing SHALL be highlighted.

#### Scenario: File the client sent
- **WHEN** the accountant activates "הצגה בשיחה" on a bank balance PDF the client sent three weeks ago
- **THEN** the conversation tab opens scrolled to the client's message of that day, and the chip of that PDF is highlighted for about two seconds

#### Scenario: Message with several files
- **WHEN** the client sent four files in one message and the accountant activates the control on the third file
- **THEN** the chip of the third file is the one highlighted, not the whole message

#### Scenario: File downloaded from a website
- **WHEN** the accountant activates the control on "אישור מס פנסיה לשנת 2025 — הפניקס", which the platform downloaded from the Phoenix site
- **THEN** the conversation tab opens scrolled to the agent's message that delivered the downloaded documents, and the chip of that file is highlighted

#### Scenario: Split child, viewer without the code steps
- **WHEN** an accountant activates the control on a document that holds pages 3-5 of "scan.pdf"
- **THEN** the conversation tab opens scrolled to the client's message that carried "scan.pdf", and the chip of "scan.pdf" is highlighted

#### Scenario: Split child, admin with the code-steps toggle on
- **WHEN** an admin with the code-steps toggle on activates the control on a document that holds pages 3-5 of "scan.pdf"
- **THEN** the conversation tab opens scrolled to the `validate_file_split` row of "scan.pdf", and the chip of the pages 3-5 document under that row is highlighted

#### Scenario: Original of a split file
- **WHEN** the accountant activates the control on "scan.pdf" itself in the "קבצים ללא שיוך" group
- **THEN** the conversation tab opens scrolled to the client's message that carried it, and the chip of "scan.pdf" is highlighted

#### Scenario: File with no chip in the timeline
- **WHEN** the accountant activates the control on a small image that the timeline does not list on its message
- **THEN** the conversation tab opens scrolled to that message, and the message bubble is highlighted

#### Scenario: New message arrives right after the jump
- **WHEN** the accountant activates the control and a new message arrives one second later
- **THEN** the view stays on the highlighted file and does not move to the new message

#### Scenario: Back to the documents tab
- **WHEN** the accountant returns to the documents tab after a jump
- **THEN** the documents card shows the same status tab as before the jump
