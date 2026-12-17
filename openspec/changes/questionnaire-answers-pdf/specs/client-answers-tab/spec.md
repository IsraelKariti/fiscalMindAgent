## ADDED Requirements

### Requirement: The tab offers the questionnaire as a PDF
The header of the answers tab SHALL show a button "הורדת PDF" once at least one question is answered. Using it SHALL download the questionnaire PDF of this client (capability `questionnaire-pdf`) and SHALL leave the tab as it was. The accountant, a staff viewer and an admin viewing as the accountant SHALL all have it. While no question is answered the button SHALL NOT be shown.

#### Scenario: Download
- **WHEN** the accountant clicks "הורדת PDF" in the tab of a client who approved the answers
- **THEN** the browser saves one PDF file and the tab stays open

#### Scenario: Nothing answered yet
- **WHEN** the client has not answered any question
- **THEN** the tab shows no download button

#### Scenario: Staff viewer
- **WHEN** a staff viewer opens the tab of a client with answers
- **THEN** the button is shown and works
