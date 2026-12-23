## MODIFIED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show four tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים"), a "documents" tab ("מסמכים") and a "models" tab ("מודלים"). A tab that another capability adds for some agent types (the WhatsApp forms tab) SHALL come after these four. The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The documents tab SHALL hold one card per document type (see "The screen has a documents tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab, `#/agents/<agentType>/documents` opens the documents tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all of them.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the tabs are "פרומפט", "משתנים", "מסמכים" and "מודלים", in this order

#### Scenario: Agent type with a forms tab
- **WHEN** the screen of the annual report agent type opens
- **THEN** the first four tabs are "פרומפט", "משתנים", "מסמכים" and "מודלים", and the forms tab comes after them

#### Scenario: Open the variables tab
- **WHEN** the admin clicks the variables tab on the screen of the declaration of capital agent
- **THEN** the variable cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/variables`

#### Scenario: Refresh on the variables tab
- **WHEN** the admin refreshes the browser on `#/agents/declaration_of_capital/variables`
- **THEN** the screen of the declaration of capital agent opens again on the variables tab

#### Scenario: Prompt tab starts with the tools
- **WHEN** the admin opens the prompt tab of an agent type
- **THEN** no list of variables is shown on it, and the first group is the tools

#### Scenario: Open the documents tab
- **WHEN** the admin clicks the documents tab on the screen of the declaration of capital agent
- **THEN** the document type cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/documents`

#### Scenario: Refresh on the documents tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/documents`
- **THEN** the screen of the annual report agent opens again on the documents tab

#### Scenario: Open the models tab
- **WHEN** the admin clicks the models tab on the screen of the annual report agent
- **THEN** the model pickers of the annual report agent are shown, the prompt blocks are not, and the address is `#/agents/annual_report_assistant/models`

#### Scenario: Refresh on the models tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/models`
- **THEN** the screen of the annual report agent opens again on the models tab

#### Scenario: Header on both tabs
- **WHEN** the admin switches between the tabs
- **THEN** the header of the agent type (name, id, description) stays in place

## ADDED Requirements

### Requirement: The screen has a documents tab
The screen SHALL have a tab named "מסמכים" that shows what the models are told about each document type of the agent type. The tab SHALL show one card per document type of the agent type's catalog, in the order of the catalog, each card visually separate from the next one. After the cards of the catalog the tab SHALL show one more card: the shared instructions (see "The shared instructions are one card"). The cards SHALL NOT be numbered. A document type of another agent type SHALL NOT be shown.

Every card SHALL have the same build as a block card of the prompt tab: a top that shows the Hebrew name of the document type and, beside it, its key as the code and the database write it (for example `mortgage_balance`), and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

Under its opening note the tab SHALL explain, once, every `{{name}}` variable that the texts of this tab use (the instructions and the catalog texts): the variable as the text writes it, highlighted the same way as in the text, and its meaning in Hebrew. A variable no text of this tab uses SHALL NOT be listed.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a document type or one of its texts. The data of the tab SHALL be served to admins only. A request for the document types of an agent type the platform does not know SHALL be answered as not found.

The tab SHALL take its content from the same catalog and the same instruction texts the code uses when it checks a file, so a change of a text is on the tab with no separate edit of the screen.

#### Scenario: One card per type
- **WHEN** the admin opens the documents tab of the declaration of capital agent type
- **THEN** the tab shows one closed card for each document type of the capital declaration catalog, in catalog order, the card of the mortgage type shows "משכנתא" and `mortgage_balance`, and no card shows a number

#### Scenario: Other agent type
- **WHEN** the admin opens the documents tab of the annual report agent type
- **THEN** the cards are the document types of the annual report catalog, and no card of a capital declaration type is shown

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of the mortgage type
- **THEN** that card shows its body, and the other cards stay closed

#### Scenario: Variables are explained once
- **WHEN** the admin opens the documents tab of the declaration of capital agent type
- **THEN** the top of the tab lists `{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}` and `{{tax_year}}`, each with its meaning in Hebrew

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the document types of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the document types of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the documents tab
- **THEN** nothing on the card can be changed

### Requirement: A document type card shows every text of the type
The open body of a document type card SHALL show, in this order, each under a Hebrew label:

