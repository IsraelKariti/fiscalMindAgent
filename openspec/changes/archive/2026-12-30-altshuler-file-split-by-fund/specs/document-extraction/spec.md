## ADDED Requirements

### Requirement: A fund file is not approved for an item that names another kind of fund
A file verified against a pension and provident item (`pension_provident`) or a study fund item (`study_fund`) SHALL NOT be approved when the fund the file prints is of another kind than the fund the item names. Code SHALL decide this, not the model. Three kinds are told apart: study fund (קרן השתלמות), pension fund (קרן פנסיה), and provident fund, which holds both the provident fund (קופת גמל) and the investment provident fund (קופת גמל להשקעה).

The kind the item names SHALL be read from the item's name: "השתלמות" names the study fund; else "גמל" without "פנסיה" names the provident fund; else "פנסיה" without "גמל" names the pension fund. An item whose name holds both "גמל" and "פנסיה", or none of these words, names no kind.

The kinds the file prints SHALL be read by code from the text of the file, from its fund titles: the product words after "אישור מס עבור", and the product words of an annual report title "דוח שנתי לעמית ב" up to the fund's name in quotation marks. When the text of the file gives no such title, the kind SHALL be read with the same word rule from the fund name the extraction returned.

The check SHALL fail only when the item names a kind, the file prints at least one kind, and no kind the file prints is the item's kind. The check SHALL NOT run, and SHALL be listed as skipped, when the item names no kind or when no kind can be read from the file. A failed check SHALL have the same result as every failed check of the file check: the document is not approved, the item stays open, and the planner is told why. The failure text SHALL name the kind the file prints and the kind the item names. The check SHALL run for a file of any source: sent by the client or downloaded by the platform.

#### Scenario: A pension report under a provident fund item
- **WHEN** a file whose tax certificate page prints "אישור מס עבור קרן פנסיה חדשה" is verified against the item "קופת גמל באלטשולר שחם"
- **THEN** the check fails with a text that says the file is of a pension fund and the item is a provident fund, the document is not approved and the item stays open

#### Scenario: An investment provident fund under a provident fund item
- **WHEN** a file that prints "אישור מס עבור קופת גמל להשקעה" is verified against the item "קופת גמל באלטשולר שחם"
- **THEN** the check passes, because both are the provident fund kind

#### Scenario: A file that holds several funds
- **WHEN** a file a client sent prints the titles "אישור מס עבור קרן השתלמות" and "אישור מס עבור קופת גמל", and is verified against a provident fund item
- **THEN** the check passes, because one of the kinds the file prints is the item's kind

#### Scenario: General item
- **WHEN** a pension fund report is verified against the item "אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — אלטשולר שחם"
- **THEN** the check is listed as skipped and the other checks decide

#### Scenario: A scanned file
- **WHEN** a scanned file with no text layer is verified against a pension fund item, and the extraction returned the fund name "הראל פנסיה"
- **THEN** the kind of the file is read from the fund name as a pension fund, and the check passes

#### Scenario: Nothing to read
- **WHEN** the text of a file gives no fund title and the fund name the extraction returned holds none of the words "השתלמות", "גמל" and "פנסיה"
- **THEN** the check is listed as skipped
