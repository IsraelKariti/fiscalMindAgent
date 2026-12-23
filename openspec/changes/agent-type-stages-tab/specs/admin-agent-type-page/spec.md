## MODIFIED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show five tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים"), a "documents" tab ("מסמכים"), a "stages" tab ("שלבים") and a "models" tab ("מודלים"). A tab that another capability adds for some agent types (the WhatsApp forms tab) SHALL come after these five. The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The documents tab SHALL hold one card per document type (see "The screen has a documents tab"). The stages tab SHALL hold one card per LLM stage of the agent type (see "The screen has a stages tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab, `#/agents/<agentType>/documents` opens the documents tab, `#/agents/<agentType>/stages` opens the stages tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all of them.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the tabs are "פרומפט", "משתנים", "מסמכים", "שלבים" and "מודלים", in this order

#### Scenario: Agent type with a forms tab
- **WHEN** the screen of the annual report agent type opens
- **THEN** the first five tabs are "פרומפט", "משתנים", "מסמכים", "שלבים" and "מודלים", and the forms tab comes after them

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

### Requirement: The screen has a stages tab
The screen SHALL have a tab named "שלבים" that shows every kind of request the agent type sends to a model (its LLM stages). The tab SHALL show one card per stage the agent type runs, each card visually separate from the next one. A stage the agent type never runs SHALL NOT be shown. The cards SHALL be in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `file_splitting`, `file_classification`, `file_content_extraction`. The cards SHALL NOT be numbered.

Every card SHALL have the same build as a block card of the prompt tab: a top that shows the Hebrew name of the stage, beside it its key as the code and the database write it, and under them one line in Hebrew that says what the stage does; and a body that is hidden until the card is opened. The Hebrew names SHALL be:

- `injection_detection_llm`: "בדיקת אבטחה לטקסט ולקבצים";
- `questionnaire_schema_mapping`: "מיפוי השאלון לרשימת המסמכים";
- `planner`: "מתכנן השיחה";
- `file_splitting`: "פיצול קובץ לכמה מסמכים";
- `file_classification`: "זיהוי סוג הקובץ";
- `file_content_extraction`: "בדיקת תוכן הקובץ".

A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a stage, one of its texts or its model. The data of the tab SHALL be served to admins only. A request for the stages of an agent type the platform does not know SHALL be answered as not found.

The tab SHALL take its content from the same texts, answer forms and settings the code uses when it sends the request of a stage, so a change of one of them is on the tab with no separate edit of the screen.

#### Scenario: Cards of the declaration of capital
- **WHEN** the admin opens the stages tab of the declaration of capital agent type
- **THEN** the tab shows six closed cards in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `file_splitting`, `file_classification`, `file_content_extraction`, and no card shows a number

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens the stages tab of the annual report agent type
- **THEN** the tab shows five cards and no card of `questionnaire_schema_mapping`

#### Scenario: Top of a card
- **WHEN** the admin reads the closed card of the file classification stage
- **THEN** it shows "זיהוי סוג הקובץ", the key `file_classification` and one line in Hebrew that says what the stage does

#### Scenario: Open one card
- **WHEN** the admin clicks the top of the card of the file splitting stage
- **THEN** that card shows its body, and the other cards stay closed

#### Scenario: Not an admin
- **WHEN** a signed-in accountant who is not an admin requests the stages of an agent type
- **THEN** the request is refused

#### Scenario: Unknown agent type
- **WHEN** an admin requests the stages of the agent type `no_such_type`
- **THEN** the answer is "not found"

#### Scenario: No edit control
- **WHEN** an admin opens any card of the stages tab
- **THEN** nothing on the card can be changed

### Requirement: A stage card shows what the stage sends
The open body of a stage card SHALL show, in this order, each under a Hebrew label:

- when the stage runs, in Hebrew;
- the code check that checks the answer of the stage, by its key (for example `validate_classification`), and the temperature of the stage;
- the model the stage runs on now for this agent type and its backup model, each with its provider, or a Hebrew "none" when the stage has no backup, and a link that opens the models tab of this agent type;
- the instructions of the stage: the full system instructions the stage sends for this agent type, as the code writes them, with the variables highlighted and no value in their place, and a copy control that copies that text only;
- the variables these instructions use: each variable as the text writes it, highlighted the same way as in the text, with its meaning in Hebrew;
- the build of the user message: its parts in the order they are sent, where a text part is shown as the code writes it and a part that is the file itself is shown as a Hebrew mark and not as text;
- the answer the model must give: one row per field with its name, its kind, whether it is required and its description, with a way to see the answer form as raw JSON.

