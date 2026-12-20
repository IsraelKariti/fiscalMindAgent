# intake-questions Specification

## Purpose

The predefined questions an agent type asks its clients in the chat instead of reading a prefilled form: what the question list is, how the agent records an answer, how a recorded answer is checked and stored, and how unanswered questions shape the conversation.

## Requirements

### Requirement: An agent type may define a fixed list of intake questions
An agent type SHALL be able to define an ordered list of intake questions in code. Each question SHALL have a stable key, a fixed Hebrew text (which may name the client's tax year), a kind (one answer, several answers, or free text), its options with stable ids, the condition under which it is due, and the document types its answer decides (possibly none). The annual report type SHALL define these questions, in this order:

| No. | Key | Subject | Kind and options | Due |
| --- | --- | --- | --- | --- |
| 1 | `marital_status` | family status at the end of the tax year | one: married, single, divorced, widowed | always |
| 2 | `worked_as_employee` | the client worked as an employee | yes / no | always |
| 3 | `spouse_worked_as_employee` | the same, for the spouse | yes / no | married |
| 4 | `received_pension` | the client received a pension | yes / no | always |
| 5 | `spouse_received_pension` | the same, for the spouse | yes / no | married |
| 6 | `own_business` | a business (exempt or licensed dealer) or a share in a partnership, of the client | yes / no | always |
| 7 | `spouse_own_business` | the same as 6, for the spouse | yes / no | married |
| 8 | `self_employed_deposits` | the client's deposits **as self-employed** to a pension or study fund, for the tax year | one: pension, study fund, both, none | 6 is yes |
| 9 | `spouse_self_employed_deposits` | the same as 8, for the spouse | as 8 | 7 is yes |
| 10 | `ni_benefits` | National Insurance payments to the client | several: reserve duty, work injury, maternity, unemployment, none | always |
| 11 | `spouse_ni_benefits` | the same, for the spouse | as 10 | married |
| 12 | `private_life_insurance` | the client's private payments for life insurance, a mortgage's included | yes / no | always |
| 13 | `spouse_private_life_insurance` | the same, for the spouse | yes / no | married |
| 14 | `rent_income` | income from renting out an apartment, of the client or spouse | yes / no | always |
| 15 | `rented_apartments` | how many apartments the client and spouse rented out | one: 1, 2, 3, 4 or more | 14 is yes |
| 16 | `lives_in_rent` | the client (and spouse) live in a rented home at the same time | yes / no | 14 is yes |
| 17 | `securities_investments` | the client's investments in securities | yes / no | always |
| 18 | `spouse_securities_investments` | the same, for the spouse | yes / no | married |
| 19 | `income_abroad` | income from abroad, of the client or spouse | yes / no | always |
| 20 | `asset_sale` | sale of an apartment, shares in a private company or another asset, by the client or spouse | yes / no | always |
| 21 | `tax_credits` | entitlement of the client or spouse to a tax credit | several: donations, single parent, child with a disability, birth of another child, pays alimony, qualifying settlement, completed degree, discharged soldier, disability under section 9(5), other, none | always |
| 22 | `tax_credits_other` | what the other credit is | free text | 21 holds "other" |
| 23 | `grants` | the "Roaring Lion" grant or the aid grant for reservists, received by the client | several: Roaring Lion grant, reservists' aid grant, none | always |
| 24 | `spouse_grants` | the same, for the spouse | as 23 | married |
| 25 | `other_income` | other income of the client or spouse not asked about (digital currency, a dividend from a private company, royalties, a prize) | yes / no | always |
| 26 | `other_income_details` | what the income was | free text | 25 is yes |
| 27 | `note_to_advisor` | anything else the tax advisor should know | yes / no | always |
| 28 | `note_to_advisor_details` | what it is | free text | 27 is yes |

The wording SHALL be the office's wording, with these exceptions (the owner's decision of 2026-12-20; the office's list asks each of them as one question): work as an employee and a pension SHALL be asked in two separate questions; and the questions about work, a pension, a business, deposits as self-employed, private life insurance, securities and grants SHALL ask about the client only, each followed directly by its own question about the spouse for a married client. So the spouse's business question stands directly after the client's business question, and the two deposits questions stand after both. The spouse's grants question SHALL offer the same options with the same texts as the client's grants question, and SHALL open the same form. The business question SHALL have one wording for every client, which names no spouse. The tax credits question, which is about the whole household, SHALL have a second wording without the spouse, used for a client who is not married. A button text SHALL have at most 20 characters, a list row at most 24, a form option at most 30. Every question SHALL open with the word "האם", except a question that opens with a question word of its own ("מה", "כמה", "לאיזה") and a question that asks the client to write ("ספר/י"). The three questions about rent and the questions about income from abroad, a sale of an asset and other income SHALL each ask a married client about the client and the spouse in one question, as the tax credits question does, and SHALL ask every other client about the client only. No question text SHALL contain a money threshold.

The keys of the earlier list (`family_change`, `employment`, `retirement`, `pension_income`, `national_insurance`, `self_employed`, `rental_income`, `securities`, `asset_sales`, `abroad`, `savings_deposits`, `insurance_premiums`, `donations`, `credit_points`, `disability_care`, `company_owner`, `bank_account`) and the keys of the two combined work-or-pension questions (`employee_or_pension`, `spouse_employee_or_pension`) SHALL NOT be used again. Their stored answers SHALL stay in the database and SHALL count nowhere. The capital declaration type SHALL define no intake questions and its behaviour SHALL NOT change.

#### Scenario: Question list of the annual report type
- **WHEN** the question list of the annual report type is read for tax year 2025
- **THEN** it holds the twenty-eight questions in the stated order, and the family status question names 2025

#### Scenario: A client with nothing special
- **WHEN** a single client answers "no" or "none" to every question after the family status
- **THEN** the client was asked fourteen questions and no follow-up question

#### Scenario: Work and pension are asked apart
- **WHEN** a married client answers the family status question
- **THEN** the next four questions are, in order: the client's work as an employee, the spouse's work as an employee, the client's pension, the spouse's pension

#### Scenario: The business question is the same for every client
- **WHEN** the business question is sent to a married client and to a single client
- **THEN** both get the same text, and the text names no spouse

#### Scenario: The spouse's business is asked directly after the client's
- **WHEN** a married client answers "כן" to the business question
- **THEN** the next question asks whether the spouse had a business or a share in a partnership, and the client's deposits question comes after it

#### Scenario: The spouse's deposits
- **WHEN** a married client answered "כן" to both business questions and answers the question about the client's deposits
- **THEN** the next question asks about the spouse's deposits as self-employed, with that word in bold

#### Scenario: Only the spouse has a business
- **WHEN** a married client answers "לא" to the business question and "כן" to the question about the spouse's business
- **THEN** the question about the client's deposits is not asked, and the next question asks about the spouse's deposits

#### Scenario: No spouse's business, no spouse's deposits question
- **WHEN** a married client answers "כן" to the business question and "לא" to the question about the spouse's business
- **THEN** the question about the client's deposits is asked, the question about the spouse's deposits is not asked, and the question after it is the National Insurance question

#### Scenario: The spouse's life insurance is asked apart
- **WHEN** a married client answers the life insurance question
- **THEN** the next question asks whether the spouse paid privately for life insurance, and a single client gets the rent question instead

#### Scenario: The spouse's securities are asked apart
- **WHEN** a married client answers the securities question
- **THEN** the next question asks whether the spouse had investments in securities, and a single client gets the question about income from abroad instead

#### Scenario: Six questions are joined for both
- **WHEN** the three questions about rent and the questions about income from abroad, a sale of an asset and other income are sent to a married client and to a single client
- **THEN** each text of the married client names the client and the spouse or addresses both, each text of the single client names no spouse, and no separate question about the spouse is asked on these subjects

#### Scenario: Rent questions of a married client
- **WHEN** a married client answers "כן" to the rent question
- **THEN** the next two questions are "כמה דירות השכרתם?" and "האם אתם גרים בעצמכם בשכירות במקביל?"

#### Scenario: A sale by the spouse
- **WHEN** a married client answers "כן" to the question about a sale of an asset because the spouse sold an apartment, and approved the summary
- **THEN** the betterment tax assessment type and the asset sale papers type stay open

#### Scenario: The spouse's grants are asked apart
- **WHEN** a married client answers the grants question
- **THEN** the next question asks which of the two grants the spouse received, with the same options, and a single client gets the question about other income instead

#### Scenario: Yes-or-no questions open with "האם"
- **WHEN** the texts of the twenty-eight questions are read
- **THEN** twenty-three of them open with "האם", and the other five are the family status question ("מה"), the number of apartments ("כמה") and the three questions the client answers in writing

#### Scenario: A spouse question stands alone
- **WHEN** the question about the spouse's work is sent
- **THEN** its text is "האם בן/ת הזוג עבד/ה כשכיר/ה?", a full sentence that names the spouse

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

#### Scenario: An answer to the combined question
- **WHEN** a client answered "כן" to the combined work-or-pension question before the split, has not approved the summary, and answers the question that waits
- **THEN** the old answer is still stored and shown nowhere, and the next question the client gets is the question about work as an employee

#### Scenario: An earlier answer to the business question
- **WHEN** a married client answered "כן" to the business question before the split and has not approved the summary
- **THEN** that answer counts as the client's own answer, and the client is asked about the spouse's business

#### Scenario: Capital declaration has none
- **WHEN** the planner runs for a capital declaration client
- **THEN** its input holds no intake questions section and it is not offered the answer-recording tool

### Requirement: The agent records an answer with the client's own words
The planner of a type with intake questions SHALL have a tool `record_client_answer_to_intake_question` with four parameters: the question key, the ids of the chosen options (an empty list for a free-text question), a short text in Hebrew (the free-text answer, or what the client added beyond the options; empty when nothing), and a quote of the client's words. The call SHALL be accepted only when: the key is one of the type's questions; the question is due, or becomes due by an answer recorded before it in the same run; every option id belongs to the question; a question with one answer gets exactly one option; a question with several answers gets at least one, and "none" only alone; a free-text question gets a text; and the quote appears verbatim in a stored inbound message of this client (compared on the sanitized text, as for the other quote-checked tools). While the summary waits for the client, the key `summary` with the option `all_correct` or `needs_fix` SHALL be accepted too. A rejected call SHALL change nothing and SHALL be answered with the reason, and for an option that does not exist with the ids the question has. The tool SHALL NOT end the run.

#### Scenario: Valid answer
- **WHEN** the client wrote "כן, עבדתי כל השנה באינטל" and the planner records `worked_as_employee` with the option `yes`, the text "אינטל" and the quote "עבדתי כל השנה באינטל"
- **THEN** the option, the text and the quote are stored and the tool answers that the answer was recorded

#### Scenario: Invented quote
- **WHEN** the planner calls the tool with a quote that appears in no inbound message of the client
- **THEN** nothing is stored and the tool answers that the quote was not found in the client's messages

#### Scenario: Unknown question
- **WHEN** the planner calls the tool with a key that is not one of the type's questions
- **THEN** nothing is stored and the tool answers with the list of valid keys

#### Scenario: Retired key of the combined question
- **WHEN** the planner calls the tool with the key `employee_or_pension`
- **THEN** nothing is stored and the tool answers with the list of valid keys, which holds `worked_as_employee` and `received_pension`

#### Scenario: Option of another question
- **WHEN** the planner records `ni_benefits` with the option `donations`
- **THEN** nothing is stored and the tool answers with the options of `ni_benefits`

#### Scenario: Question that is not due
- **WHEN** the planner records `spouse_worked_as_employee` for a client whose stored family status is single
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
| 2 and 3 (3 only when due) | employer's Form 106 |
| 4 and 5 (5 only when due) | pension payer's Form 106 |
| 6 and 7 (7 only when due) | business books, withholding certificates, National Insurance contributions |
| 8 and 9 (not due counts as none) | pension / provident fund certificate, study fund certificate, each by its own option |
| 10 and 11 (11 only when due) | National Insurance benefits certificate |
| 12 and 13 (13 only when due) | insurance certificate |
| 14 | rental contract |
| 17 and 18 (18 only when due) | Form 867 |
| 17, 18 and 19 | foreign broker report |
| 19 | foreign income papers |
| 20 | betterment tax assessment, asset sale papers |
| 21 | donation receipts (donations); family status papers (birth of another child, alimony); credit point papers (single parent, qualifying settlement, completed degree, discharged soldier, other); disability and care papers (child with a disability, disability under section 9(5)) |
| 25 | digital currency report, company owner papers |

Where several answers are named, a type SHALL be ruled out only when all of them are "no". Four document types belong to no question of the office's list: the retirement papers (Form 161), the fund withdrawal certificate, the equity compensation certificate and the bank account confirmation. Code SHALL mark them as not required too, with the reason that the questionnaire does not ask about them. The agent SHALL open any of these types again when the client mentions such a case. The "other documents" type SHALL stay open.

A type that the answers do not rule out SHALL stay open. The planner SHALL then ask the client for the missing details (which employers, which pension payers, which bank, how many sales) and SHALL settle each type with the existing evidence-checked list tools: one pending item per concrete document the client has, not required for one the client does not have. A tapped answer SHALL be valid evidence in the same way as a written one. The planner SHALL NOT ask again what an answer already says: after "yes" to the work question it SHALL NOT ask whether the client worked, and it SHALL NOT ask whether a pension was received when the pension question is answered.

#### Scenario: No rental income
- **WHEN** the client tapped "לא" on rental income and approved the summary
- **THEN** the rental contract type is not required, with the question and the answer "לא" as the reason, and no planner call was needed for it

#### Scenario: Employee
- **WHEN** the client answered "כן" to the work question and approved the summary
- **THEN** the employer's Form 106 type stays open and the agent asks at which employers the client worked

#### Scenario: Employee without a pension
- **WHEN** a single client answered "כן" to the work question and "לא" to the pension question, and approved the summary
- **THEN** the pension payer's Form 106 type is not required, with the pension question and the answer "לא" as the reason, no planner call was needed for it, and the agent does not ask about a pension

#### Scenario: Pensioner who did not work
- **WHEN** a single client answered "לא" to the work question and "כן" to the pension question, and approved the summary
- **THEN** the employer's Form 106 type is not required, the pension payer's Form 106 type stays open, and the agent asks which bodies paid the pension

#### Scenario: Two employers
- **WHEN** the client then writes that they worked at two employers in the tax year
- **THEN** the list holds two pending Form 106 items, one per employer

#### Scenario: Not self-employed
- **WHEN** a single client answered "לא" to the business question and approved the summary
- **THEN** the business books, the withholding certificates, the National Insurance contributions, the pension fund certificate and the study fund certificate are all not required

#### Scenario: Only the spouse has a business
- **WHEN** a married client answered "לא" to the business question, "כן" to the question about the spouse's business and "קרן השתלמות" to the question about the spouse's deposits, and approved the summary
- **THEN** the business books, the withholding certificates and the National Insurance contributions stay open, the study fund certificate stays open, and the pension fund certificate is not required

#### Scenario: Only the spouse has securities
- **WHEN** a married client answered "לא" to the securities question and "כן" to the question about the spouse's securities, and approved the summary
- **THEN** the Form 867 type and the foreign broker report type stay open

#### Scenario: Only the spouse pays for life insurance
- **WHEN** a married client answered "לא" to the life insurance question and "כן" to the question about the spouse's life insurance, and approved the summary
- **THEN** the insurance certificate type stays open

#### Scenario: Only the spouse was an employee
- **WHEN** the client answered "לא" to the work question for the client and "כן" for the spouse
- **THEN** the employer's Form 106 type stays open

#### Scenario: Only the spouse receives a pension
- **WHEN** a married client answered "לא" to the pension question for the client and "כן" for the spouse
- **THEN** the pension payer's Form 106 type stays open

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
