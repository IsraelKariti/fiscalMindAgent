## ADDED Requirements

### Requirement: A mortgage balance may be read from a bank account report
For the mortgage balance type (`mortgage_balance`) of the declaration of capital, a report of the client's bank account SHALL be an accepted document, beside the mortgage balance letter and the amortization schedule, when it shows the mortgage of the account at 31.12 of the tax year. A report of the bank account is a year-end balances confirmation, a balances summary ("תעודת זהות בנקאית"), or the yearly report of the account, short or detailed. It shows the mortgage when it prints a line or a part named as housing loans or as a mortgage ("הלוואות לדיור", "משכנתא", a loan secured by the property) with a balance at 31.12 of the tax year.

When such a report is verified against a mortgage item, the extraction SHALL report the document as the expected type, SHALL report the housing loans balance in `principal_balance`, SHALL report 31.12 of the tax year as the as-of date, and SHALL say in the document's actual kind that it is a report of the bank account. The balance SHALL be taken as the report prints it: the total of the housing loans when the report prints one total, the sum of the housing loan lines when it prints them apart with no total, and the printed figure also when it holds interest and linkage beside the principal. A report that prints no loan number SHALL yield `loan_number: null` and SHALL still be accepted. The balance of the checking account, of the deposits and of loans that are not housing loans SHALL NOT be read into `principal_balance`.

A report of the bank account that shows no housing loan SHALL NOT be the expected type for a mortgage item, also when it shows other loans: the extraction SHALL report it as not the expected type, as before this change. No new field and no new check SHALL be added for this requirement: the existing checks of the mortgage type (legibility, expected type, owner identity, as-of date, typed fields) decide. The same report verified against a bank balance item SHALL be read as before this change.

The texts every stage reads SHALL state this rule and SHALL NOT say that a bank account report never covers a mortgage or that a mortgage always needs a separate confirmation: the description and the recognition guidance of the mortgage type and of the bank balance type, as the file classifier, the questionnaire mapping and the planner see them, and the instructions of the file check of the two types. The file classifier SHALL keep reporting a report of a bank account as the bank balance type also when it shows a mortgage, and SHALL say in its summary of the file that the report shows a mortgage. The questionnaire mapping SHALL still create one mortgage item for every mortgage the client mentions, also when the mortgage is in the bank of the client's account.

The agent SHALL NOT ask the client for a separate mortgage confirmation when a bank file of the client shows the mortgage. When the content analysis of a received bank file says the file shows a mortgage, or the client says the bank file holds the mortgage, the planner SHALL tie that file to the mortgage item of the same bank (or to a mortgage item that names no bank) as well as to the bank item, in the same turn, and SHALL NOT ask for another mortgage document. The agent SHALL ask for a mortgage balance letter or an amortization schedule only when no bank file of the client shows the mortgage, or after the file check refused the bank file for the mortgage item. When the agent first asks for the bank documents and the mortgage document, it SHALL say that the bank's balances confirmation is enough for both when it shows the mortgage.

The annual report agent SHALL be unchanged by this requirement.

#### Scenario: Yearly report of the account with one total of housing loans
- **WHEN** the detailed yearly report of a Discount bank account for tax year 2025 prints "הלוואות לדיור" with one total of 449,663.28 ILS at 31.12.2025, no loan number, and it is verified against the item "אישור יתרת משכנתא בנק דיסקונט ליום 31.12.2025"
- **THEN** the answer has `is_expected_type: true`, `principal_balance: 449663.28`, `loan_number: null`, `as_of_date: "2025-12-31"`, the actual kind names a report of the bank account, and the document is approved when every other check passes

#### Scenario: Balance that holds interest and linkage
- **WHEN** the housing loans line of an account report prints a balance that includes accrued interest and linkage differences
- **THEN** that printed figure is read into `principal_balance` and the document is not refused for it

#### Scenario: Housing loans printed apart with no total
- **WHEN** an account report prints two housing loan lines of 300,000 ILS and 120,000 ILS at 31.12 of the tax year and no total, and it is verified against the mortgage item of that bank
- **THEN** the answer has `principal_balance: 420000` and `is_expected_type: true`

#### Scenario: Account report that shows no mortgage
- **WHEN** a balances confirmation that prints the checking balance and the deposits only is verified against a mortgage item
- **THEN** the answer has `is_expected_type: false` and `principal_balance: null`, and the document is not approved

#### Scenario: Account report that shows only a loan that is not a housing loan
- **WHEN** an account report prints a consumer loan balance and no housing loan, and it is verified against a mortgage item
- **THEN** the answer has `is_expected_type: false`, and the consumer loan balance is not in `principal_balance`

#### Scenario: The same report against the bank item
- **WHEN** the account report that shows the housing loans is verified against the bank balance item of the same bank
- **THEN** the answer holds the account number and the checking and deposits balances as before this change, and the housing loans balance is in none of the bank fields

#### Scenario: The classifier keeps the bank type and names the mortgage
- **WHEN** the client sends an account report that shows the housing loans, and the list holds a pending bank item and a pending mortgage item of the same bank
- **THEN** the file classifier reports the document type `bank_balance`, matches the bank item, and its summary of the file says the report shows a mortgage

#### Scenario: One file closes the bank item and the mortgage item
- **WHEN** the content analysis of a received Discount bank report says it shows a mortgage, and the list holds a pending bank item and a pending mortgage item of Discount bank
- **THEN** the planner ties the file to both items in the same turn, the file check runs for both, and the agent's reply asks for no separate mortgage confirmation

#### Scenario: The bank file does not show the mortgage
- **WHEN** the client's bank file shows no housing loan and the mortgage item is still pending
- **THEN** the agent asks for a mortgage balance letter or an amortization schedule from the lending bank, as before this change

#### Scenario: The check refused the bank file for the mortgage item
- **WHEN** the planner tied a bank file to the mortgage item and the file check refused it
- **THEN** the mortgage item is pending again, the agent asks for a mortgage balance letter or an amortization schedule, and the same file is not checked again for that item

#### Scenario: First request for the documents
- **WHEN** the list holds a pending bank item and a pending mortgage item and the agent asks the client for them for the first time
- **THEN** the message says that the bank's balances confirmation is enough for the mortgage too when it shows the mortgage, and does not say that a separate mortgage confirmation is always needed

#### Scenario: Questionnaire names a mortgage in the bank of the account
- **WHEN** the questionnaire answers name an account in bank Leumi and a mortgage in bank Leumi
- **THEN** the questionnaire mapping creates one bank item and one mortgage item, and neither text of the two items says the mortgage needs a separate confirmation

#### Scenario: No stage text carries the old rule
- **WHEN** the instructions of the file check of the mortgage type and of the bank type, the classifier's lines of the list items, the questionnaire mapping instructions and the planner system prompt are built for the declaration of capital
- **THEN** none of them says that a bank account report does not cover a mortgage or that a mortgage always needs a separate confirmation, and each of them that names the mortgage says an account report that shows the mortgage is accepted
