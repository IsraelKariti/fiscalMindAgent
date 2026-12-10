## MODIFIED Requirements

### Requirement: An agent type may define a fixed list of intake questions
An agent type SHALL be able to define an ordered list of intake questions in code. Each question SHALL have a stable key, a Hebrew text (which may name the client's tax year) and the list of document types its answer decides (possibly empty). The annual report type SHALL define seventeen questions, in this order, each asked about the client and the spouse:

1. `family_change` — family status, spouse, children, and any change during the tax year (decides the family status papers).
2. `employment` — work as an employee and at which employers (decides Form 106 and the equity compensation certificate).
3. `retirement` — leaving a job with severance or a retirement grant, or a withdrawal from a fund (decides the retirement papers and the fund withdrawal certificate).
4. `pension_income` — a pension or annuity and from which payers (decides the pension payer's Form 106).
5. `national_insurance` — payments received from National Insurance (decides the National Insurance benefits certificate).
6. `self_employed` — income from a business or self-employment, and who keeps the books (decides the business books, the withholding certificates and the National Insurance contributions certificate).
7. `rental_income` — rental income in Israel or abroad and from how many properties (decides the rental contract).
8. `securities` — a securities account, deposit or savings plan, in Israel or with a foreign broker (decides Form 867 and the foreign broker report).
9. `asset_sales` — a sale of real estate, private shares, digital currency or another asset (decides the betterment tax assessment, the asset sale papers and the digital currency report).
10. `abroad` — income or assets abroad, a foreign company, money transferred abroad (decides the foreign income papers).
11. `savings_deposits` — deposits the client made privately, not through an employer, to a pension, provident fund or study fund (decides the pension / provident fund certificate and the study fund certificate).
12. `insurance_premiums` — private life insurance or work disability insurance (decides the insurance certificate).
13. `donations` — donations to recognised institutions (decides the donation receipts).
14. `credit_points` — discharged soldier, completed degree or profession, new immigrant or returning resident, resident of a qualifying settlement (decides the credit point papers).
15. `disability_care` — a disability of the client or spouse, a child with a disability, a relative kept in an institution (decides the disability and care papers).
16. `company_owner` — shares in a company, a dividend, withdrawals from the company (decides the company owner papers).
17. `bank_account` — a change of the bank account the tax authority holds (decides the bank account confirmation).

The seven keys stored before this change (`employment`, `self_employed`, `rental_income`, `securities`, `savings_deposits`, `donations`, `family_change`) SHALL keep their keys. No question text SHALL contain a money threshold. Every document type of the annual report except the catch-all "other documents" SHALL be decided by exactly one question, and every type a question names SHALL exist in the type's document list. The capital declaration type SHALL define no intake questions and its behaviour SHALL NOT change.

#### Scenario: Question list of the annual report type
- **WHEN** the question list of the annual report type is read for tax year 2025
- **THEN** it holds seventeen questions in the stated order, the first asks about family status, and the employment question names Form 106 among the documents it decides

#### Scenario: Stored keys survive
- **WHEN** a client answered the employment question before this change
- **THEN** the stored answer is still shown for the employment question after the change

#### Scenario: One deciding question per type
- **WHEN** the annual report's question list and document list are compared
- **THEN** every document type except "other documents" is named by exactly one question, and no question names a type that does not exist

#### Scenario: Private deposits only
- **WHEN** the savings question is read
- **THEN** it asks about deposits the client made privately and says that deposits through an employer do not count

#### Scenario: Capital declaration has none
- **WHEN** the planner runs for a capital declaration client
- **THEN** its input holds no intake questions section and it is not offered the answer-recording tool

### Requirement: Documents are decided from the answers
The agent SHALL settle the document types a question decides once that question is answered, using the existing evidence-checked list tools: a type the client does not have becomes not required, a type the client has becomes one pending item per concrete document. The instructions SHALL tell the agent to record the answer and settle the decided types in the same run. When a question decides several types and the answer settles only some of them, the agent SHALL settle those and ask a follow-up question for the rest; a negative answer to the whole question SHALL settle every type it decides as not required. A fact inside an answer that needs no document (the value of assets abroad, a transfer of money abroad, a shared household of a single parent) SHALL only be recorded in the answer.

#### Scenario: No rental income
- **WHEN** the client answers that they have no rental income
- **THEN** after the run the rental question holds the answer and the rental contract item is not required, with the client's words as the reason

#### Scenario: Two employers
- **WHEN** the client answers that they worked at two employers in the tax year
- **THEN** after the run the employment question holds the answer and the list holds two pending Form 106 items, one per employer

#### Scenario: Not self-employed
- **WHEN** the client answers that they had no business or self-employment income
- **THEN** the business books item, the withholding certificate item and the National Insurance contributions item are all not required

#### Scenario: Answer settles part of a question
- **WHEN** the client answers the asset sales question with "מכרתי דירה השנה" and says nothing about shares or digital currency
- **THEN** a betterment tax assessment item is pending, and the agent's next message asks whether there was also a sale of private shares, digital currency or another asset

#### Scenario: Question without documents
- **WHEN** a question that decides no document type is answered
- **THEN** the question holds the answer and no list item changes

#### Scenario: Fact without a document
- **WHEN** the client answers the abroad question with "אין לי הכנסות בחו"ל, רק חשבון בנק קטן בגרמניה"
- **THEN** the answer is recorded with that fact, the foreign income item is not required, and no item is created for the bank account
