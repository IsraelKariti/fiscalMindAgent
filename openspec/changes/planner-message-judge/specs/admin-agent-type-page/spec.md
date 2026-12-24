## MODIFIED Requirements

### Requirement: The screen has tabs
Under the header of the agent type, the screen SHALL show nine tabs in this order: a "prompt" tab ("פרומפט"), a "variables" tab ("משתנים"), a "tools" tab ("כלים"), a "documents" tab ("מסמכים"), a "stages" tab ("שלבים"), a "code checks" tab ("בדיקות קוד על תשובות"), a "judge" tab ("בדיקות שופט על הודעות"), a "functions" tab ("פונקציות") and a "models" tab ("מודלים"). A tab that another capability adds for some agent types (the WhatsApp forms tab) SHALL come after these nine. The prompt tab SHALL hold the parts of the request and what belongs to them (tools, system blocks, input blocks, cache marks, intake questions, document types). The prompt tab SHALL NOT hold the list of variables: the first thing on it after its opening note SHALL be the tools. The variables tab SHALL hold the list of variables (see "The screen has a variables tab"). The tools tab SHALL hold one card per tool of the planner (see "The screen has a tools tab"). The documents tab SHALL hold one card per document type (see "The screen has a documents tab"). The stages tab SHALL hold one card per LLM stage of the agent type (see "The screen has a stages tab"). The code checks tab SHALL hold one card per code check of a model answer (see "The screen has a code checks tab"). The judge tab SHALL hold the judge mode and one card per judgment of the message judge (see "The screen has a judge tab"). The functions tab SHALL hold one card per function that builds the value of a stage variable (see "The screen has a functions tab"). The models tab SHALL hold the model pickers and the cache lifetime picker of this agent type (capability `llm-model-settings`). The open tab SHALL be part of the address: `#/agents/<agentType>` opens the prompt tab, `#/agents/<agentType>/variables` opens the variables tab, `#/agents/<agentType>/tools` opens the tools tab, `#/agents/<agentType>/documents` opens the documents tab, `#/agents/<agentType>/stages` opens the stages tab, `#/agents/<agentType>/checks` opens the code checks tab, `#/agents/<agentType>/judge` opens the judge tab, `#/agents/<agentType>/functions` opens the functions tab and `#/agents/<agentType>/models` opens the models tab, so a refresh, the back button and a pasted link land on the same tab. The agents tab of the admin navigation SHALL stay highlighted on all of them. All the tabs of an agent type SHALL fit in one row in a window 1440 pixels wide.

#### Scenario: Default tab
- **WHEN** the admin clicks the "declaration of capital" row on the agents tab
- **THEN** the screen opens on the prompt tab and the address is `#/agents/declaration_of_capital`

#### Scenario: Order of the tabs
- **WHEN** the screen of the declaration of capital agent type opens
- **THEN** the tabs are "פרומפט", "משתנים", "כלים", "מסמכים", "שלבים", "בדיקות קוד על תשובות", "בדיקות שופט על הודעות", "פונקציות" and "מודלים", in this order

#### Scenario: Agent type with a forms tab
- **WHEN** the screen of the annual report agent type opens in a window 1440 pixels wide
- **THEN** the first nine tabs are "פרומפט", "משתנים", "כלים", "מסמכים", "שלבים", "בדיקות קוד על תשובות", "בדיקות שופט על הודעות", "פונקציות" and "מודלים", the forms tab comes after them, and the ten tabs are in one row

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

#### Scenario: Open the judge tab
- **WHEN** the admin clicks the judge tab on the screen of the declaration of capital agent
- **THEN** the judge mode and the judgment cards are shown, the prompt blocks are not, and the address is `#/agents/declaration_of_capital/judge`

#### Scenario: Refresh on the judge tab
- **WHEN** the admin refreshes the browser on `#/agents/annual_report_assistant/judge`
- **THEN** the screen of the annual report agent opens again on the judge tab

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

### Requirement: The screen has a judge tab
The screen SHALL have a tab named "בדיקות שופט על הודעות" that shows the message judge of this agent type (capability `message-judge`). The tab SHALL be shown on every agent type, and it SHALL be visible to admins only.

At its top the tab SHALL show the judge mode of this agent type as a picker with three values: "כבוי" (off), "רישום בלבד" (record only) and "חוסם" (blocking), with one Hebrew line under each value that says what it does. A change of the picker SHALL be saved at once and SHALL show a confirmation in the page, with no browser popup. Next to the picker the tab SHALL name the model of the judge, as a link to the models tab, and SHALL link to the card of the judge stage on the stages tab.

Under the picker the tab SHALL show one card per judgment, in the order of the list of judgments. A card SHALL show: the Hebrew name of the judgment, its key, one Hebrew line on what it checks, the exact question the judge is asked (in English, left to right, as it is sent), and what happens when it fails in the current mode. Every card SHALL have its own address, `#/agents/<agentType>/judge/<judgmentKey>`, and a copy-link control; opening that address SHALL open the tab and scroll to the card. An address with a key that is not a judgment SHALL open the tab with no card marked. The list of cards SHALL be read-only.

#### Scenario: Open the judge tab
- **WHEN** the admin opens `#/agents/declaration_of_capital/judge`
- **THEN** the mode picker shows the saved mode, and three cards are shown: `grounded`, `asks_open_only` and `reports_file_results`

#### Scenario: A card
- **WHEN** the admin looks at the card of `asks_open_only`
- **THEN** it shows the Hebrew name, the key `asks_open_only`, the Hebrew line on what it checks, the English question the judge is asked, and what a failed result does in the current mode

#### Scenario: Change the mode
- **WHEN** the admin picks "חוסם" on the judge tab of the capital declaration agent
- **THEN** the mode is saved, a confirmation is shown in the page, the cards say that a failed judgment refuses the message, and the annual report agent keeps its own mode

#### Scenario: Address of one card
- **WHEN** the admin opens `#/agents/annual_report_assistant/judge/grounded`
- **THEN** the judge tab of the annual report agent opens and the card of `grounded` is in view and marked

#### Scenario: Not an admin
- **WHEN** a signed-in user who is not an admin asks for the judge data or tries to change the mode
- **THEN** the server refuses
