## MODIFIED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show six tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים"), a "documents" tab ("מסמכים"), a "stages" tab ("שלבים"), a "functions" tab ("פונקציות") and a "models" tab ("מודלים"). A tab that another capability adds for some agent types (the WhatsApp forms tab) SHALL come after these six. The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The documents tab SHALL hold one card per document type (see "The screen has a documents tab"). The stages tab SHALL hold one card per LLM stage of the agent type (see "The screen has a stages tab"). The functions tab SHALL hold one card per function that builds the value of a stage variable (see "The screen has a functions tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab, `#/agents/<agentType>/documents` opens the documents tab, `#/agents/<agentType>/stages` opens the stages tab, `#/agents/<agentType>/functions` opens the functions tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all of them.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the tabs are "פרומפט", "משתנים", "מסמכים", "שלבים", "פונקציות" and "מודלים", in this order

#### Scenario: Agent type with a forms tab
- **WHEN** the screen of the annual report agent type opens
- **THEN** the first six tabs are "פרומפט", "משתנים", "מסמכים", "שלבים", "פונקציות" and "מודלים", and the forms tab comes after them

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
- the code check that checks the answer of the stage, by its key (for example `validate_classification`), and the temperature of the stage;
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

### Requirement: A stage whose instructions are on another tab links to that tab
The card of the `planner` stage SHALL NOT show a copy of its instructions, because the prompt tab of the screen already shows them whole with the tools and the input. In their place the card SHALL say in Hebrew where they are and SHALL show a link that opens the prompt tab of this agent type: `#/agents/<agentType>`. The card SHALL still show when the stage runs, its code check, its temperature and its models. It SHALL NOT show a list of variables, a build of the user message or an answer area.

No other stage card SHALL put a link in the place of its instructions. The `file_content_extraction` card SHALL show its instructions itself (see "The file check card shows the instructions of a chosen document type"). Beside them it SHALL show a link to the card of the chosen document type on the documents tab, where the catalog texts of that type are: `#/agents/<agentType>/documents/<typeKey>`.

#### Scenario: Planner card
- **WHEN** the admin opens the planner card on the declaration of capital screen
- **THEN** the card shows when the stage runs, the code check `validate_message` and its models, says that the instructions and the tools are on the prompt tab, and shows no instructions text

#### Scenario: Link to the prompt tab
- **WHEN** the admin clicks the link on the planner card of the annual report screen
- **THEN** the address is `#/agents/annual_report_assistant` and the prompt tab is shown

#### Scenario: File check card
- **WHEN** the admin opens the card of the `file_content_extraction` stage
- **THEN** the card shows the code check `verify_extraction`, its models and the full instructions of the chosen document type, and shows no sentence that says the instructions are on another tab

#### Scenario: Link to the documents tab
- **WHEN** the mortgage type is chosen on the `file_content_extraction` card of the declaration of capital screen and the admin clicks the link to the document type
- **THEN** the address is `#/agents/declaration_of_capital/documents/mortgage_balance` and the mortgage card of the documents tab is open and in view

## ADDED Requirements

### Requirement: A stage variable shows where its value comes from
On a stage card every variable SHALL be its own small card inside the variables area, visually separate from the next one and not numbered. Beside the variable and its meaning the card SHALL say in one Hebrew line where the value comes from: a value the code passes as it is (for example the tax year of the client, the number of pages of the file, the name of the list item) or a value a function builds.

When a function builds the value, the card SHALL also show the name of the function, as the code writes it. The name SHALL be a link that opens the card of that function on the functions tab of this agent type (see "Every function card has its own address"). The variable card SHALL NOT show the code of the function or the list of what it reads: those are on the function card.

A variable whose value no function builds SHALL NOT show a function name, and SHALL NOT show an empty area in its place.

#### Scenario: Variable that a function builds
- **WHEN** the admin opens the card of the questionnaire mapping stage on the declaration of capital screen
- **THEN** the card of `{{catalog}}` shows its meaning, a Hebrew line that says a function builds the value, and the function name `catalogLines` as a link

