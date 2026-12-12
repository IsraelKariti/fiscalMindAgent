## MODIFIED Requirements

### Requirement: Evals cover a spreadsheet document
The evals harness SHALL give the model the same text rendering for a spreadsheet case as the live pipeline does, and the case set SHALL hold at least one classification case and one extraction case on a synthetic loan-balance workbook from Altshuler Shaham as of 31.12.2025.

#### Scenario: Classification case
- **WHEN** the file_classification stage runs on the synthetic workbook with a `loan_taken` item for Altshuler Shaham in the checklist
- **THEN** the expected answer is document type `loan_taken`, issuer Altshuler Shaham, matched to that item

#### Scenario: Extraction case
- **WHEN** the file_content_extraction stage runs on the synthetic workbook for a `loan_taken` item
- **THEN** the expected answer reads the remaining balance and the as-of date 2025-12-31 from the sheet
