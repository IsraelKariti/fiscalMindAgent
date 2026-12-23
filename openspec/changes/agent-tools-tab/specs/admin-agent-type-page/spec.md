## MODIFIED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show eight tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים"), a "tools" tab ("כלים"), a "documents" tab ("מסמכים"), a "stages" tab ("שלבים"), a "code checks" tab ("בדיקות קוד"), a "functions" tab ("פונקציות") and a "models" tab ("מודלים"). A tab that another capability adds for some agent types (the WhatsApp forms tab) SHALL come after these eight. The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The tools tab SHALL hold one card per tool of the planner (see "The screen has a tools tab"). The documents tab SHALL hold one card per document type (see "The screen has a documents tab"). The stages tab SHALL hold one card per LLM stage of the agent type (see "The screen has a stages tab"). The code checks tab SHALL hold one card per code check of a model answer (see "The screen has a code checks tab"). The functions tab SHALL hold one card per function that builds the value of a stage variable (see "The screen has a functions tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab, `#/agents/<agentType>/tools` opens the tools tab, `#/agents/<agentType>/documents` opens the documents tab, `#/agents/<agentType>/stages` opens the stages tab, `#/agents/<agentType>/checks` opens the code checks tab, `#/agents/<agentType>/functions` opens the functions tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all of them. All the tabs of an agent type SHALL fit in one row in a window 1440 pixels wide.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the tabs are "פרומפט", "משתנים", "כלים", "מסמכים", "שלבים", "בדיקות קוד", "פונקציות" and "מודלים", in this order

#### Scenario: Agent type with a forms tab
- **WHEN** the screen of the annual report agent type opens in a window 1440 pixels wide
- **THEN** the first eight tabs are "פרומפט", "משתנים", "כלים", "מסמכים", "שלבים", "בדיקות קוד", "פונקציות" and "מודלים", the forms tab comes after them, and the nine tabs are in one row

#### Scenario: Open the variables tab
- **WHEN** the admin clicks the variables tab on the screen of the declaration of capital agent
- **THEN** the variable cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/variables`

#### Scenario: Refresh on the variables tab
- **WHEN** the admin refreshes the browser on `#/agents/declaration_of_capital/variables`
- **THEN** the screen of the declaration of capital agent opens again on the variables tab

#### Scenario: Prompt tab starts with the tools
- **WHEN** the admin opens the prompt tab of an agent type
- **THEN** no list of variables is shown on it, and the first group is the tools

#### Scenario: Open the tools tab
- **WHEN** the admin clicks the tools tab on the screen of the declaration of capital agent
- **THEN** the tool cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/tools`

#### Scenario: Refresh on the tools tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/tools`
- **THEN** the screen of the annual report agent opens again on the tools tab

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

## ADDED Requirements

### Requirement: The screen has a tools tab
The screen SHALL have a tab named "כלים" that shows every tool the planner of this agent type offers to the model. The tab SHALL be shown on every agent type. The tab SHALL open with a note in Hebrew that says what a tool is: an action the model may ask for in its answer, which code checks and then carries out.

The tab SHALL show one card per tool, each card visually separate from the next one, in the order the request carries the tools: the same tools in the same order as the tools group of the prompt tab. A tool this agent type does not offer SHALL NOT be shown. The cards SHALL NOT be numbered and SHALL NOT be grouped.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a tool. The data of the tab SHALL be served to admins only. A request for the tools of an agent type the platform does not know SHALL be answered as not found. The tab SHALL take its content from the same tool list the planner sends, so a new tool or a changed tool is on the tab with no separate edit of the screen.

Adding the tab SHALL NOT change any request: the tools the planner of each agent type sends (names, descriptions, parameters and order) SHALL be the same as before, character for character.

#### Scenario: Cards of the declaration of capital
- **WHEN** the admin opens the tools tab of the declaration of capital agent type
- **THEN** the tab shows fifteen closed cards, the first is `send_whatsapp_text`, the last is `document_fetch`, and no card shows a number

#### Scenario: Tools differ per agent type
- **WHEN** the admin opens the tools tab of the annual report agent type
- **THEN** the tab shows eighteen cards with the names of the annual report agent (for example `set_managing_company_of_document`), and no card of a tool for a cost or a vehicle

#### Scenario: Same order as the prompt tab
- **WHEN** the admin compares the tools tab and the tools group of the prompt tab of one agent type
- **THEN** both show the same tool names in the same order

#### Scenario: The request does not change
- **WHEN** the planner of each agent type builds its tools before and after this change
- **THEN** the names, the descriptions, the parameters and the order of the tools are equal, character for character, and no Hebrew line of a tool is part of the request

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the tools of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the tools of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the tools tab
- **THEN** nothing on the card can be changed

### Requirement: A tool card shows what the tool is
Every card of the tools tab SHALL have the same build as a block card of the prompt tab: a top that shows the name of the tool as the request writes it, a mark on a tool that ends a run, and under them one line in Hebrew that says what the tool does; and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

Every tool of every agent type SHALL have a Hebrew line. The line SHALL be shown on the screen only and SHALL NOT be sent to a model.

The open body of a card SHALL show, in this order, each under a Hebrew label:

