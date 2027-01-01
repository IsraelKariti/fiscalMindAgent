## MODIFIED Requirements

### Requirement: The screen has a stages tab
The screen SHALL have a tab named "שלבים" that shows every kind of request the agent type sends to a model (its LLM stages). The tab SHALL show one card per stage the agent type runs, each card visually separate from the next one. A stage the agent type never runs SHALL NOT be shown. The cards SHALL be in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `page_orientation`, `file_splitting`, `file_classification`, `file_content_extraction`. The cards SHALL NOT be numbered.

Every card SHALL have the same build as a block card of the prompt tab: a top that shows the Hebrew name of the stage, beside it its key as the code and the database write it, and under them one line in Hebrew that says what the stage does; and a body that is hidden until the card is opened. The Hebrew names SHALL be:

- `injection_detection_llm`: "בדיקת אבטחה לטקסט ולקבצים";
- `questionnaire_schema_mapping`: "מיפוי השאלון לרשימת המסמכים";
- `planner`: "מתכנן השיחה";
- `page_orientation`: "זיהוי כיוון העמודים הסרוקים";
- `file_splitting`: "פיצול קובץ לכמה מסמכים";
- `file_classification`: "זיהוי סוג הקובץ";
- `file_content_extraction`: "בדיקת תוכן הקובץ".

A card SHALL open and close on a click anywhere on its top; it SHALL NOT have a separate button for this, and a click inside the open body SHALL NOT close it. Every card SHALL be closed when the tab opens, except a card the address names.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a stage, one of its texts or its model. The data of the tab SHALL be served to admins only. A request for the stages of an agent type the platform does not know SHALL be answered as not found.

The tab SHALL take its content from the same texts, answer forms and settings the code uses when it sends the request of a stage, so a change of one of them is on the tab with no separate edit of the screen.

#### Scenario: Cards of the declaration of capital
- **WHEN** the admin opens the stages tab of the declaration of capital agent type
- **THEN** the tab shows seven closed cards in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `page_orientation`, `file_splitting`, `file_classification`, `file_content_extraction`, and no card shows a number

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens the stages tab of the annual report agent type
- **THEN** the tab shows six cards and no card of `questionnaire_schema_mapping`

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

### Requirement: The screen has a code checks tab
The screen SHALL have a tab named "בדיקות קוד על תשובות" that shows every code check of a model answer that this agent type runs: every rule that code applies to an answer of a model before anything uses it (see "Every code check of a model answer has an id and is listed once" in `code-gates`). The tab SHALL be shown on every agent type.

The tab SHALL show the checks in groups, one group per stage of this agent type whose answer is checked, in the order of the stages tab. A stage the agent type never runs SHALL have no group. Each group SHALL open with a header that shows the Hebrew name of the stage, the key of its code check (for example `validate_message`) and the number of its checks. The name of the stage SHALL be a link that opens the card of that stage on the stages tab. A click anywhere else on the header SHALL open and close the group, and the header SHALL show a sign that tells whether the group is open or closed. Every group SHALL be closed when the tab opens, except the group the address names and the group that holds the check the address names.

Inside a group the tab SHALL show one card per check, each card visually separate from the next one, in the order the code runs the checks. A check that applies to several tools SHALL have one card. A check that does not apply to this agent type SHALL NOT be shown. The cards SHALL NOT be numbered.

The group of the planner SHALL show a tool picker under a Hebrew label. The picker SHALL list "all tools" first and then every tool of this agent type that has at least one check, by its name as the request writes it, in the order of the tools on the prompt tab. "All tools" SHALL be chosen when the tab opens. When one tool is chosen, the group SHALL show only the checks that apply to that tool. The choice SHALL NOT be part of the address. When the address names a check, the picker SHALL be on "all tools".

A check of a text that came from the client and not from a model SHALL NOT be shown on the tab, and the opening note of the tab SHALL say so in Hebrew.

The tab SHALL be read-only: it SHALL NOT offer any control that changes a check. The data of the tab SHALL be served to admins only. A request for the checks of an agent type the platform does not know SHALL be answered as not found. The tab SHALL take its content from the same list and the same files the checks run from (see "Every code check is its own file" in `code-gates`), so a new check or a changed check is on the tab with no separate edit of the screen.

#### Scenario: Groups of the declaration of capital
- **WHEN** the admin opens the code checks tab of the declaration of capital agent type
- **THEN** the tab shows seven closed groups in this order: `injection_detection_llm`, `questionnaire_schema_mapping`, `planner`, `page_orientation`, `file_splitting`, `file_classification`, `file_content_extraction`, each with the Hebrew name of its stage, the key of its code check and the number of its checks

#### Scenario: Stage the agent type does not run
- **WHEN** the admin opens the code checks tab of the annual report agent type
- **THEN** the tab shows six groups and no group of `questionnaire_schema_mapping`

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

#### Scenario: Open the page orientation group
- **WHEN** the admin clicks the header of the page orientation group
- **THEN** the group shows two cards, in this order: `turned_pages_inside_file`, `turned_pages_listed_once`, and the other groups stay closed
