## MODIFIED Requirements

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
