# document-extraction Specification

## Purpose

What the extraction call reads from a received document: the common fields every document type shares, the extra fields a document type may declare for itself, and how those values are checked, stored and shown.

## Requirements

### Requirement: Every document is read into the same common fields
For every checklist document that is verified automatically, the extraction call SHALL return the same common fields regardless of the document's type: whether the file is the expected document, what the document actually is, the issuer, the list of parties the document names (see the parties requirement below), the as-of date of the balances, the document's own valid-until date, whether the file is legible, and whether the file carries text that tries to instruct an AI. The answer SHALL NOT carry a generic list of amounts: every monetary value a document type needs is one of that type's own named fields, with its own meaning and its own rule. The answer SHALL NOT carry a single subject name or a single subject id: a document's people are only ever reported as parties. A document type SHALL NOT remove or rename a common field.

#### Scenario: A type with no extra fields
- **WHEN** a prior-declaration document (a type that declares no extra fields) is verified
- **THEN** the extraction answer holds exactly the common fields, with the people of the document under `parties`, and no amounts list

#### Scenario: Old verification records keep their shape
- **WHEN** an admin opens the `verify_extraction` step of a document verified before this change, whose stored answer carries `amounts` (or, older still, `subject_name` and `subject_id_number`)
- **THEN** the step opens and shows the stored checks as recorded, including its `amounts` entry; nothing is rewritten

### Requirement: A document type may declare extra fields
Each document type SHALL be described by its own self-contained definition that holds the type's complete answer schema, the type's complete extraction prompt, the list of the type's extra fields, and the type's own verification. A type's extra fields SHALL each have a stable key that differs from every common field key and from every other field key of the same type, a kind (text, number, date in the form YYYY-MM-DD, or a four-digit year), a short Hebrew label, and whether the field is required. A text field MAY carry a format pattern. A number field MAY carry an inclusive lower bound, stated in the type's definition because its meaning is the type's own: a balance that may be overdrawn has none, a holding or a cost has zero, an insured sum has a positive bound. A type MAY additionally state that at least one field of a named group must be read. Every extra field SHALL be nullable in the answer: the model returns null when the document does not carry the value. A checklist row without a catalog type SHALL be verified with a generic definition that declares no extra fields and runs only the checks that apply to every document.

#### Scenario: Field keys are unique
- **WHEN** the project's tests run
- **THEN** no extra field key of any type equals a common field key, no two fields of one type share a key, every catalog type has exactly one definition and every definition names a catalog type; a set that breaks this rule fails the tests

#### Scenario: Ad-hoc row
- **WHEN** a file is verified against a checklist row the accountant added by hand (no catalog type)
- **THEN** the answer holds exactly the common fields and the checks are legibility, expected type and the owner identity checks

#### Scenario: Bound on a non-number field
- **WHEN** a type's definition gives a lower bound to a text, date or year field
- **THEN** the project's tests fail and name the type and the field

