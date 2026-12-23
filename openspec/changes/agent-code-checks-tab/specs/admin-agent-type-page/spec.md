## ADDED Requirements

### Requirement: The screen has a code checks tab
The screen SHALL have a tab named "בדיקות קוד" that shows every code check of a model answer that this agent type runs: every rule that code applies to an answer of a model before anything uses it (see "Every code check of a model answer has an id and is listed once" in `code-gates`). The tab SHALL be shown on every agent type.

The tab SHALL show the checks in groups, one group per stage of this agent type whose answer is checked, in the order of the stages tab. A stage the agent type never runs SHALL have no group. Each group SHALL open with a header that shows the Hebrew name of the stage, the key of its code check (for example `validate_message`) and the number of its checks. The name of the stage SHALL be a link that opens the card of that stage on the stages tab. A click anywhere else on the header SHALL open and close the group, and the header SHALL show a sign that tells whether the group is open or closed. Every group SHALL be closed when the tab opens, except the group the address names and the group that holds the check the address names.

Inside a group the tab SHALL show one card per check, each card visually separate from the next one, in the order the code runs the checks. A check that applies to several tools SHALL have one card. A check that does not apply to this agent type SHALL NOT be shown. The cards SHALL NOT be numbered.

The group of the planner SHALL show a tool picker under a Hebrew label. The picker SHALL list "all tools" first and then every tool of this agent type that has at least one check, by its name as the request writes it, in the order of the tools on the prompt tab. "All tools" SHALL be chosen when the tab opens. When one tool is chosen, the group SHALL show only the checks that apply to that tool. The choice SHALL NOT be part of the address. When the address names a check, the picker SHALL be on "all tools".

A check of a text that came from the client and not from a model SHALL NOT be shown on the tab, and the opening note of the tab SHALL say so in Hebrew.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a check. The data of the tab SHALL be served to admins only. A request for the checks of an agent type the platform does not know SHALL be answered as not found. The tab SHALL take its content from the same list and the same files the checks run from (see "Every code check is its own file" in `code-gates`), so a new check or a changed check is on the tab with no separate edit of the screen.

#### Scenario: Groups of the declaration of capital
- **WHEN** the admin opens the code checks tab of the declaration of capital agent type
- **THEN** the tab shows six closed groups in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `file_splitting`, `file_classification`, `file_content_extraction`, each with the Hebrew name of its stage, the key of its code check and the number of its checks

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens the code checks tab of the annual report agent type
- **THEN** the tab shows five groups and no group of `questionnaire_schema_mapping`

#### Scenario: Open a group
- **WHEN** the admin clicks the header of the file splitting group
- **THEN** the group shows four cards, in this order: `document_count_within_cap`, `ranges_inside_file`, `ranges_ordered_no_overlap`, `all_pages_covered`, and the other groups stay closed

#### Scenario: Checks differ per agent type
- **WHEN** the admin opens the planner group on the annual report screen
- **THEN** the cards are the checks of the tools the annual report agent offers, the tool names are the names of the annual report agent (for example `set_managing_company_of_document`), and no card of a check about a stated cost or a vehicle is shown

#### Scenario: Pick one tool
- **WHEN** the admin chooses `set_company` in the tool picker of the planner group on the declaration of capital screen
- **THEN** the group shows only the checks that apply to `set_company`, among them `set_company_row_allows`, `set_company_in_quote` and the check of the evidence quote

#### Scenario: Check that several tools share
- **WHEN** the admin opens the planner group with "all tools" chosen
- **THEN** the check of the evidence quote has one card, and the card names every tool it applies to

