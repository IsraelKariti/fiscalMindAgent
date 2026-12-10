## REMOVED Requirements

### Requirement: The type runs on placeholder instructions and a placeholder document list
**Reason**: The placeholder prompt and the seven-type list are replaced by the real instructions and the real document list, taken from the research on Form 1301 (`docs/annual-report-documents.html`).
**Migration**: The seven type keys stay and keep their meaning. Clients enrolled before this change keep their seven items; new clients are seeded with the full list. See the three added requirements below.

## ADDED Requirements

### Requirement: The document list covers what the annual report of an individual needs
The annual report agent SHALL work from a list of twenty-six document types. Every new client SHALL start with one unresolved list item per type. The types are:

- kept from before: Form 106 (one per employer, per spouse), rental contract (one per property and contract), Form 867 (one per bank or investment house), pension / provident fund tax certificate (one per fund), study fund tax certificate (one per fund), donation receipts, other documents (catch-all);
- employment and retirement: pension payer's Form 106 (one per payer), equity compensation certificate from the trustee or employer, retirement papers (Form 161 and the assessing officer's approvals, one per employer left), fund withdrawal certificate (one per fund);
- National Insurance: yearly certificate of benefits received (one per spouse), yearly certificate of contributions paid (one per self-employed spouse);
- self-employed: business books or yearly profit-and-loss report, withholding tax certificates (Form 857, one per payer);
- capital and sales: foreign broker yearly report (one per broker), betterment tax assessment (one per sale), sale papers of a non-traded asset (one per sale), digital currency transactions report (one per exchange or wallet);
- abroad: foreign income and foreign tax papers (one per source);
- reliefs: life insurance or work disability insurance certificate (one per policy), credit point papers (one per entitlement), disability and care papers (one per case);
- other: company owner papers (dividend certificate, owner's account ledger), family status papers (identity card appendix, divorce agreement), bank account confirmation.

Each type SHALL say what the document is, who issues it and where the client finds it, and each yearly document SHALL name the client's tax year. Types whose document has known look-alikes SHALL tell the file-reading step which papers are not acceptable (a monthly payslip is not a Form 106; a full yearly fund report without the tax certificate is not a deposit certificate; monthly National Insurance receipts are not the yearly certificate). The stored type keys of the seven earlier types SHALL NOT change. The admin LLM stages page SHALL keep showing the planner's prompt and tools of each agent type separately.

#### Scenario: Seeded list
- **WHEN** an annual report client is enrolled after this change
- **THEN** its documents tab shows twenty-six items in the "being clarified" group

#### Scenario: Client enrolled before the change
- **WHEN** a client enrolled before this change is opened
- **THEN** its documents tab still shows its earlier items, each with the same type as before

#### Scenario: Look-alike is not matched
- **WHEN** the client sends a monthly payslip and the list holds a pending Form 106 item
- **THEN** the file is not matched to the Form 106 item and the agent asks for the yearly Form 106

#### Scenario: Stages page
- **WHEN** an admin opens the LLM stages page
- **THEN** the planner stage shows one prompt variant and tool list for the capital declaration and one for the annual report

### Requirement: The agent asks only for documents the client holds
The annual report agent SHALL ask the client only for source documents: papers an employer, a bank, a fund, an authority or another party issued, or records the client keeps. It SHALL NOT ask the client for a form the office prepares from those documents (the report itself and its appendices and declarations), SHALL NOT ask the client to choose a tax track, and SHALL NOT state or apply a money threshold. A fund deposit certificate SHALL be requested only for deposits the client made privately; deposits made through an employer SHALL NOT create a fund item. Rental expense receipts, mortgage interest certificates and purchase papers of a rented property SHALL be requested only after the tax advisor asks for them. Documents of the spouse SHALL be collected as separate items that carry the spouse's name.

#### Scenario: Employee with employer deposits only
- **WHEN** the client says all their pension and study fund deposits go through the employer
- **THEN** the pension / provident fund item and the study fund item are not required, and only Form 106 is requested for the employment

#### Scenario: Securities
- **WHEN** the client says they have a securities account at a bank
- **THEN** the agent asks for Form 867 from that bank and never asks the client for a capital gains appendix

#### Scenario: Rental track
- **WHEN** the client asks which rental tax track is better for them
- **THEN** the agent does not answer and does not ask the client to choose; it asks the team and collects the rental contract

#### Scenario: Spouse's employer
- **WHEN** the client says the spouse worked at one employer in the tax year
- **THEN** the list holds a pending Form 106 item named for the spouse and that employer

### Requirement: Rare cases go to the tax advisor
The annual report agent SHALL NOT ask every client about rare situations (kibbutz member, farm, trust, oil partnership units, research and development investment, electricity production facility, scientific research funding, a transaction with a related party abroad, reportable tax planning, a contractor's finished project, artists' and lecturers' fees, gambling and prize winnings, commemoration expenses, the reservists' aid fund). When the client mentions one, the agent SHALL ask the team what to collect, tell the client it is checking with the office, and add what the team names as an "other documents" item. A document the client mentions that belongs to no type SHALL likewise become an "other documents" item. The "other documents" item SHALL be settled as not required only after every question is answered and the client confirmed there is nothing more.

#### Scenario: Solar roof
- **WHEN** the client writes that they sell electricity from a solar roof
- **THEN** one team question is opened about it, the client is told the office is being consulted, and the other questions go on

#### Scenario: Team names a document
- **WHEN** the tax advisor answers that the yearly certificate from the electricity company is needed
- **THEN** the list gains an "other documents" item named for that certificate and the agent asks the client for it

### Requirement: Self-employed collection depends on who keeps the books
For a client or spouse with business or self-employment income, the agent SHALL ask who keeps the books. When the office keeps them, the business books item SHALL be settled as not required and the agent SHALL NOT ask for invoices, inventory, vehicle or fixed asset records. When another party keeps them, the agent SHALL ask for the yearly profit-and-loss report or the books of the tax year. In both cases the agent SHALL ask whether customers deducted tax at source (one withholding certificate per payer) and SHALL ask for the yearly National Insurance contributions certificate, and SHALL say that monthly receipts are not accepted.

#### Scenario: Office keeps the books
- **WHEN** the client says "אתם מנהלים לי את הנהלת החשבונות"
- **THEN** the business books item is not required, and the agent asks about tax deducted at source and for the National Insurance yearly certificate

#### Scenario: Outside bookkeeper
- **WHEN** the client says another bookkeeper keeps the books
- **THEN** the business books item is pending and the agent asks for the profit-and-loss report of the tax year

### Requirement: A Form 106 download also fills pension payer items
When the tax authority download brings Form 106 documents, a form issued by a payer of a pension SHALL fill the client's pension payer Form 106 item for that payer, under the same rules as an employer's form fills an employer item.

#### Scenario: Pension and salary in one download
- **WHEN** the client has one pending employer Form 106 item and one pending pension payer Form 106 item, agrees to the download, and the tax authority returns two forms
- **THEN** each form is tied to its own item and both items are verified