- the description of the tool as the model receives it, shown as written, left to right, with a copy control that copies that text only;
- the parameters of the tool, shown the same way as on a tool card of the prompt tab;
- the code checks of the tool: one row per code check of the planner that applies to this tool on this agent type, in the order of the code checks tab, with the Hebrew name of the check and its id. Each row SHALL be a link that opens the card of that check on the code checks tab. A check of the whole turn, which applies to no single tool, SHALL NOT be listed;
- the places of the instructions that name the tool: one row per section of the system instructions, and per input block whose wording is a fixed text, whose text writes the name of the tool as code (between backticks), in the order the request sends them. A row SHALL show the place as the variables tab names a place, and SHALL be a link that opens that place on the prompt tab.

A part a tool does not have SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for a tool with no code check or a tool that no place names.

The screen SHALL NOT shorten, translate or reword the description or the parameters of a tool.

#### Scenario: A closed card
- **WHEN** the admin reads the card of `tie_file` on the declaration of capital screen without opening it
- **THEN** the card shows the name `tie_file` and one line in Hebrew that says the tool ties a received file to a required document, and shows no mark of a tool that ends a run

#### Scenario: Ending tools
- **WHEN** the admin reads the tool cards without opening them
- **THEN** `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined` and `wait` are marked as tools that end a run on the declaration of capital screen, and the six ending tools of the annual report agent are marked on its screen

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of `set_company` on the declaration of capital screen
- **THEN** that card shows the description of `set_company` as the model receives it, its parameters, its code checks and the places that name it, and the other cards stay closed

#### Scenario: Code checks of a tool
- **WHEN** the admin opens the card of `set_company` on the declaration of capital screen
- **THEN** the code checks part lists, among others, `set_company_row_allows`, `set_company_in_quote` and the check of the evidence quote, each with its Hebrew name, and lists no check of the whole turn

#### Scenario: Link to a code check
- **WHEN** the admin clicks the row of `set_company_in_quote` on the card of `set_company`
- **THEN** the address is `#/agents/declaration_of_capital/checks/set_company_in_quote` and that check card is open and in view

#### Scenario: Checks of the annual report agent
- **WHEN** the admin opens the card of `set_managing_company_of_document` on the annual report screen
- **THEN** the code checks part lists the checks that the code checks tab of the annual report agent shows for that tool, and no other check

#### Scenario: Places that name a tool
- **WHEN** the admin opens the card of `set_company` on the declaration of capital screen
- **THEN** the places part lists every part of the prompt template whose text writes `set_company` between backticks, in the order of the template, and no part that does not

#### Scenario: Link to a place
- **WHEN** the admin clicks a row of the places part on the card of `set_company`, and the row is the part whose file is `action_1b_update_list`
- **THEN** the address is `#/agents/declaration_of_capital/prompt/action_1b_update_list` and that part is open and in view on the prompt tab

#### Scenario: A word that is also a tool name
- **WHEN** a part of the prompt template writes the word "wait" in a sentence, not between backticks
- **THEN** the card of the tool `wait` does not list that part

#### Scenario: Tool that no place names
- **WHEN** the admin opens the card of a tool whose name no place writes between backticks
- **THEN** the card shows no places part and no "none" line

#### Scenario: Copy the description
- **WHEN** the admin uses the copy control of the description on the card of `tie_file`
- **THEN** the clipboard holds the description of `tie_file` only, as the model receives it

### Requirement: Every tool card has its own address
Every card of the tools tab SHALL have its own address: `#/agents/<agentType>/tools/<toolName>`, where `<toolName>` is the name of the tool as the request of this agent type writes it. Opening the address SHALL show the tools tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a name that is not a tool of this agent type SHALL open the tools tab with every card closed and SHALL say that the tool was not found.

#### Scenario: Link to a tool
- **WHEN** the admin opens `#/agents/declaration_of_capital/tools/tie_file`
- **THEN** the tools tab opens, the card of `tie_file` is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the card of `ask_office_team_a_question` on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/tools/ask_office_team_a_question`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a tool card
- **THEN** the same card is open and in view again

#### Scenario: Tool of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/tools/state_vehicle`
- **THEN** the tools tab of the annual report agent opens with every card closed, and a note says the tool was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a tool card and clicks the stages tab
- **THEN** the address is `#/agents/<agentType>/stages`, with no tool name in it

### Requirement: A tool named on another tab links to its card
A tool that a card of the code checks tab names (see "A code check card shows what the check does") SHALL be a link that opens the card of that tool on the tools tab of the same agent type. The link SHALL show the name of the tool as before.

The open body of a tool card of the prompt tab SHALL show a link in Hebrew that opens the card of that tool on the tools tab. The tools group of the prompt tab SHALL otherwise stay as it is (see "The screen shows every block in the order it is sent").

#### Scenario: From a code check to its tool
- **WHEN** the admin opens the card of `set_company_in_quote` on the code checks tab of the declaration of capital agent and clicks `set_company`
- **THEN** the address is `#/agents/declaration_of_capital/tools/set_company` and that tool card is open and in view

#### Scenario: From a code check on the annual report screen
- **WHEN** the admin clicks a tool on a check card of the planner group on the annual report screen
- **THEN** the address ends in `/tools/` and the name of that tool as the annual report agent offers it, and that tool card is open

#### Scenario: From the prompt tab
- **WHEN** the admin opens the card of `set_required` in the tools group of the prompt tab and clicks the link to the tool card
- **THEN** the address is `#/agents/declaration_of_capital/tools/set_required` and that tool card is open and in view

#### Scenario: The prompt tab keeps its tools
- **WHEN** the admin opens the prompt tab of an agent type
- **THEN** the first group is still the tools, one card per tool, with the description and the parameters of each