#### Scenario: Link to the stage
- **WHEN** the admin clicks the name of the stage on the header of the file classification group on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/stages/file_classification` and that stage card is open and in view

#### Scenario: Client text checks are not shown
- **WHEN** the admin reads the code checks tab of any agent type
- **THEN** no card of a pattern of `injection_detection_regex` is shown, and the opening note says the tab holds only the checks of model answers

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the checks of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the checks of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the code checks tab
- **THEN** nothing on the card can be changed

### Requirement: A code check card shows what the check does
Every card of the code checks tab SHALL have the same build as a block card of the prompt tab: a top that shows the Hebrew name of the check, beside it its id as the code writes it (for example `set_company_in_quote`), and under them one line in Hebrew that says what the check checks; and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

The open body of a card SHALL show, in this order, each under a Hebrew label:

- for a check of the planner, the tools the check applies to, each by its name as the request of this agent type writes it;
- what happens when the check fails, in Hebrew: the tool call is refused and the model is told why and may call again; that part of the answer is dropped and the rest is used; the file is not accepted for the item; the answer is not used; or the check is reported for information and never fails;
- who reads the failure text, in Hebrew: the model of the planner (as the result of its tool call) and the conversation trace; the planner, which tells the client (a check of the file check); or the conversation trace only. A check that never fails SHALL NOT show this part;
- the name under which the check is listed in the conversation trace, when it differs from the id of the check (a rule of the planner that the trace lists under `business_rules`). A check the trace lists under no name SHALL NOT show this part;
- the code of the check: the text of the check's file as it is written, with its comments, shown left to right in a fixed-width font, with a copy control that copies that text only, and the path of the file beside it.

A part a check does not have SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for it.

The code SHALL be shown whole. The screen SHALL NOT shorten, translate or reword it. The failure text of the check is part of that code: a value the code fills in is shown as the code names it and is not filled.

#### Scenario: The check of the example
- **WHEN** the admin opens the card of `set_company_in_quote` on the declaration of capital screen
- **THEN** the card shows its Hebrew name and the id `set_company_in_quote`, the tool `set_company`, that the tool call is refused and the model is told why, that the model and the conversation trace read the text, and the whole file of the check, whose code holds `is not written in the quote` with the company shown as the code names it and not as "מגדל"

#### Scenario: The code is the code that runs
- **WHEN** the planner calls `set_company` with a company that is not in the quote
- **THEN** the refusal the model receives is written by the function shown on the card of `set_company_in_quote`

#### Scenario: Rule listed under business_rules
- **WHEN** the admin opens the card of the check of the evidence quote
- **THEN** the card says the conversation trace lists it under `business_rules`

#### Scenario: Check with two wordings
- **WHEN** the admin opens the card of `set_company_in_quote`
- **THEN** the code on the card holds both failure texts: the one for an empty company and the one for a company that is not in the quote

#### Scenario: Check that never fails
- **WHEN** the admin opens the card of `set_company_recognised`
- **THEN** the card says the check is reported for information and never fails, shows no line on who reads a failure text, and shows the file of the check

#### Scenario: Check the model never reads
- **WHEN** the admin opens the card of `ranges_inside_file` in the file splitting group
- **THEN** the card says the proposed split is not used, and that only the conversation trace reads the failure text

#### Scenario: Copy the code
- **WHEN** the admin uses the copy control of the code on a card
- **THEN** the clipboard holds the text of that file only, as it is written

#### Scenario: Path of the file
- **WHEN** the admin opens the card of `set_company_in_quote`
- **THEN** the path beside the code ends in `setCompanyInQuote.ts`

#### Scenario: Code in production
- **WHEN** the admin opens a card on a server that runs the built code
- **THEN** the card shows the same file text as on a development server

### Requirement: Every code check card has its own address
Every card of the code checks tab SHALL have its own address: `#/agents/<agentType>/checks/<checkId>`, where `<checkId>` is the id of the check. Opening the address SHALL show the code checks tab with the group of that check open and that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

An address that names the key of a stage in place of a check id (`#/agents/<agentType>/checks/<stageKey>`) SHALL show the tab with the group of that stage open and scrolled into view, and every card closed.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with an id that is not a check of this agent type and not a stage of this agent type SHALL open the tab with every group closed and SHALL say that the check was not found.

#### Scenario: Link to a check
- **WHEN** the admin opens `#/agents/declaration_of_capital/checks/set_company_in_quote`
- **THEN** the code checks tab opens, the planner group is open, the card of `set_company_in_quote` is open and scrolled into view, and the other cards are closed