A stage that has more than one instructions text (the `injection_detection_llm` stage: one text for a text, one text for a file) SHALL show each text under its own Hebrew title that says which input it is for, each with its own copy control and, when the stage has one user message build per text, with that build.

The instructions SHALL be the ones of this agent type. A fixed text that differs per agent type (the tax year rule inside the instructions of the `file_classification` stage) SHALL be shown with the wording of this agent type, in its place in the text, and SHALL NOT be shown as a variable. A value that differs per client, per file or per request SHALL be shown as its variable.

The instructions SHALL be shown whole. The screen SHALL NOT shorten, summarise or reorder them. A variable the instructions of a card do not use SHALL NOT be listed on that card. A part a stage does not have SHALL NOT be shown: the card SHALL NOT show an empty area or a "none" line for it, except the backup model.

#### Scenario: File splitting card
- **WHEN** the admin opens the card of the file splitting stage on the declaration of capital screen
- **THEN** the card shows when the stage runs, the code check `validate_file_split`, the model and the backup model of this agent type, the full instructions with `{{page_count}}` highlighted, the meaning of `{{page_count}}` in Hebrew, the build of the user message (the file itself, then the line with the file name) and the fields of the answer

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
The card of a stage whose instructions another tab of the screen already shows whole SHALL NOT show a copy of them. In their place it SHALL say in Hebrew where they are and SHALL show a link that opens that tab of this agent type:

- the `planner` card: its instructions, its tools and its input are on the prompt tab; the link SHALL open `#/agents/<agentType>`;
- the `file_content_extraction` card: its instructions and its fields are on the documents tab, one card per document type; the link SHALL open `#/agents/<agentType>/documents`.

Such a card SHALL still show when the stage runs, its code check, its temperature and its models. It SHALL NOT show a list of variables, a build of the user message or an answer area.

#### Scenario: Planner card
- **WHEN** the admin opens the planner card on the declaration of capital screen
- **THEN** the card shows when the stage runs, the code check `validate_message` and its models, says that the instructions and the tools are on the prompt tab, and shows no instructions text

#### Scenario: Link to the prompt tab
- **WHEN** the admin clicks the link on the planner card of the annual report screen
- **THEN** the address is `#/agents/annual_report_assistant` and the prompt tab is shown

#### Scenario: File check card
- **WHEN** the admin opens the card of the `file_content_extraction` stage
- **THEN** the card shows the code check `verify_extraction` and its models, says that the instructions are on the documents tab, and shows no instructions text

#### Scenario: Link to the documents tab
- **WHEN** the admin clicks the link on the `file_content_extraction` card of the declaration of capital screen
- **THEN** the address is `#/agents/declaration_of_capital/documents` and the document type cards are shown

### Requirement: Every stage card has its own address
Every card of the stages tab SHALL have its own address: `#/agents/<agentType>/stages/<stageKey>`, where `<stageKey>` is the key of the stage. Opening the address SHALL show the stages tab with that card open, scrolled into view and marked for a short time, the same way a section link does on the prompt tab. The other cards SHALL stay closed. A refresh, the browser's back button and a pasted link SHALL all land on the same card. The agents tab of the admin navigation SHALL stay highlighted.

Every card SHALL show a copy-link control that copies the full address of that card to the clipboard. The control SHALL be visible without opening the card, and a click on it SHALL NOT open or close the card.

An address with a key that is not a stage of this agent type SHALL open the stages tab with every card closed and SHALL say that the stage was not found.

#### Scenario: Link to a stage
- **WHEN** the admin opens `#/agents/declaration_of_capital/stages/file_classification`
- **THEN** the stages tab opens, the file classification card is open and scrolled into view, and the other cards are closed

#### Scenario: Copy the link of a card
- **WHEN** the admin uses the copy-link control of the file splitting card on the annual report screen
- **THEN** the clipboard holds the full address of the site ending in `#/agents/annual_report_assistant/stages/file_splitting`, and the card does not open or close

#### Scenario: Refresh
- **WHEN** the admin refreshes the browser on the address of a stage card
- **THEN** the same card is open and in view again

#### Scenario: Stage of another agent type
- **WHEN** the admin opens `#/agents/annual_report_assistant/stages/questionnaire_schema_mapping`
- **THEN** the stages tab of the annual report agent opens with every card closed, and a note says the stage was not found

#### Scenario: Leaving the tab
- **WHEN** the admin is on the address of a stage card and clicks the models tab
- **THEN** the address is `#/agents/<agentType>/models`, with no stage key in it