#### Scenario: Link to the function
- **WHEN** the admin clicks `catalogLines` on the card of `{{catalog}}` on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/functions/catalogLines`, the functions tab is shown, and the card of `catalogLines` is open and in view

#### Scenario: Variable that is passed as it is
- **WHEN** the admin opens the card of the file splitting stage
- **THEN** the card of `{{page_count}}` says in Hebrew that the code reads the number of pages from the file, and shows no function name

#### Scenario: No code on the stage card
- **WHEN** the admin opens any stage card
- **THEN** no variable card shows the code of a function

### Requirement: A stage variable shows an example value
The card of every variable on the stages tab SHALL show an example of its value, in a block that is closed at first and opens on a click, with a copy control. For a variable a function builds, the example SHALL be what that same function returns for example input of this agent type: the catalog of the agent type, the last tax year that ended, and the first document list of a new client (one list item per document type of the catalog, with the name and the description of the catalog). For a variable the code passes as it is, the example SHALL be one plain value of the right kind. An example SHALL NOT be written by hand as a copy of a text: a change of a catalog text or of a function SHALL change the example with no separate edit.

The variables area SHALL say once, in Hebrew, what the examples were built from, with the tax year that was used. The example of a random value SHALL be marked in Hebrew as changing on every request. A variable whose value is empty for the shown text (the paper of a document type that has no papers) SHALL say in Hebrew that the value is empty, and SHALL NOT show an empty block.

The examples SHALL be built from the code and the catalog only. Building them SHALL NOT read a client, SHALL NOT send a request to a model and SHALL NOT write anything.

#### Scenario: Example of the catalog variable
- **WHEN** the admin opens the example of `{{catalog}}` on the questionnaire mapping card of the declaration of capital screen
- **THEN** the block shows one line per document type of the capital declaration catalog, each line starts with the key of the type, the line of the mortgage type holds the item name and the description of the mortgage type with the example tax year in place of `{{tax_year}}`

#### Scenario: Examples fill the whole text
- **WHEN** the instructions shown on the file classification card are filled with the example values shown on that card
- **THEN** no `{{name}}` variable is left in the result

#### Scenario: Other agent type
- **WHEN** the admin opens the example of `{{document_types}}` on the file classification card of the annual report screen
- **THEN** the block lists the document types of the annual report catalog and no capital declaration type

#### Scenario: What the examples were built from
- **WHEN** the admin opens any stage card that has variables
- **THEN** the variables area says in Hebrew that the examples are for a new client and names the tax year of the examples

#### Scenario: Empty value
- **WHEN** the mortgage type is chosen on the `file_content_extraction` card
- **THEN** the card of `{{paper_context}}` says in Hebrew that the value is empty for this document type

### Requirement: The file check card shows the instructions of a chosen document type
The card of the `file_content_extraction` stage SHALL show a document type picker under a Hebrew label. The picker SHALL list every document type of the agent type's catalog, in the order of the catalog, by its Hebrew name with its key, and after them the shared instructions. The first document type of the catalog SHALL be chosen when the card opens. The choice SHALL NOT be part of the address: after a refresh the first document type is chosen again.

For the chosen document type the card SHALL show the same parts as every stage card: the full instructions the `file_content_extraction` call sends for a list item of that type, with the variables highlighted and a copy control; the variables of that text, each with its meaning, where its value comes from and an example for that type; the build of the user message; and the answer form of that type, with the fields the type reads beside the common ones. A change of the choice SHALL change these parts and nothing else on the card, and SHALL NOT close the card.

For a document type that has no instructions of its own, the card SHALL show the shared instructions and SHALL say in Hebrew that this type uses the shared instructions. The examples SHALL still be those of the chosen type.

#### Scenario: Mortgage is chosen
- **WHEN** the admin chooses the mortgage type on the `file_content_extraction` card of the declaration of capital screen
- **THEN** the card shows the full instructions of the mortgage type with `{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}` and `{{tax_year}}` highlighted, the example of `{{expected_name}}` is the item name of the mortgage type with the example tax year, and the answer form holds `loan_number` and `principal_balance`

#### Scenario: The text is the text the code sends
- **WHEN** the instructions shown for the chosen document type are filled with the name, the description, the paper and the tax year of a list item of that type
- **THEN** the result equals the system instructions the `file_content_extraction` call sends for that list item, character for character

#### Scenario: First type at open
- **WHEN** the admin opens the `file_content_extraction` card
- **THEN** the picker shows the first document type of the agent type's catalog, and the instructions of that type are shown

#### Scenario: Annual report type
- **WHEN** the admin chooses an annual report document type (for example `ar_form_106`) on the annual report screen
- **THEN** the card shows the shared instructions, says that this type uses the shared instructions, and the example of `{{expected_name}}` is the item name of that annual report type

#### Scenario: Shared instructions
- **WHEN** the admin chooses the shared instructions in the picker
- **THEN** the card shows the instructions the call sends for a list item with no catalog type

#### Scenario: Copy the instructions
- **WHEN** the mortgage type is chosen and the admin uses the copy control of the instructions
- **THEN** the clipboard holds the instructions of the mortgage type only, with the variables as written

### Requirement: A catalog text names who reads it
On a document type card of the documents tab, the item name, the description, the recognition guidance and the papers area SHALL each show, under the text, one line under a Hebrew label that names everything that reads that text:

- every stage of this agent type that gets the text from the catalog: the Hebrew name of the stage and, beside it, the variable or the input section that carries the text (for example `{{catalog}}`, or the input section "DOCUMENT TYPE REQUIREMENTS" of the planner). The name SHALL be a link that opens the card of that stage on the stages tab;
- every code step that copies the text into a list item with no model, named in Hebrew (the first document list of a new client; a document that was downloaded from a website);
- a Hebrew note that the file check instructions of this type hold a fixed copy of the text, when the instructions of this type hold the whole text. The note SHALL be decided from the instructions themselves, per document type, and SHALL NOT be written by hand.

A stage the agent type does not run SHALL NOT be named. The line of a stage reader SHALL come from the same reads list the functions tab shows for the function of that variable, so the two tabs cannot say different things. A text nothing reads SHALL say so in Hebrew.

#### Scenario: Item name of the mortgage type
- **WHEN** the admin opens the mortgage card on the documents tab of the declaration of capital screen
- **THEN** the line under the item name names the questionnaire mapping stage with `{{catalog}}`, the file classification stage with `{{document_types}}`, and the two code steps, and does not name the `file_content_extraction` stage as a reader of the catalog

#### Scenario: Description of the mortgage type
- **WHEN** the admin reads the line under the description on the mortgage card
- **THEN** it names the questionnaire mapping stage with `{{catalog}}`, the file classification stage with `{{documents}}`, the planner with its input section, the two code steps, and the note that the file check instructions of this type hold a fixed copy of the description

#### Scenario: Recognition guidance
- **WHEN** the admin reads the line under the recognition guidance on the mortgage card
- **THEN** it names the file classification stage with `{{documents}}` only

#### Scenario: Link to the stage
- **WHEN** the admin clicks the name of the questionnaire mapping stage in a readers line on the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/stages/questionnaire_schema_mapping` and that stage card is open and in view

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens a document type card on the annual report screen
- **THEN** no readers line names the questionnaire mapping stage