- the name of the list item of this type and the description of the type, as the catalog writes them, with a variable shown highlighted and not filled;
- the guidance for recognising a file of this type, when the catalog has one for the type;
- the papers of the type, when the type has papers: one row per paper, in catalog order, with the name of the paper, its key, and its own guidance when it has one;
- the instructions of the file check: the full system instructions the `file_content_extraction` call sends for this type, as the code writes them, with the variables highlighted and no value in their place, and a copy control that copies that text only;
- the fields the type reads beside the common ones: one row per field, in the order of the answer, with its Hebrew label, its key, its kind (text, number, date or year, said in Hebrew), whether a missing value fails the check, and the lowest allowed value when the field has one.

A part the type does not have (no recognition guidance, no papers, no fields of its own) SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for it. The rows of papers and of fields SHALL use the same row style as the section rows of the prompt tab.

The instructions SHALL be shown whole. The screen SHALL NOT shorten, summarise or reorder them.

#### Scenario: Mortgage card
- **WHEN** the admin opens the card of the mortgage type on the declaration of capital screen
- **THEN** the card shows the item name with `{{tax_year}}` highlighted, the description, the recognition guidance, the full instructions of the file check with `{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}` and `{{tax_year}}` highlighted, and two field rows: "מספר הלוואה/תיק" (`loan_number`, text, not required) and "יתרת קרן ליום 31.12" (`principal_balance`, number, required, lowest value 0)

#### Scenario: The text is the text the code sends
- **WHEN** the instructions shown on the card of a type are filled with the name, the description, the paper and the tax year of a list item of that type
- **THEN** the result equals the system instructions the `file_content_extraction` call sends for that list item, character for character

#### Scenario: Type with papers
- **WHEN** the admin opens the card of the real estate type
- **THEN** the card lists its papers in catalog order, including "חוזה רכישה" (`purchase_contract`) and "נספח תשלומים" (`payments_appendix`), each with its own guidance

#### Scenario: Type with no papers
- **WHEN** the admin opens the card of the mortgage type
- **THEN** the card shows no papers area

#### Scenario: Copy the instructions
- **WHEN** the admin uses the copy control of the instructions on the mortgage card
- **THEN** the clipboard holds the instructions of the mortgage type only, with the variables as written

### Requirement: The shared instructions are one card
The tab SHALL show the shared instructions of the file check as one card, after the cards of the catalog, on every agent type: the instructions the `file_content_extraction` call sends for a list item with no catalog type and for a document type that has no instructions of its own. The card SHALL be named in Hebrew, SHALL show the key `generic`, and SHALL say in Hebrew when these instructions are used. Its open body SHALL show the full instructions the same way a document type card does, with a copy control.

The card of a document type that has no instructions of its own SHALL NOT show a copy of the shared instructions. In their place it SHALL say in Hebrew that the type uses the shared instructions and SHALL show a link that opens the shared instructions card. Such a card SHALL still show its catalog texts.

#### Scenario: Shared card on the capital declaration
- **WHEN** the admin scrolls to the end of the documents tab of the declaration of capital agent type
- **THEN** the last card is the shared instructions, with the key `generic`

#### Scenario: Annual report type
- **WHEN** the admin opens the card of an annual report document type (for example `ar_family_status`)
- **THEN** the card shows the item name, the description and the recognition guidance of that type, says that the type uses the shared instructions, and shows no instructions text of its own

#### Scenario: Link to the shared instructions
- **WHEN** the admin clicks the link to the shared instructions on the card of an annual report type
- **THEN** the address is `#/agents/annual_report_assistant/documents/generic` and the shared instructions card is open and in view

### Requirement: Every document type card has its own address
Every card of the documents tab SHALL have its own address: `#/agents/<agentType>/documents/<typeKey>`, where `<typeKey>` is the key of the document type, and `generic` for the shared instructions card. Opening the address SHALL show the documents tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a key that is not a document type of this agent type SHALL open the documents tab with every card closed and SHALL say that the document type was not found.

#### Scenario: Link to a document type
- **WHEN** the admin opens `#/agents/declaration_of_capital/documents/mortgage_balance`
- **THEN** the documents tab opens, the mortgage card is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the bank balance card on the declaration of capital screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/declaration_of_capital/documents/bank_balance`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a document type card
- **THEN** the same card is open and in view again

#### Scenario: Key of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/documents/mortgage_balance`
- **THEN** the documents tab of the annual report agent opens with every card closed, and a note says the document type was not found