### Requirement: Schema and prompt come from the same declaration
For every document type, the answer schema sent to the model SHALL be one flat object holding the common fields plus one entry per extra field, typed by its kind and nullable, and the system prompt SHALL list every extra field once with its key and a Hebrew instruction that tells the model what to read and where it sits on the document. Both SHALL be written out in the type's own definition. A test SHALL fail when a type's prompt does not name every extra key of its schema, when its schema holds a key its prompt does not name, or when its schema lacks a common field. The item-level values (the checklist row's name and description, the expected paper, the tax year, the file name) SHALL stay placeholders filled at call time, because they vary per checklist row, not per type.

#### Scenario: Vehicle licence prompt and schema agree
- **WHEN** a file is verified against a vehicle checklist item
- **THEN** the answer schema contains `license_plate`, `manufacturer`, `model`, `production_year` and `purchase_cost` beside the common fields, and the system prompt carries one instruction line for each of these five keys

#### Scenario: Study fund prompt and schema agree
- **WHEN** a file is verified against a study-fund checklist item
- **THEN** the answer schema contains `fund_name`, `account_number`, `closing_balance` and `total_deposits`, and the prompt carries one instruction line for each of the four keys

#### Scenario: A prompt that forgets a key
- **WHEN** a type's schema gains a key and its prompt is not updated
- **THEN** the project's tests fail and name the type and the key

#### Scenario: Same request as before this change
- **WHEN** a bank balance certificate is verified for tax year 2025 against the item "אישור יתרות בנק ליום 31.12.2025"
- **THEN** the system prompt carries the same instructions as before this change (the expected document, the accepted forms, the three bank fields, the valuation-date line), and the answer schema holds the same keys with the same types

### Requirement: First set of typed fields
The catalog SHALL declare these extra fields (key, kind, required):

- Bank balance: `account_number` (text, required), `current_account_balance` (number, optional; zero or negative is a valid value; null when the document prints no checking balance, for example an account that was opened only for a loan), `deposits_balance` (number, optional). The type has no "at least one" group: a bank document that prints the account number and no balance passes `type_fields`.
- Securities portfolio: `account_number` (text, required), `portfolio_value` (number, required; the value at 31.12 of the tax year, not a comparison column), `base_currency` (text, required).
- Pension/provident, study fund and life-insurance savings carry one more field than the list below: `tax_certificate_title` (text, required; the heading of the tax certificate for the capital declaration as printed in the document — see the requirement "A savings document must carry the tax certificate").
- Pension/provident, study fund and life-insurance savings (the same list for the three): `fund_name` (text, required), `account_number` (text, optional; the member, account or policy number when the document prints one — an employer's withholding-file number ("מספר תיק ניכויים") is not an account number), `closing_balance` (number, optional), `total_deposits` (number, optional; zero is a valid value); at least one of `closing_balance` and `total_deposits` must be read.
- Mortgage balance: `loan_number` (text, optional), `principal_balance` (number, required; the 31.12 row of the tax year).
- Vehicle: `license_plate` (text, optional, digits only, 7 or 8 digits), `manufacturer` (text, optional), `model` (text, optional), `production_year` (year, optional), `purchase_cost` (number, optional); at least one of `license_plate` and `purchase_cost` must be read, because a vehicle item may be the licence or the purchase document.
- Contents insurance: `policy_number` (text, optional), `contents_sum` (number, required; the contents chapter's sum, not the building sum, a liability limit or the premium), `period_from` (date, required), `period_to` (date, required); the type also states that the period must cover the valuation date.
- Real estate: `property_address` (text, optional; the address as printed, or the block and parcel when no address is printed), `purchase_price` (number, optional; the total consideration the buyer pays, not a single instalment, not the tax), `price_currency` (text, optional, a three-letter currency code), `purchase_year` (year, optional; the year the contract was signed), `seller_kind` (text, optional, exactly `private` or `builder`; `private` when the seller is a person, `builder` when the seller is a construction company, a developer or any company). All five are optional because the type's papers differ: a tabu extract prints no price and no seller, an inheritance order prints no price. A purchase tax assessment reads its taxable purchase value into `purchase_price`; a signed cost declaration reads the client's written estimate into it.

The other catalog types (loan taken, loan given, business ownership, crypto, private investment, power-of-attorney account, prior declaration, other assets) SHALL declare no extra fields in this change.

#### Scenario: Contents policy is read into named fields
- **WHEN** a combined home policy whose contents chapter states 180,000 ILS and whose period is 2025-03-01 to 2026-02-28 is verified against the contents-insurance item
- **THEN** the answer has `contents_sum: 180000`, `period_from: "2025-03-01"`, `period_to: "2026-02-28"`, and the building sum is not in `contents_sum`

#### Scenario: Vehicle licence is read into named fields
- **WHEN** a valid vehicle licence for plate 12-345-67, maker Toyota, model Corolla, first on the road in 2019, is verified against a vehicle item
- **THEN** the answer has `license_plate: "1234567"`, `manufacturer` and `model` as printed, `production_year: 2019`, `purchase_cost: null`, and `valid_until` as the licence's "valid until" date

#### Scenario: Pension report that prints no member number
- **WHEN** a pension fund annual report with its capital-declaration certificate, which prints the member's name and id, the fund name, the year-end balance, the cumulative deposits and the employer's withholding-file number but no member or account number, is verified against a pension item
- **THEN** the answer has `account_number: null`, `type_fields` passes, its observed value lists "מספר חשבון: לא נמצא" beside the fund name and the two amounts, and the document is approved when every other check passes

#### Scenario: Bank certificate without an account number still fails
- **WHEN** a bank balance certificate is verified and the model returns `account_number: null`
- **THEN** `type_fields` fails with a note naming "מספר חשבון", and the document is not approved

#### Scenario: Purchase contract is read into named fields
- **WHEN** the 2001 purchase contract for Dinovitz 47, between two private sellers and the client and the spouse, stating a consideration of 320,000 USD, is verified against the item "חוזה רכישה — דינוביץ 47"
- **THEN** the answer has `purchase_price: 320000`, `price_currency: "USD"`, `purchase_year: 2001`, `seller_kind: "private"`, `property_address` as printed, `type_fields` passes, and the document is approved when every other check passes

#### Scenario: Tabu extract has no price
- **WHEN** a tabu extract for the same parcel is verified against the item "נסח טאבו — דינוביץ 47"
- **THEN** the answer has `purchase_price: null`, `price_currency: null`, `seller_kind: null`, `property_address` as the block and parcel or the printed address, and `type_fields` passes

#### Scenario: Seller kind outside the closed list
- **WHEN** the model returns `seller_kind: "company"` for a contract
- **THEN** `type_fields` fails with a note naming the seller field, and the document is not approved

#### Scenario: Overdrawn bank account is approved
- **WHEN** a Mizrahi balance certificate for the client's account is verified and the model returns `current_account_balance: -13685.83`, the account number and the 31.12 as-of date
- **THEN** `type_fields` passes with the observed value listing the overdraft with its minus sign, no check of the row fails on the sign, and the document is approved when every other check passes

#### Scenario: Loan certificate is read into named fields
- **WHEN** a credit-company certificate stating a balance owed of 24,310 ILS at 31.12 of the tax year is verified against a loan-taken item
- **THEN** the answer has `outstanding_balance: 24310`, `lender_name` as printed, and `type_fields` passes

#### Scenario: Crypto statement is read into named fields
- **WHEN** an exchange statement valuing the holdings at 3,120.55 USD at 31.12 of the tax year is verified against a crypto item
- **THEN** the answer has `market_value: 3120.55` and `value_currency: "USD"`, and `type_fields` passes

#### Scenario: Loan-only bank account without a checking balance is approved
- **WHEN** a Bank Hapoalim short annual report for an account that was opened only for a housing loan is verified against the item "אישור יתרות בנק הפועלים ליום 31.12.2025", and the model returns `account_number: "703 - 204418"`, `current_account_balance: null`, `deposits_balance: 0`, the 31.12 as-of date, and the client as one of two owners
- **THEN** `type_fields` passes, its observed value lists "יתרת עו"ש ליום 31.12: לא נמצא" beside the account number and the deposits balance, and the document is approved when every other check passes

#### Scenario: Bank document that prints no balance at all
- **WHEN** a bank document is verified and the model returns the account number, `current_account_balance: null` and `deposits_balance: null`
- **THEN** `type_fields` passes, and the document is approved or rejected by the other checks of the type (legibility, expected type, owner identity, as-of date)

#### Scenario: The model is told when to leave the checking balance empty
- **WHEN** a file is verified against a bank balance item
- **THEN** the instruction line for `current_account_balance` tells the model to return null when the document prints no checking balance, and not to put a loan balance, a deposits balance or a total of the account in this field

### Requirement: Required fields are checked by code
Each document type's definition SHALL carry its own verification: the ordered list of checks the code runs over the model's answer for that type. The checks available to a type SHALL be legibility, expected type, the owner identity checks, as-of date, not expired, `type_fields` and `period_covers_valuation_date`, with the same keys, observed values, expected values and notes as today, so the trace and the stored records keep their shape; there SHALL be no shared check over a generic list of amounts. For a type with extra fields, the verification SHALL include `type_fields`, which fails when a required field is null, when a field of a named "at least one" group is null for every member, or when a read value is malformed: a date not in the form YYYY-MM-DD, a year outside 1950 to the tax year plus one, a number that is not finite, a number below the lower bound its field declares, or a text that does not match its pattern. The check's observed value SHALL list every extra field by its Hebrew label with the value read (or "לא נמצא" when null). Its note SHALL name the missing or malformed field by label, and for a number below its bound SHALL say so with the value read (for example "השדה "יתרת פיקדונות וחסכונות" שלילי (-5)"). For a type whose period must cover the valuation date, the verification SHALL include `period_covers_valuation_date`, which runs when both period dates are well formed and fails unless 31.12 of the tax year lies inside the period, inclusive. A field that is not required and is null SHALL NOT fail any check.

#### Scenario: Licence without a readable plate
- **WHEN** a vehicle licence is verified and the model returns `license_plate: null` and `purchase_cost: null`
- **THEN** `type_fields` fails with a note naming the plate number, and the document is not approved

#### Scenario: Policy that ended before the valuation date
- **WHEN** a contents policy for 2025-01-01 to 2025-11-30 is verified for tax year 2025
- **THEN** `period_covers_valuation_date` fails with observed "2025-01-01 – 2025-11-30" and expected "2025-12-31", and the document is not approved

#### Scenario: Study fund certificate with deposits only
- **WHEN** a study fund tax certificate that states total deposits of 0 ILS and no closing balance is verified
- **THEN** `type_fields` passes (`total_deposits: 0` satisfies the group), and the observed value lists the fund name, the account number, "לא נמצא" for the closing balance and 0 for the deposits

#### Scenario: Negative deposits balance fails the bank certificate
- **WHEN** a bank balance certificate is verified and the model returns `current_account_balance: 12340` and `deposits_balance: -5`
- **THEN** `type_fields` fails with a note naming "יתרת פיקדונות וחסכונות" as negative with the value -5, and the document is not approved

#### Scenario: Zero contents sum fails the policy
- **WHEN** a contents policy is verified and the model returns `contents_sum: 0` with both period dates read
- **THEN** `type_fields` fails with a note naming "סכום ביטוח התכולה" as not above zero, and the document is not approved

#### Scenario: Bank balance runs its own list of checks
- **WHEN** a bank balance certificate is verified
- **THEN** the `verify_extraction` row lists, in this order, `legible`, `expected_type`, the owner identity checks, `as_of_date` and `type_fields`, and no `amounts`, `not_expired` or `period_covers_valuation_date` entry

#### Scenario: Loan taken runs its own list of checks
- **WHEN** a loan certificate is verified against a loan-taken item
- **THEN** the row lists `legible`, `expected_type`, the owner identity checks, `as_of_date` and `type_fields`, and `type_fields` fails when `outstanding_balance` is null

#### Scenario: Stored evals keep their verdicts
- **WHEN** the extraction eval cases are re-judged from their stored model answers after this change
- **THEN** every case reaches the same verdict as the last run before this change, except that no case fails or expects an `amounts` key and the cases that expected a generic amount now expect the type's named money field with the same value

### Requirement: Typed values are stored and shown by name
The whole extraction answer, including the extra fields, SHALL be stored with the document's verification record as today. The `verify_extraction` step detail SHALL carry the extra fields as a list of label and value, so the step modal shows each value under its Hebrew label without opening the raw JSON. Verification records written before this change SHALL NOT be rewritten.

#### Scenario: Step modal shows the typed values
- **WHEN** an admin opens the `verify_extraction` step of a verified bank balance
- **THEN** the modal lists the account number, the current-account balance and the deposits balance by their Hebrew labels, beside the checks list

### Requirement: The extraction prompt names the expected paper
When a file is verified against a checklist item that carries a paper (the `document-papers` capability), the extraction prompt SHALL name the expected paper by its Hebrew name beside the item's name and description, and SHALL carry the paper's anatomy hint when the paper declares one, so that the model's "is this the expected document" answer judges the paper and not only the type. The `expected_type` check of `verify_extraction` SHALL keep its observed and expected values as today. An item without a paper SHALL be verified with the prompt as before this change.

#### Scenario: Registry extract verified against the contract item
- **WHEN** a land registry extract is verified against the item "חוזה רכישה — דינוביץ 47" (paper `purchase_contract`)
- **THEN** the prompt names the expected paper "חוזה רכישה", the model answers that the file is not the expected document, and `expected_type` fails with observed "נסח טאבו"

#### Scenario: Contract verified against the contract item
- **WHEN** a purchase contract is verified against that item
- **THEN** `expected_type` passes

#### Scenario: Item without a paper
- **WHEN** a bank balance letter is verified against a bank balance item
- **THEN** the prompt the model receives is the same as before this change

### Requirement: The extraction lists every party of the document with its role
The extraction answer SHALL carry `parties`: a list of up to ten people the document names, one entry per person. Each entry SHALL carry the person's name exactly as printed beside that person, the person's national id as printed beside that person (digits only) or none when no id is printed for that person, and one role from a closed list: `owner` — the person who holds the asset or owes the liability the document proves (the buyer in a purchase contract, the account holder, the fund member, the insured, the borrower, the heir, the registered owner); `counterparty` — the other side of the document (the seller, the lending bank, the builder, the giver of a gift); `other` — anyone else named (witness, lawyer, guarantor, agent). The prompt SHALL instruct the model to keep each id next to the one name it is printed beside, never to join several names into one entry, never to put a counterparty's id on an owner, and to leave the id empty when the pairing is not readable. A business named as a party SHALL be listed with its name, no id and the role the document gives it. The list SHALL be empty when the document names nobody.

#### Scenario: Four-party purchase contract
- **WHEN** a purchase contract naming the sellers "מקמל קתי פנינה" and "מקמל חזי" with their ids and the buyers "תמיר מיכל" and "תמיר ניב" with their ids is verified
- **THEN** `parties` holds four entries, the two buyers with role `owner` and the two sellers with role `counterparty`, each with the id printed beside their own name

#### Scenario: Joint bank account
- **WHEN** a bank balance certificate for an account held by "תמיר ניב" and "תמיר מיכל", printing both ids, is verified
- **THEN** `parties` holds two entries, both with role `owner`, each with their own id

#### Scenario: One member, one id
- **WHEN** a pension report printing one member "תמיר מיכל" and her id is verified
- **THEN** `parties` holds one entry with role `owner`, her name and her id

#### Scenario: Names printed, ids not paired
- **WHEN** a contract prints the buyers' names on page one and a list of ids on the signature page that cannot be matched to a name
- **THEN** each owner entry carries the name and no id

### Requirement: The stages page lists every type's extraction prompt and schema
The admin LLM-stages page SHALL show the extraction stage with one prompt variant per document type, named by the type key, each with its own answer schema, plus the generic variant for ad-hoc rows. The schema shown under a variant SHALL be the one the model receives for a file of that type.

#### Scenario: Bank balance variant
- **WHEN** an admin opens the extraction stage on the LLM-stages page and expands the `bank_balance` variant
- **THEN** the page shows that type's full prompt text and a schema that lists `account_number`, `current_account_balance` and `deposits_balance` beside the common fields

#### Scenario: Type without extra fields
- **WHEN** the admin expands the `prior_declaration` variant
- **THEN** the schema shows only the common fields

### Requirement: A debt balance may be read from an amortization schedule
For the client's two debt types — mortgage balance (`mortgage_balance`) and loan taken (`loan_taken`) — an amortization schedule (לוח סילוקין) or a payment schedule issued by the lender SHALL be an accepted document, beside the year-end balance letter, when the balance owed at 31.12 of the tax year can be deduced from it. A schedule deduces that balance when it lists the payments with their dates and the balance that remains after each payment, and it covers 31.12 of the tax year: the balance at 31.12 SHALL be the balance remaining after the last payment dated on or before 31.12 of the tax year (equivalently, the balance before the first payment dated after it). A schedule printed at the loan's start that projects the future payments SHALL count the same way. When the balance is deduced this way, the extraction SHALL report it in the type's balance field (`principal_balance` for a mortgage, `outstanding_balance` for a loan), SHALL report 31.12 of the tax year as the as-of date, SHALL report the document as the expected type, and SHALL say in the document's actual kind that it is a schedule. A schedule whose last payment on or before 31.12 of the tax year brings the balance to zero SHALL yield a balance of zero.

A schedule that does not cover 31.12 of the tax year — every payment dated after it, or the listing cut off before it with a balance still owed — SHALL NOT yield a balance: the extraction SHALL report no balance and no as-of date, so the existing `as_of_date` and `type_fields` checks reject the document with their existing notes. A monthly payment report or a bank statement that shows payments without the remaining balance SHALL NOT count as a schedule.

The description of both types, as the file classifier, the planner and the client-facing wording see it, SHALL name the schedule as an accepted form, and SHALL NOT say that a schedule is unacceptable. The `loan_given` type (money others owe the client) and every other type SHALL be unchanged by this requirement, and no new field or check SHALL be added for it.

#### Scenario: Mortgage schedule covering the valuation date
- **WHEN** a bank's mortgage amortization schedule for tax year 2025 lists monthly payments on the 10th of each month with the balance after each, the 10.12.2025 row leaving 412,300 ILS and the 10.01.2026 row leaving 410,900 ILS, and it is verified against a mortgage item
- **THEN** the answer has `is_expected_type: true`, `principal_balance: 412300`, `as_of_date: "2025-12-31"`, the actual kind names a schedule, and the document is approved when every other check passes

#### Scenario: Loan schedule covering the valuation date
- **WHEN** a credit company's repayment schedule lists the balance after each monthly payment of a loan, the last payment of 2025 leaving 18,640 ILS, and it is verified against a loan-taken item
- **THEN** the answer has `is_expected_type: true`, `outstanding_balance: 18640`, `lender_name` as printed, `as_of_date: "2025-12-31"`, and `type_fields` passes

#### Scenario: Schedule that does not reach the valuation date
- **WHEN** a schedule whose payments end on 10.06.2025 with 50,000 ILS still owed (the rest of the schedule is not in the file) is verified against a loan-taken item for tax year 2025
- **THEN** the answer has `outstanding_balance: null` and `as_of_date: null`, and the `as_of_date` and `type_fields` checks fail, so the document is not approved

#### Scenario: Schedule of a loan taken after the valuation date
- **WHEN** a schedule whose first payment is dated 15.02.2026 is verified against a loan-taken item for tax year 2025
- **THEN** the answer has `outstanding_balance: null` and `as_of_date: null`, and the document is not approved

#### Scenario: Loan repaid before the year end
- **WHEN** a schedule's last payment, dated 10.09.2025, leaves a balance of 0 and it is verified against a loan-taken item for tax year 2025
- **THEN** the answer has `outstanding_balance: 0` and `as_of_date: "2025-12-31"`, and `type_fields` passes

#### Scenario: The classifier recognises a schedule
- **WHEN** the client sends a mortgage amortization schedule and the list holds a pending mortgage item of the same bank
- **THEN** the file classifier reports the document type `mortgage_balance` and matches the item, and the planner sees the file as a candidate for that item

#### Scenario: Payment report without balances
- **WHEN** the client sends a monthly report that lists the payments charged for a loan but no remaining balance
- **THEN** the extraction reports `is_expected_type: false` and no balance, and the document is not approved

### Requirement: A vehicle licence is helpful, not required
The vehicle licence SHALL be a helpful paper, not a required one, and the vehicle type SHALL run no validity check: a vehicle licence SHALL be accepted whatever its "valid until" date — valid today, expired after 31.12 of the tax year, or expired years before it — and the verification date SHALL play no part. The "valid until" date SHALL still be read into `valid_until` for the record. The type's description, its analysis hint, its extraction prompt, the planner's vehicle instructions and the questionnaire intake rule SHALL NOT state any validity condition on the licence and SHALL NOT call the licence or the purchase document mandatory; the licence item SHALL be named "העתק רישיון רכב — [the vehicle]" without "בתוקף". A client who sends an expired licence SHALL NOT be asked for a newer one. What the agent does when the client cannot send the licence or the purchase document is the `vehicle-declaration` capability.

#### Scenario: Licence expired long before the valuation date
- **WHEN** a client of the 2025 declaration sends a vehicle licence that reads "valid until" 22.04.2022
- **THEN** the file passes verification, is tied to the licence item, the `verify_extraction` row carries no `not_expired` check, and the agent does not ask for a licence that was valid on 31.12.2025

#### Scenario: Licence expired between the valuation date and the verification
- **WHEN** a client of the 2025 declaration sends, in May 2026, a vehicle licence that reads "valid until" 20.03.2026
- **THEN** the file passes verification and is tied to the licence item, and the agent does not ask for a renewed licence

#### Scenario: Agent wording about the licence
- **WHEN** the agent asks the client for a vehicle licence
- **THEN** it presents the licence as helpful, does not call it mandatory, and does not state any validity condition on it

### Requirement: A savings document must carry the tax certificate
A file verified against a pension/provident item (`pension_provident`), a study fund item (`study_fund`) or a life-insurance savings item (`life_insurance_savings`) SHALL be approved only when the document itself prints the tax certificate for the capital declaration: a heading or section title that holds both the words "אישור מס" and the words "הצהרת הון" (the usual wording is "אישור מס להצהרת הון"; a fund that prints "אישור מס והצהרת הון" counts the same). The extraction SHALL quote that heading, exactly as printed, in `tax_certificate_title`, and SHALL return null when the document prints no such heading. The model SHALL NOT fill the field from the file name, from the checklist item's name or from its own description of the document. The code SHALL decide: `type_fields` fails when the field is null or when the quoted text does not hold both word groups, with the note "המסמך אינו כולל את "אישור מס להצהרת הון"". The year-end balance page of an annual report SHALL NOT be an accepted form by itself: an annual report (short or full) is approved only when the certificate is inside the same file, in which case the balance and the deposits are read as before. The "at least one of `closing_balance` and `total_deposits`" rule SHALL stay.

The description of the three types, as the file classifier, the planner and the client-facing wording see it, SHALL ask for the fund's shortened annual report ("דוח שנתי מקוצר") of the tax year that holds a section titled "אישור מס להצהרת הון". It SHALL say that this title is usually a section inside the shortened annual report and not a file with that name. It SHALL say that some funds issue the certificate as a document of its own and that this form is accepted too. It SHALL say that the detailed annual report ("דוח שנתי מפורט") usually does not hold the section. It SHALL keep the sentence that an annual report without the certificate is not enough.

When the agent asks a client for a document of these three types, it SHALL ask for the shortened annual report and SHALL name the section the report must hold. The agent SHALL NOT present "אישור מס להצהרת הון" as a file the client finds under that name as the only form. The agent SHALL NOT tell the client that the detailed annual report is enough or is expected to hold the certificate.

When a client says the fund's site has no document named "אישור מס להצהרת הון", or offers the detailed annual report in its place, the agent SHALL answer in its own reply: it SHALL explain that the certificate is usually a section of the shortened annual report, and SHALL ask for that report. The agent SHALL NOT send this to the team as a question. A team question on this subject stays allowed only after the client reports that the shortened annual report has no such section and the site issues no separate certificate.

When a client sends a report without the certificate, the agent SHALL tell the client that the file lacks the "אישור מס להצהרת הון". After a detailed (full) report the agent SHALL ask for the shortened annual report. After a shortened report the agent SHALL ask the client to check whether the fund's site issues the certificate as a separate document. The agent SHALL NOT present any annual report without the certificate as acceptable for any of these three types. Documents approved before this change SHALL NOT be re-judged.

#### Scenario: Annual report without the certificate
- **WHEN** a pension fund's short annual report for 2025 that prints the member, the fund and the balance at 31.12.2025, and no "אישור מס להצהרת הון" heading anywhere, is verified against a pension item
- **THEN** the answer has `tax_certificate_title: null`, `type_fields` fails with the note that the document lacks the "אישור מס להצהרת הון", the document is not approved and the item stays open

#### Scenario: Annual report with the certificate as its last page
- **WHEN** a study fund's short annual report whose last page is headed "אישור מס להצהרת הון" is verified against a study fund item
- **THEN** the answer has `tax_certificate_title: "אישור מס להצהרת הון"`, `type_fields` passes, and the document is approved when every other check passes

#### Scenario: Certificate alone
- **WHEN** a one-page certificate headed "אישור מס להצהרת הון" that states cumulative deposits of 41,250 ILS up to 31.12.2025 is verified against a study fund item
- **THEN** `type_fields` passes with `total_deposits: 41250` and the quoted heading in its observed value

#### Scenario: Heading with a different joining letter
- **WHEN** a fund's document is headed "אישור מס והצהרת הון"
- **THEN** the quoted heading holds both word groups and `type_fields` does not fail on the certificate field

#### Scenario: A tax certificate that is not for the capital declaration
- **WHEN** a document is headed only "אישור מס שנתי" (a yearly tax certificate for deposits) and prints no "הצהרת הון" heading
- **THEN** `type_fields` fails with the same note, and the document is not approved

#### Scenario: The agent asks for a study fund document
- **WHEN** the client's list has a pending study fund item at a fund with no website download, and the agent asks for it for the first time
- **THEN** the agent's message asks for the fund's shortened annual report for the tax year, says the report must hold a section titled "אישור מס להצהרת הון", and does not tell the client to look for a document with that name as the only form

#### Scenario: The client finds no document with that name on the site
- **WHEN** the client writes "אין באתר של גלובלנט - "אישור מס להצהרת הון", יש "דוח שנתי מפורט" ... זה עוזר?" about a pending study fund item
- **THEN** the agent's reply says the certificate is usually a section inside the shortened annual report, says the detailed report usually does not hold it, asks the client to look for the shortened annual report on the site and send it, and the run asks the team no question

#### Scenario: The agent's reply after a rejected report
- **WHEN** the client's detailed (full) annual report of a pension fund was rejected because it lacks the certificate
- **THEN** the agent's next message says the report does not include the "אישור מס להצהרת הון" and asks for the fund's shortened annual report, and does not say that any report without the certificate is enough

#### Scenario: The agent's reply after a rejected shortened report
- **WHEN** the client's shortened annual report of a pension fund was rejected because it lacks the certificate
- **THEN** the agent's next message says the report does not include the "אישור מס להצהרת הון" and asks the client to check whether the fund's site issues that certificate as a separate document, and does not say the report is enough

#### Scenario: Neither form exists on the site
- **WHEN** the client's shortened annual report was rejected for lacking the certificate, and the client then writes that the site offers no separate certificate either
- **THEN** the agent may ask the team how to go on, and the question says that the shortened annual report of that fund holds no "אישור מס להצהרת הון" section and that the site issues no separate certificate

#### Scenario: Life-insurance savings policy
- **WHEN** an insurance company's short annual report with a year-end balance and no certificate heading is verified against a life-insurance savings item
- **THEN** the answer has `tax_certificate_title: null`, `type_fields` fails with the note that the document lacks the "אישור מס להצהרת הון", and the document is not approved

#### Scenario: Item approved before this change
- **WHEN** a pension item was approved from a balance-only annual report before this change
- **THEN** it stays approved until someone reopens it by hand; nothing is rewritten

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