#### Scenario: Papers
- **WHEN** the admin opens the card of the real estate type
- **THEN** the papers area shows one readers line that names the `file_content_extraction` stage with `{{paper_context}}` among the readers

### Requirement: The screen has a functions tab
The screen SHALL have a tab named "פונקציות" that shows every function that builds the value of a variable of a stage's instructions, on every agent type. The tab SHALL show one card per function that a stage of this agent type uses, each card visually separate from the next one. A function that only a stage the agent type never runs uses SHALL NOT be shown. A function several stages use SHALL have one card. The cards SHALL be in the order of the stages and, inside a stage, in the order its variables first appear. The cards SHALL NOT be numbered. The functions of the planner are not part of this tab yet.

Every card SHALL have the same build as a block card of the prompt tab: a top that shows the name of the function, as the code writes it, and under it one line in Hebrew that says what the function does; and a body that is hidden until the card is opened. A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

The open body of a function card SHALL show, in this order, each under a Hebrew label:

- who uses the function: one row per stage and variable, with the Hebrew name of the stage and the variable as the text writes it. The row SHALL be a link that opens the card of that stage on the stages tab;
- what the function reads, as a short Hebrew list: the catalog texts of a document type (item name, description, recognition guidance, the names and the guidance of its papers), the marks of a document type in the catalog (for example that one company always issues it), the list items of the client, the settings of the agent type, or a Hebrew "nothing" when the value is random;
- an example of the value the function returns for this agent type, built the same way as the example on the stage card (see "A stage variable shows an example value"), with a Hebrew line that says what it was built from, and a copy control. When the value depends on the document type, the example SHALL be for the first document type of the catalog that gives a value that is not empty, and the line SHALL name that type; when no document type of the agent type gives a value, the card SHALL say so in Hebrew;
- the code of the function: the text of the function's file as it is written, with its comments, shown left to right in a fixed-width font, with a copy control, and the path of the file beside it.

The reads list of a function SHALL match what the function really reads: a catalog text the list names SHALL be found in the value the function returns, and a catalog text the list does not name SHALL NOT be found in it.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a function. The data of the tab SHALL be served to admins only. A request for the functions of an agent type the platform does not know SHALL be answered as not found. The tab SHALL take its content from the same functions the requests call, so a change of a function is on the tab with no separate edit of the screen.