#### Scenario: Link to a group
- **WHEN** the admin opens `#/agents/annual_report_assistant/checks/file_classification`
- **THEN** the code checks tab of the annual report agent opens with the file classification group open and in view, and every card closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the card of `matched_id_known` on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/checks/matched_id_known`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a check card
- **THEN** the same card is open and in view again

#### Scenario: Check of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/checks/stated_cost_amount_in_quote`
- **THEN** the code checks tab of the annual report agent opens with every group closed, and a note says the check was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a check card and clicks the stages tab
- **THEN** the address is `#/agents/<agentType>/stages`, with no check id in it

## MODIFIED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show seven tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים"), a "documents" tab ("מסמכים"), a "stages" tab ("שלבים"), a "code checks" tab ("בדיקות קוד"), a "functions" tab ("פונקציות") and a "models" tab ("מודלים"). A tab that another capability adds for some agent types (the WhatsApp forms tab) SHALL come after these seven. The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The documents tab SHALL hold one card per document type (see "The screen has a documents tab"). The stages tab SHALL hold one card per LLM stage of the agent type (see "The screen has a stages tab"). The code checks tab SHALL hold one card per code check of a model answer (see "The screen has a code checks tab"). The functions tab SHALL hold one card per function that builds the value of a stage variable (see "The screen has a functions tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab, `#/agents/<agentType>/documents` opens the documents tab, `#/agents/<agentType>/stages` opens the stages tab, `#/agents/<agentType>/checks` opens the code checks tab, `#/agents/<agentType>/functions` opens the functions tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all of them.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the tabs are "פרומפט", "משתנים", "מסמכים", "שלבים", "בדיקות קוד", "פונקציות" and "מודלים", in this order

#### Scenario: Agent type with a forms tab
- **WHEN** the screen of the annual report agent type opens
- **THEN** the first seven tabs are "פרומפט", "משתנים", "מסמכים", "שלבים", "בדיקות קוד", "פונקציות" and "מודלים", and the forms tab comes after them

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

#### Scenario: Open the stages tab
- **WHEN** the admin clicks the stages tab on the screen of the declaration of capital agent
- **THEN** the stage cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/stages`

#### Scenario: Refresh on the stages tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/stages`
- **THEN** the screen of the annual report agent opens again on the stages tab

#### Scenario: Open the code checks tab
- **WHEN** the admin clicks the code checks tab on the screen of the declaration of capital agent
- **THEN** the groups of checks are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/checks`

#### Scenario: Refresh on the code checks tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/checks`
- **THEN** the screen of the annual report agent opens again on the code checks tab

#### Scenario: Open the functions tab
- **WHEN** the admin clicks the functions tab on the screen of the declaration of capital agent
- **THEN** the function cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/functions`

#### Scenario: Refresh on the functions tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/functions`
- **THEN** the screen of the annual report agent opens again on the functions tab

#### Scenario: Open the models tab
- **WHEN** the admin clicks the models tab on the screen of the annual report agent
- **THEN** the model pickers of the annual report agent are shown, the prompt blocks are not, and the address is `#/agents/annual_report_assistant/models`

#### Scenario: Refresh on the models tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/models`
- **THEN** the screen of the annual report agent opens again on the models tab

#### Scenario: Header on both tabs
- **WHEN** the admin switches between the tabs
- **THEN** the header of the agent type (name, id, description) stays in place

### Requirement: A stage card shows what the stage sends
The open body of a stage card SHALL show, in this order, each under a Hebrew label:

- when the stage runs, in Hebrew;
- the code check that checks the answer of the stage, by its key (for example `validate_classification`), and the temperature of the stage. The key SHALL be a link that opens the group of this stage on the code checks tab of this agent type: `#/agents/<agentType>/checks/<stageKey>`;
- the model the stage runs on now for this agent type and its backup model, each with its provider, or a Hebrew "none" when the stage has no backup, and a link that opens the models tab of this agent type;
- the instructions of the stage: the full system instructions the stage sends for this agent type, as the code writes them, with the variables highlighted and no value in their place, and a copy control that copies that text only;
- the variables these instructions use: each variable as the text writes it, highlighted the same way as in the text, with its meaning in Hebrew, where its value comes from (see "A stage variable shows where its value comes from") and an example of its value (see "A stage variable shows an example value");
- the build of the user message: its parts in the order they are sent, where a text part is shown as the code writes it and a part that is the file itself is shown as a Hebrew mark and not as text;
- the answer the model must give: one row per field with its name, its kind, whether it is required and its description, with a way to see the answer form as raw JSON.

A stage that has more than one instructions text (the `injection_detection_llm` stage: one text for a text, one text for a file) SHALL show each text under its own Hebrew title that says which input it is for, each with its own copy control and, when the stage has one user message build per text, with that build. The `file_content_extraction` stage has one instructions text per document type: its card SHALL show the text of one chosen document type at a time (see "The file check card shows the instructions of a chosen document type").

The instructions SHALL be the ones of this agent type. A fixed text that differs per agent type (the tax year rule inside the instructions of the `file_classification` stage) SHALL be shown with the wording of this agent type, in its place in the text, and SHALL NOT be shown as a variable. A value that differs per client, per file or per request SHALL be shown as its variable.

The instructions SHALL be shown whole. The screen SHALL NOT shorten, summarise or reorder them. A variable the instructions of a card do not use SHALL NOT be listed on that card. A part a stage does not have SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for it, except the backup model.

#### Scenario: File splitting card
- **WHEN** the admin opens the card of the file splitting stage on the declaration of capital screen
- **THEN** the card shows when the stage runs, the code check `validate_file_split`, the model and the backup model of this agent type, the full instructions with `{{page_count}}` highlighted, the meaning of `{{page_count}}` in Hebrew with where its value comes from and an example, the build of the user message (the file itself, then the line with the file name) and the fields of the answer

#### Scenario: Link to the code checks
- **WHEN** the admin clicks `validate_file_split` on the card of the file splitting stage on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/checks/file_splitting`, the code checks tab is shown, and the file splitting group is open and in view

#### Scenario: Two instructions texts
- **WHEN** the admin opens the card of the `injection_detection_llm` stage
- **THEN** the card shows two instructions texts, one titled for a text and one titled for a file, each with its own copy control and its own build of the user message

#### Scenario: Wording of the agent type
- **WHEN** the admin opens the card of the file classification stage on the annual report screen
- **THEN** the instructions hold the annual report sentence about the tax year of the report, hold no sentence about the 31.12 date of the declaration of capital, and show no `{{year_context}}` variable

#### Scenario: The text is the text the code sends
- **WHEN** the instructions shown on the file classification card of an agent type are filled with the list items, the document types and the tax year of a client of that agent type
- **THEN** the result equals the system instructions the `file_classification` call sends for that client, character for character

#### Scenario: Models of this agent type
- **WHEN** the planner runs on a GPT model for the declaration of capital agent and on a Claude model with a Gemini backup for the annual report agent
- **THEN** the planner card on the annual report screen shows the Claude model and the Gemini backup, each with its provider, and shows no GPT model

#### Scenario: No backup
- **WHEN** a stage has no backup model for this agent type
- **THEN** its card says "none" in Hebrew in place of the backup model

#### Scenario: Link to the models tab
- **WHEN** the admin clicks the link beside the models on a stage card of the annual report screen
- **THEN** the address is `#/agents/annual_report_assistant/models`

#### Scenario: Variables of one card only
- **WHEN** the admin opens the card of the questionnaire mapping stage
- **THEN** the card lists `{{tax_year}}`, `{{catalog}}` and `{{token}}`, each with its meaning in Hebrew, and does not list `{{page_count}}`

#### Scenario: Copy the instructions
- **WHEN** the admin uses the copy control of the instructions on the file splitting card
- **THEN** the clipboard holds the instructions of the file splitting stage only, with the variables as written
