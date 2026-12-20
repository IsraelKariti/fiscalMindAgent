# annual-report-agent Specification

## Purpose

The annual report agent type: a WhatsApp collector of the documents a client's annual tax report needs for one tax year. It defines how the type is enabled, how its clients are enrolled and started from a monday board without a prefilled form, and which parts of the collector lifecycle it shares with the capital declaration agent.

## Requirements

### Requirement: The platform registers an annual report agent type
The platform SHALL register the annual report agent again under its existing type id `annual_report_assistant`, with the Hebrew default name "דוח שנתי", beside `declaration_of_capital`. There SHALL be exactly one annual report agent type; no second id SHALL be introduced. An admin SHALL be able to enable it for an accountant from the admin panel in the same way as the capital declaration type, and an accountant MAY have both types enabled at once, each with its own client list, WhatsApp number and settings. No instance SHALL be switched on by the deploy itself: every instance of the type stays disabled until an admin enables it.

#### Scenario: Admin enables the type
- **WHEN** an admin opens the agent activation of an accountant
- **THEN** "דוח שנתי" is offered beside "הצהרת הון", and enabling it gives that accountant one instance of type `annual_report_assistant`

#### Scenario: Both types for one accountant
- **WHEN** an accountant has both types enabled
- **THEN** the workspace lists two agents, and a client added to one never appears in the other

#### Scenario: Nothing switches on by itself
- **WHEN** the change is deployed to a database that holds disabled annual report instances
- **THEN** every one of them is still disabled and no client of them is contacted

### Requirement: The agent starts fresh
The annual report agent SHALL start with no clients and no settings from its first version. Every client an annual report instance held before this change SHALL be deleted permanently, together with its messages, document list, received files, scheduled messages and questions; none of them SHALL be listed anywhere afterwards, including the admin's list of deleted clients. The cost records of those instances and clients (every recorded LLM call and every daily usage row) and every audit trail entry and conversation step that belongs to them SHALL be deleted permanently as well, so the admin usage, cost, version and audit pages show nothing from the first version. The board and sheet mappings of those instances SHALL be cleared. When an admin enables the agent for an accountant who had it before the retirement, the platform SHALL switch that accountant's existing instance on again instead of creating another one, so the accountant has exactly one annual report agent. A phone number or email of a deleted first-version client MAY be enrolled again as a brand-new client. Clients of the capital declaration agent SHALL NOT be touched.

#### Scenario: Accountant who had the first version
- **WHEN** an admin enables the annual report agent for an accountant whose first-version agent was switched off at the retirement
- **THEN** the workspace shows one annual report agent with an empty client list and no mapped board

#### Scenario: Nothing of the old clients remains
- **WHEN** an admin viewing as that accountant opens the deleted clients of the agent
- **THEN** the list is empty

#### Scenario: No cost or audit history of the first version
- **WHEN** an admin opens the usage page and the audit page after the deploy, with no date limit
- **THEN** no row names the annual report agent

#### Scenario: Capital declaration untouched
- **WHEN** the change is deployed
- **THEN** every capital declaration client, cost record and audit entry is exactly as before

#### Scenario: Accountant who never had it
- **WHEN** an admin enables the annual report agent for an accountant who never had it
- **THEN** a new instance is created with an empty client list

### Requirement: Annual report clients come from a monday board and are started by the kickoff
The annual report type SHALL be WhatsApp-only and manual-kickoff. Its board mapping SHALL offer the CRM link column, the year column, the file number column, the tax advisor column and the documents status column, and SHALL NOT offer a form link column. A kickoff webhook for a mapped board row SHALL follow the CRM link to read the client's phone, name and id number, read the tax year from the row, enroll the phone-keyed client when it is new, and start the first message under the same rules as the capital declaration type (startable-state checks, first-message approval, kickoff audit). The kickoff SHALL NOT read any form item and SHALL NOT log or treat a missing form link as a fault. A row without a parseable year, without a linked CRM item or without a usable phone SHALL NOT be started.