#### Scenario: Cards of the declaration of capital
- **WHEN** the admin opens the functions tab of the declaration of capital agent type
- **THEN** the tab shows closed cards, one of them named `catalogLines` and one named `paperContext`, each with one line in Hebrew, and no card shows a number

#### Scenario: Annual report agent
- **WHEN** the admin opens the functions tab of the annual report agent type
- **THEN** the tab shows the function cards of the stages this agent type runs, and shows no card of `catalogLines`

#### Scenario: Function that two stages use
- **WHEN** the admin opens the card of the function that makes the random code on the declaration of capital screen
- **THEN** there is one such card, and it names the `injection_detection_llm` stage and the questionnaire mapping stage, each with `{{token}}`

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of `catalogLines`
- **THEN** that card shows who uses it (the questionnaire mapping stage, `{{catalog}}`), a reads list that names the open list items of the client and the item name, the description and the paper names of each document type, an example with one line per document type of the catalog, and the whole file of the function with its comments, left to right; the other cards stay closed

#### Scenario: Link to the stage
- **WHEN** the admin clicks the row of the questionnaire mapping stage on the card of `catalogLines`
- **THEN** the address is `#/agents/declaration_of_capital/stages/questionnaire_schema_mapping` and that stage card is open and in view

#### Scenario: Reads list is true
- **WHEN** `catalogLines` runs for the catalog of the declaration of capital
- **THEN** its value holds the item name and the description of the mortgage type, and holds no part of the recognition guidance of the mortgage type, and the reads list on its card names the item name and the description and does not name the recognition guidance

#### Scenario: Random value
- **WHEN** the admin opens the card of the function that makes the random code
- **THEN** the reads list says in Hebrew that the function reads nothing, and the example is marked as changing on every request

#### Scenario: Example that depends on the document type
- **WHEN** the admin opens the card of `paperContext` on the declaration of capital screen
- **THEN** the example is the text for a paper of a document type that has papers, and the line above it names that document type

#### Scenario: Code in production
- **WHEN** the admin opens a function card on a server that runs the built code
- **THEN** the card shows the same file text as on a development server

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the functions of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the functions of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the functions tab
- **THEN** nothing on the card can be changed

### Requirement: Every function card has its own address
Every card of the functions tab SHALL have its own address: `#/agents/<agentType>/functions/<functionName>`, where `<functionName>` is the name of the function as the code writes it. Opening the address SHALL show the functions tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a name that is not a function of this agent type SHALL open the functions tab with every card closed and SHALL say that the function was not found.

#### Scenario: Link to a function
- **WHEN** the admin opens `#/agents/declaration_of_capital/functions/catalogLines`
- **THEN** the functions tab opens, the card of `catalogLines` is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the card of `paperContext` on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/functions/paperContext`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a function card
- **THEN** the same card is open and in view again

#### Scenario: Function of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/functions/catalogLines`
- **THEN** the functions tab of the annual report agent opens with every card closed, and a note says the function was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a function card and clicks the stages tab
- **THEN** the address is `#/agents/<agentType>/stages`, with no function name in it

### Requirement: Every function that builds a variable value is its own file
Every function that builds the value of a variable of a stage's instructions SHALL be one file that holds that function and nothing that another module uses. The request of the stage SHALL call that function, and the functions tab SHALL show that file as the code of the function, so the screen and the request cannot differ. A value that a request builder computes inside a longer function SHALL NOT be shown as code: it SHALL first become such a file.

Moving a function to its own file SHALL NOT change any request: for the same input, the system instructions, the user message and the answer form of every stage SHALL be the same as before, character for character.

A variable that is declared as built by a function whose file is missing SHALL stop the server at start and SHALL fail the tests, and SHALL NOT be shown as a card with an empty code block.

#### Scenario: The request does not change
- **WHEN** each of the five stages builds its request for the same client, file and tax year before and after this change
- **THEN** the system instructions, the user message and the answer form are equal, character for character

#### Scenario: One function per file
- **WHEN** a developer opens the file of `catalogLines`
- **THEN** the file holds that function only, and the questionnaire mapping request calls it

#### Scenario: Value that was computed inline
- **WHEN** the admin opens the card of `{{holdings_types}}` on the file classification card
- **THEN** the card names a function that builds the list of keys, the functions tab shows the code of that function, and the `file_classification` request calls that function

#### Scenario: Missing file
- **WHEN** a variable is declared as built by a function and the file of that function is not there
- **THEN** the server does not start, and the test of the stage list fails
