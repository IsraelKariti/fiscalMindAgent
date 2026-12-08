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
An annual report conversation SHALL follow the same lifecycle rules as a capital declaration conversation: the first contact goes out as the type's intro template; the first delivered message sets the due date from the instance's collection window; the agent paces reminders toward the due date and stops when the window ends; the client receives the handoff notice on the next business morning; a tap on the decline button or a refusal in words pauses the client, acknowledges it once and emails the accountant; pause, resume, send now, retry and admin review of drafts behave the same; a deleted or test client is treated the same. Every fixed text the client or the office receives (closing message, decline acknowledgement, accountant emails, team question email) SHALL name the annual report for the client's tax year, never the capital declaration.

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

### Requirement: The type runs on placeholder instructions and a placeholder document list
Until the real instructions are supplied, the annual report agent SHALL run on a short placeholder prompt and a placeholder list of seven document types (Form 106, rental contract, Form 867, pension / provident fund annual report with tax certificate, study fund annual report with tax certificate, donation receipts, and a catch-all "other documents"). The placeholder prompt SHALL state the agent's role (collect the documents for the annual report of the tax year over WhatsApp), the hard limit (no tax advice; ask the team), and the working order (ask the intake questions, settle the document list from the answers, collect the documents). Every new client SHALL start with one unresolved list item per document type. The admin LLM stages page SHALL show the planner's prompt and tools of each agent type separately.

#### Scenario: Seeded list
- **WHEN** an annual report client is enrolled
- **THEN** its documents tab shows seven items in the "being clarified" group

#### Scenario: Stages page
- **WHEN** an admin opens the LLM stages page
- **THEN** the planner stage shows one prompt variant and tool list for the capital declaration and one for the annual report

### Requirement: Each agent type has its own fixed planner tool list
The planner of the annual report type SHALL be offered the same tools in the same order on every request: `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`, `ask_team`, `mark_collected`, `tie_file`, `set_required`, `add_instance`, `retire_document`, `set_company`, `document_fetch`, `record_answer`. It SHALL NOT be offered `state_cost` or `state_vehicle`, and a call to one of them SHALL be rejected as an unknown tool. The capital declaration planner's tool list, tool definitions and system prompt SHALL be unchanged by this change, and it SHALL NOT be offered `record_answer`.

#### Scenario: Annual report request
- **WHEN** the planner runs for an annual report client
- **THEN** the request offers exactly the fourteen tools above, in that order

#### Scenario: Capital declaration request unchanged
- **WHEN** the planner runs for a capital declaration client after this change
- **THEN** the offered tools and the system prompt are identical, character for character, to those before the change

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
