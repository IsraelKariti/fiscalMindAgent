# client-details-identifiers Specification

## Purpose
Which identifying numbers of a client the details tab of the workspace shows — the ID number (ת"ז) and the office file number (מס' תיק) — in what form, and to which viewers.

## Requirements

### Requirement: The details tab shows the client's ID number
The client's details tab SHALL show the ID number stored for the client as a chip among the client's meta chips, labelled as an ID number. The number SHALL be shown in full, digits only, and padded with leading zeros to 9 digits when the stored value is shorter. A client with no stored ID number, or whose stored value holds no digit, SHALL show no ID chip. The chip SHALL be shown alike to the accountant, to a staff viewer and to an admin viewing as the accountant, and SHALL NOT be editable in the workspace.

#### Scenario: Stored ID number
- **WHEN** a client whose stored ID number is "066201234" is opened on the details tab
- **THEN** a chip labelled as an ID number shows "066201234"

#### Scenario: Leading zero dropped at the source
- **WHEN** a client whose stored ID number is "66201234" is opened on the details tab
- **THEN** the chip shows "066201234"

#### Scenario: No ID number
- **WHEN** a client with no stored ID number is opened on the details tab
- **THEN** no ID chip is shown

#### Scenario: Staff viewer
- **WHEN** a staff viewer opens the details tab of a client with a stored ID number
- **THEN** the same chip is shown and there is no control to change it

### Requirement: The details tab shows the office file number
The client's details tab SHALL show the client's office file number as a chip among the client's meta chips, labelled as a file number, with the value exactly as stored and never cut short. A client with no stored file number SHALL show no file number chip. The chip SHALL be shown alike to the accountant, to a staff viewer and to an admin viewing as the accountant, and SHALL NOT be editable in the workspace.

#### Scenario: Stored file number
- **WHEN** a client whose file number is "2024-4471" is opened on the details tab
- **THEN** a chip labelled as a file number shows "2024-4471" in full

#### Scenario: No file number
- **WHEN** a client with no file number is opened on the details tab
- **THEN** no file number chip is shown

#### Scenario: Both numbers stored
- **WHEN** a client with both an ID number and a file number is opened on the details tab
- **THEN** two separate chips are shown, one for each number