#### Scenario: Kickoff of a new row
- **WHEN** the kickoff webhook fires for a row whose CRM card has a phone and whose year cell is "2025"
- **THEN** a client is enrolled with tax year 2025, its document list is seeded, and its first message is drafted (held for approval when the instance's first-message approval is on)

#### Scenario: No form column in the mapping
- **WHEN** the accountant maps a board for an annual report agent
- **THEN** the mapping form shows no form link column

#### Scenario: Row without a year
- **WHEN** the kickoff webhook fires for a row whose year cell is empty
- **THEN** no client is started and the webhook still answers 200

### Requirement: A row without a tax advisor is not started
The annual report type SHALL apply the same kickoff gate as the capital declaration type: a row whose tax advisor column is unmapped, whose advisor cell is empty, or whose advisor has no readable email SHALL enroll the client but SHALL NOT draft a first message, and the client header SHALL show the same "no tax advisor on the board row" notice until a later kickoff resolves an advisor with an email.

#### Scenario: Empty advisor cell
- **WHEN** the kickoff fires for a row with an empty tax advisor cell
- **THEN** the client is enrolled, nothing is drafted, and the header shows the missing-advisor notice

### Requirement: The conversation follows the collector lifecycle
An annual report conversation SHALL follow the same lifecycle rules as a capital declaration conversation: the first contact goes out as the type's intro template, written by code; the first delivered message sets the due date from the instance's collection window; a silent client receives the fixed reminder, once a week, or a future reminder the agent created for a specific reason (capability `weekly-reminder`), and never a reminder written by the planner, and the agent stops when the window ends; the client receives the handoff notice on the next business morning; a tap on the decline button or a refusal in words pauses the client, acknowledges it once and emails the accountant; pause, resume, send now, retry and admin review of drafts behave the same; a deleted or test client is treated the same. Every fixed text the client or the office receives (closing message, decline acknowledgement, accountant emails, team question email) SHALL name the annual report for the client's tax year, never the capital declaration.

#### Scenario: Due date from the window
- **WHEN** the intro of an annual report client is delivered and the instance's collection window is 14 days
- **THEN** the client's due date is 14 days after the delivery

#### Scenario: Decline button
- **WHEN** the client taps the decline button of the intro
- **THEN** the client is paused as declined, one acknowledgement naming the tax advisor is sent, and the accountant receives the decline email, with no planner run

#### Scenario: Fixed text names the right work
- **WHEN** an annual report client declines for tax year 2025
- **THEN** the acknowledgement speaks of the documents for the annual report and contains no mention of a capital declaration

### Requirement: Files are received and verified with the generic checks
A file an annual report client sends SHALL go through the same intake as a capital declaration file: safety screening, splitting of a multi-document PDF, classification against the type's own document list, tying to a list item by the planner, and verification before approval. Verification of every annual report document SHALL use the generic checks only (the document is legible, it is the expected kind of document, and the person it names is the client or the spouse on file). A document of the wrong tax year SHALL NOT be matched to a list item.

#### Scenario: Matching file
- **WHEN** the client sends a legible Form 106 for the client's tax year in the client's name, and the list holds a pending Form 106 item
- **THEN** the file is tied to that item and the item becomes approved

#### Scenario: Wrong year
- **WHEN** the client sends a Form 106 of an earlier year
- **THEN** the file is not matched to the item and the agent asks for the right year

### Requirement: The agent escalates to the tax advisor
The annual report agent SHALL have the same team question mechanism as the capital declaration agent: it may ask the team one question at a time, the question is addressed to the client's tax advisor when matched and to the accountant otherwise, the addressee is emailed and reminded, the client's page has the questions tab, and closing a question wakes the agent.

#### Scenario: A tax question from the client
- **WHEN** an annual report client asks a tax question the agent's instructions do not cover
- **THEN** the agent tells the client it is checking with the office, one open question appears on the client's questions tab, and the tax advisor receives the question email

### Requirement: Each agent type has its own fixed planner tool list
The planner of the annual report type SHALL be offered the same tools in the same order on every request: the eighteen tools of the capability `annual-report-planner-tools`, with their names, order and parameters. It SHALL NOT be offered a tool for a cost or a vehicle stated in the chat, and a call to one SHALL be rejected as an unknown tool. The capital declaration planner's tool list, tool definitions and system prompt SHALL be unchanged by this change; it SHALL NOT be offered a tool that records an intake answer, nor the reminder tools. For the annual report type, the two message tools and the questionnaire tool SHALL have no send time. No tool that ends the run SHALL carry a parameter about reminders: the three reminder tools are calls of their own (capability `weekly-reminder`).

#### Scenario: Annual report request
- **WHEN** the planner runs for an annual report client
- **THEN** the request offers exactly the eighteen tools of `annual-report-planner-tools`, in that order

#### Scenario: Capital declaration request unchanged
- **WHEN** the planner runs for a capital declaration client after this change
- **THEN** the offered tools and the system prompt are identical, character for character, to those before the change

#### Scenario: No send time to choose
- **WHEN** the planner of the annual report type ends a run with a message
- **THEN** the call holds only the text or the template, and the reasoning: no send time and no reminder parameter

### Requirement: The agent downloads documents from websites
The annual report agent SHALL offer and run website downloads under the same rules as the capital declaration agent: a download is offered only for a list item that a supported site can supply, only with the client's consent, with the one-time code the client relays in the chat, and the downloaded files are delivered to the client and tied to their list items. The supported downloads SHALL be Form 106 from the tax authority (every employer's form of the tax year satisfies the client's Form 106 items) and the annual report with tax certificates from every fund site the platform supports, for the pension / provident fund and study fund items that name that company. A fund item that names no company SHALL be clarified with the client first, as for the capital declaration agent. A reply that carries a one-time code during a download SHALL be routed to the download without a planner run. A file a download adds to the list SHALL create a list item of the annual report's own document types, never of a capital declaration type. Every fixed text of a download (progress lines, delivery confirmation, delivery email) SHALL fit the annual report and SHALL NOT mention a capital declaration. The admin site-access settings (route per site) SHALL apply to both agent types.

#### Scenario: Form 106 from the tax authority
- **WHEN** an annual report client has a pending Form 106 item, the tax authority download is available for the client, and the client agrees
- **THEN** the agent starts the download, relays the one-time code the client sends, and after delivery the Form 106 item holds the downloaded forms

#### Scenario: Fund site
- **WHEN** the client's list holds a pending pension item that names a supported fund company and the client agrees to a download
- **THEN** the annual report with the tax certificate is downloaded from that company's site and tied to the item

#### Scenario: Fund item without a company
- **WHEN** the client says they deposited to a pension fund without naming the company
- **THEN** the agent asks which company manages it before any download is offered

#### Scenario: Site holds a fund the list does not
- **WHEN** a download from a site that takes every document finds a study fund the client's list does not hold
- **THEN** a study fund item of the annual report's document types is added to the list with the file, and the client is told

#### Scenario: Client refuses the download
- **WHEN** the client prefers to send the document themselves
- **THEN** no download starts and the agent asks the client for the document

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
The annual report agent SHALL NOT ask every client about rare situations (kibbutz member, farm, trust, oil partnership units, research and development investment, electricity production facility, scientific research funding, a transaction with a related party abroad, reportable tax planning, a contractor's finished project, artists' and lecturers' fees, commemoration expenses). When the client mentions one, also in the free text of a questionnaire answer, the agent SHALL ask the team what to collect, tell the client it is checking with the office, and add what the team names as an "other documents" item. A document the client mentions that belongs to no type SHALL likewise become an "other documents" item. The "other documents" item SHALL be settled as not required only after the questionnaire summary is approved and the client confirmed there is nothing more.

#### Scenario: Solar roof
- **WHEN** the client writes that they sell electricity from a solar roof
- **THEN** one team question is opened about it, the client is told the office is being consulted, and the other questions go on

#### Scenario: Prize in the other income answer
- **WHEN** the client answered the other income question with "זכיתי בפיס" and approved the summary
- **THEN** the agent asks the team what to collect for it, and goes on with the documents meanwhile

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
