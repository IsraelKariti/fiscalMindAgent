## MODIFIED Requirements

### Requirement: An agent type may define a fixed list of intake questions
An agent type SHALL be able to define an ordered list of intake questions in code. Each question SHALL have a stable key, a fixed Hebrew text (which may name the client's tax year), a kind (one answer, several answers, or free text), its options with stable ids, the condition under which it is due, and the document types its answer decides (possibly none). The annual report type SHALL define these questions, in this order:

| No. | Key | Subject | Kind and options | Due |
| --- | --- | --- | --- | --- |
| 1 | `marital_status` | family status at the end of the tax year | one: married, single, divorced, widowed | always |
| 2 | `employee_or_pension` | the client worked as an employee or received a pension | yes / no | always |
| 3 | `spouse_employee_or_pension` | the same, for the spouse | yes / no | married |
| 4 | `own_business` | a business (exempt or licensed dealer) or a share in a partnership, client or spouse | yes / no | always |
| 4a | `self_employed_deposits` | deposits **as self-employed** to a pension or study fund, for the tax year | one: pension, study fund, both, none | 4 is yes |
| 5 | `ni_benefits` | National Insurance payments to the client | several: reserve duty, work injury, maternity, unemployment, none | always |
| 6 | `spouse_ni_benefits` | the same, for the spouse | as 5 | married |
| 7 | `private_life_insurance` | private payments for life insurance, a mortgage's included | yes / no | always |
| 8 | `rent_income` | income from renting out an apartment | yes / no | always |
| 8a | `rented_apartments` | how many apartments were rented out | one: 1, 2, 3, 4 or more | 8 is yes |
| 8b | `lives_in_rent` | the client lives in a rented home at the same time | yes / no | 8 is yes |
| 9 | `securities_investments` | investments in securities | yes / no | always |
| 10 | `income_abroad` | income from abroad | yes / no | always |
| 11 | `asset_sale` | sale of an apartment, shares in a private company or another asset | yes / no | always |
| 12 | `tax_credits` | entitlement of the client or spouse to a tax credit | several: donations, single parent, child with a disability, birth of another child, pays alimony, qualifying settlement, completed degree, discharged soldier, disability under section 9(5), other, none | always |
| 12a | `tax_credits_other` | what the other credit is | free text | 12 holds "other" |
| 13 | `grants` | the "Roaring Lion" grant or the aid grant for reservists | several: Roaring Lion grant, reservists' aid grant, none | always |
| 14 | `other_income` | other income not asked about (digital currency, a dividend from a private company, royalties, a prize) | yes / no | always |
| 14a | `other_income_details` | what the income was | free text | 14 is yes |
| 15 | `note_to_advisor` | anything else the tax advisor should know | yes / no | always |
| 15a | `note_to_advisor_details` | what it is | free text | 15 is yes |

The wording SHALL be the office's wording. A question about the whole household SHALL have a second wording without the spouse, used for a client who is not married. A button text SHALL have at most 20 characters, a list row at most 24, a form option at most 30. No question text SHALL contain a money threshold.

The keys of the earlier list (`family_change`, `employment`, `retirement`, `pension_income`, `national_insurance`, `self_employed`, `rental_income`, `securities`, `asset_sales`, `abroad`, `savings_deposits`, `insurance_premiums`, `donations`, `credit_points`, `disability_care`, `company_owner`, `bank_account`) SHALL NOT be used again. Their stored answers SHALL stay in the database. The capital declaration type SHALL define no intake questions and its behaviour SHALL NOT change.

#### Scenario: Question list of the annual report type
- **WHEN** the question list of the annual report type is read for tax year 2025
- **THEN** it holds the twenty-one questions in the stated order, and the family status question names 2025

#### Scenario: A client with nothing special
- **WHEN** a single client answers "no" or "none" to every question after the family status
- **THEN** the client was asked thirteen questions and no follow-up question

#### Scenario: One deciding question per type
- **WHEN** the question list and the document list are compared
- **THEN** every document type except "other documents" is either decided by the questions named in "Documents are decided from the answers" or is one of the four types named there that no question covers

#### Scenario: Private deposits only
- **WHEN** the deposits question is sent to a client with a business
- **THEN** it asks about deposits made as self-employed, with that word in bold, so deposits through an employer do not count

#### Scenario: Texts fit the controls
- **WHEN** the texts of all options are measured
- **THEN** each one is within the limit of the control its question is sent with

#### Scenario: Stored keys survive
- **WHEN** a client answered questions of the earlier list before this change and writes again
- **THEN** the new questionnaire starts from its first question, and the earlier answers are still stored

#### Scenario: Capital declaration has none
- **WHEN** the planner runs for a capital declaration client
- **THEN** its input holds no intake questions section and it is not offered the answer-recording tool

### Requirement: The agent records an answer with the client's own words
The planner of a type with intake questions SHALL have a tool `record_client_answer_to_intake_question` with four parameters: the question key, the ids of the chosen options (an empty list for a free-text question), a short text in Hebrew (the free-text answer, or what the client added beyond the options; empty when nothing), and a quote of the client's words. The call SHALL be accepted only when: the key is one of the type's questions; the question is due, or becomes due by an answer recorded before it in the same run; every option id belongs to the question; a question with one answer gets exactly one option; a question with several answers gets at least one, and "none" only alone; a free-text question gets a text; and the quote appears verbatim in a stored inbound message of this client (compared on the sanitized text, as for the other quote-checked tools). While the summary waits for the client, the key `summary` with the option `all_correct` or `needs_fix` SHALL be accepted too. A rejected call SHALL change nothing and SHALL be answered with the reason, and for an option that does not exist with the ids the question has. The tool SHALL NOT end the run.

#### Scenario: Valid answer
- **WHEN** the client wrote "כן, עבדתי כל השנה באינטל" and the planner records `employee_or_pension` with the option `yes`, the text "שכיר באינטל" and the quote "עבדתי כל השנה באינטל"
- **THEN** the option, the text and the quote are stored and the tool answers that the answer was recorded

#### Scenario: Invented quote
- **WHEN** the planner calls the tool with a quote that appears in no inbound message of the client
- **THEN** nothing is stored and the tool answers that the quote was not found in the client's messages

#### Scenario: Unknown question
- **WHEN** the planner calls the tool with a key that is not one of the type's questions
- **THEN** nothing is stored and the tool answers with the list of valid keys

#### Scenario: Option of another question
- **WHEN** the planner records `ni_benefits` with the option `donations`
- **THEN** nothing is stored and the tool answers with the options of `ni_benefits`

#### Scenario: Question that is not due
- **WHEN** the planner records `spouse_employee_or_pension` for a client whose stored family status is single
- **THEN** nothing is stored and the tool answers that the question is asked of married clients only

#### Scenario: Suspected injection
- **WHEN** the message the quote comes from was withheld by the safety screening
- **THEN** the planner never saw that message and a call quoting it is rejected

### Requirement: One stored answer per question, replaceable
The platform SHALL store at most one answer per client and question, holding the chosen option ids, the answer as readable Hebrew text, the client's words, the inbound message it came from, how it was given (a tap or typed option, or read from free text) and the time. Recording an answer for a question that already has one SHALL replace it. An answer whose question is no longer due SHALL stay stored and SHALL NOT be used or shown while the question is not due. Every recording, by code or by the planner, SHALL be written to the audit trail with the question key, the new answer and, on a replacement, the previous answer, and SHALL appear as its own step in the conversation trace.

#### Scenario: Correction
- **WHEN** the client first tapped "לא" on rental income and later writes "טעיתי, יש לי דירה מושכרת", and the planner records the question again
- **THEN** the stored answer is "כן" with the client's words, and the audit entry names the previous answer

#### Scenario: Trace step
- **WHEN** a planner run records two answers
- **THEN** the trace of that run shows two answer-recording steps, each with its question and answer

#### Scenario: Client is no longer married
- **WHEN** a client with two spouse answers corrects the family status to divorced
- **THEN** the two spouse answers stay in the database and count nowhere

### Requirement: The planner sees every question and its state
The planner input of a type with intake questions SHALL hold a section that lists every question in order with its key, its text, its kind, its option ids with their texts, the document types it decides and its state: not due, unanswered, asked last and waiting, or answered with the stored answer. The section SHALL also say whether the summary waits for the client, whether a correction was asked for, or when the summary was approved. The section SHALL sit among the stable sections of the input, directly after the client identity section and directly before the document list. The intake status section SHALL stand after the document list, so the agent reads the questions, then the documents their answers decide, then the status that counts both. In the message thread, a question sent by code SHALL carry its key and the answers it offered, and a tap SHALL carry the key of the question it answers.

#### Scenario: Partly answered
- **WHEN** a married client answered three questions and the fourth was sent
- **THEN** the section shows three stored answers, the fourth as asked and waiting, the self-employed deposits question as not due, and the others as unanswered

#### Scenario: A tap in the thread
- **WHEN** the client tapped "לא" on the securities question
- **THEN** the thread shows the message "לא" as an answer to the securities question

#### Scenario: The questions stand before the status and the document list
- **WHEN** the planner input of an annual report client that has every stable section is built
- **THEN** the stable sections are, in order: CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, REQUIRED DOCUMENTS, INTAKE STATUS, WEBSITE DOWNLOADS, QUESTIONS TO THE TEAM

#### Scenario: A type without questions is unchanged
- **WHEN** the planner input of a declaration of capital client is built
- **THEN** the input holds no intake questions section, and its stable sections are, in order: CLIENT IDENTITY, REQUIRED DOCUMENTS, INTAKE STATUS, WEBSITE DOWNLOADS, QUESTIONS TO THE TEAM

### Requirement: Documents are decided from the answers
The document list SHALL NOT change while the questionnaire is open. When the client approves the summary, code SHALL mark as not required every open document type that the answers rule out, with the client's answer as the reason:

| Answers | Document types ruled out by "no" |
| --- | --- |
| 2 and 3 (3 only when due) | employer's Form 106, pension payer's Form 106 |
| 4 | business books, withholding certificates, National Insurance contributions |
| 4a (not due counts as none) | pension / provident fund certificate, study fund certificate, each by its own option |
| 5 and 6 (6 only when due) | National Insurance benefits certificate |
| 7 | insurance certificate |
| 8 | rental contract |
| 9 | Form 867 |
| 9 and 10 | foreign broker report |
| 10 | foreign income papers |
| 11 | betterment tax assessment, asset sale papers |
| 12 | donation receipts (donations); family status papers (birth of another child, alimony); credit point papers (single parent, qualifying settlement, completed degree, discharged soldier, other); disability and care papers (child with a disability, disability under section 9(5)) |
| 14 | digital currency report, company owner papers |

Where several answers are named, a type SHALL be ruled out only when all of them are "no". Four document types belong to no question of the office's list: the retirement papers (Form 161), the fund withdrawal certificate, the equity compensation certificate and the bank account confirmation. Code SHALL mark them as not required too, with the reason that the questionnaire does not ask about them. The agent SHALL open any of these types again when the client mentions such a case. The "other documents" type SHALL stay open.

A type that the answers do not rule out SHALL stay open. The planner SHALL then ask the client for the missing details (which employers, which bank, how many sales) and SHALL settle each type with the existing evidence-checked list tools: one pending item per concrete document the client has, not required for one the client does not have. A tapped answer SHALL be valid evidence in the same way as a written one.

#### Scenario: No rental income
- **WHEN** the client tapped "לא" on rental income and approved the summary
- **THEN** the rental contract type is not required, with the question and the answer "לא" as the reason, and no planner call was needed for it

#### Scenario: Employee
- **WHEN** the client answered "כן" to the work question and approved the summary
- **THEN** the Form 106 type stays open and the agent asks at which employers the client worked and whether a pension was received

#### Scenario: Two employers
- **WHEN** the client then writes that they worked at two employers in the tax year
- **THEN** the list holds two pending Form 106 items, one per employer

#### Scenario: Not self-employed
- **WHEN** the client answered "לא" to the business question and approved the summary
- **THEN** the business books, the withholding certificates, the National Insurance contributions, the pension fund certificate and the study fund certificate are all not required

#### Scenario: Only the spouse was an employee
- **WHEN** the client answered "לא" for the client and "כן" for the spouse
- **THEN** the Form 106 type stays open

#### Scenario: Type the questionnaire does not ask about
- **WHEN** the client, in the document stage, writes "עזבתי עבודה וקיבלתי פיצויים"
- **THEN** the retirement papers type is opened again as a pending item

#### Scenario: Answer settles part of a question
- **WHEN** the client answered "כן" to the asset sale question and, in the document stage, writes only "מכרתי דירה"
- **THEN** a betterment tax assessment item is pending, and the agent asks whether there was also a sale of private shares or another asset

#### Scenario: Fact without a document
- **WHEN** the client, in the document stage, writes "יש לי רק חשבון בנק קטן בגרמניה, בלי הכנסות"
- **THEN** the fact is recorded in the answer about income from abroad, the foreign income type is not required, and no item is created for the bank account

#### Scenario: Question without documents
- **WHEN** the client marked a grant and approved the summary
- **THEN** the answer is stored and no list item changes because of it

### Requirement: The conversation cannot complete with an unanswered question
For a type with intake questions, `finish_collection_because_everything_is_settled` SHALL be refused while the client has not approved the summary or while any due question has no stored answer, with a reason naming what is missing. When the summary is approved, every due question is answered and every list item is settled, completion SHALL follow the existing completion rules.

#### Scenario: All documents approved, one question open
- **WHEN** every list item is approved or not required and a due question has no answer
- **THEN** a `finish_collection_because_everything_is_settled` call is refused and the reason names that question

#### Scenario: Summary not approved
- **WHEN** every question is answered, the summary was not approved and the planner calls the finishing tool
- **THEN** the call is refused and the reason says the client has not approved the summary

#### Scenario: A correction opens a question in the document stage
- **WHEN** a client in the document stage corrects rental income to "yes" and the number of apartments is unknown
- **THEN** a finishing call is refused and the reason names the number of apartments

#### Scenario: Everything settled
- **WHEN** the summary is approved, every due question is answered and every list item is approved or not required
- **THEN** `finish_collection_because_everything_is_settled` is accepted and the client receives the closing message

## REMOVED Requirements

### Requirement: The first free-form message asks the intake questions
**Reason**: Code now sends the questions, one per message, in fixed wording (capability `questionnaire-conversation`).
**Migration**: None for stored data. A client in the middle of the earlier questions gets the new questionnaire from its first question.
