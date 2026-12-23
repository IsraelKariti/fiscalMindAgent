## ADDED Requirements

### Requirement: Every code check of a model answer has an id and is listed once
Every rule that code applies to an answer of a model SHALL have a stable id, written in English lower case with underscores. This holds for every stage: the rules of `validate_injection_scan`, `validate_form_resolutions`, `validate_file_split`, `validate_classification`, `validate_message` and `verify_extraction`, and every rule that refuses a tool call of the planner, on both agent types. A check that already reports a key in the `checks` list of its gate (for example `set_company_in_quote`, `matched_id_known`, `ranges_inside_file`) SHALL keep that key as its id. A rule of the planner that reports under a shared key (`business_rules`, `tool_calls`) SHALL get its own id, one id per rule. When two checks report the same key (the key `legible` of `validate_classification` and of `verify_extraction`, the two rules behind `id_matches_client`), one SHALL keep the key as its id and the other SHALL get its own id (`extraction_legible`, `owner_id_may_be_spouse`). A new id SHALL name what must hold and not the fault (`tie_file_known`, `ending_call_is_alone`).

An id SHALL be unique among all checks. An id SHALL NOT be the key of a stage. An id SHALL NOT change when the wording of the failure text changes or when the rule moves to another file.

The backend SHALL hold one list of the checks. The entry of a check SHALL hold: its id; the stage whose answer it checks; for a check of the planner, the tools it applies to; the agent types it applies to when it does not apply to both; its Hebrew name; one Hebrew line that says what it checks; the key under which the conversation trace lists it when that key is not its id, or that the trace lists it under no key (a file tie that is dropped, the attack text check of the file check); and what happens when it fails, as one of a fixed set of outcomes (the tool call is refused and the model is told why; the proposed match, verdict, quote or file tie is dropped and the rest of the answer is used; the file is not accepted for the item; the answer is not used; the check is reported for information and never fails).

The tests SHALL fail when two entries of the list have the same id, and when an entry names a tool that no agent type it applies to offers.

A check of a text that came from the client and not from a model (`injection_detection_regex`) is not a check of a model answer: it SHALL NOT be in the list.

#### Scenario: Check that already has a key
- **WHEN** a developer looks for the check that refuses a `set_company` call whose quote does not hold the company
- **THEN** the list holds one entry with the id `set_company_in_quote`, the stage `planner` and the tool `set_company`

#### Scenario: Rule under business_rules
- **WHEN** a developer looks for the rule that refuses a call whose evidence quote is not found in the cited message
- **THEN** the list holds one entry for that rule with its own id, and the audit row of a refused call still reports it under the key `business_rules`

#### Scenario: Two checks under one key
- **WHEN** a developer looks for the check of `verify_extraction` that reports the key `legible`
- **THEN** the list holds it with the id `extraction_legible`, and its entry says the trace lists it under `legible`

#### Scenario: Rule of one agent type
- **WHEN** a rule belongs to a tool that only the annual report agent offers
- **THEN** its entry says it applies to the annual report agent only

#### Scenario: Check that never fails
- **WHEN** a developer looks for `set_company_recognised`
- **THEN** the list holds it with the outcome "reported for information, never fails"

#### Scenario: Client text check is not listed
- **WHEN** a developer looks for a pattern of `injection_detection_regex` in the list
- **THEN** the list does not hold it

#### Scenario: Two entries with one id
- **WHEN** a developer adds a second entry with the id of an existing check
- **THEN** a test fails and names the id

### Requirement: Every code check is its own file
The code of every check of the list SHALL be one file that holds one function: the function of that check, and nothing that another module uses. The function SHALL hold the condition of the check and the text it writes when the check fails. The name of the file SHALL be the id of the check in camelCase (`set_company_in_quote` → `setCompanyInQuote`), and the function SHALL have the same name. A check that never fails SHALL also be one file: its function gives the value the check reports.

The code that runs the checks SHALL call the function of the file, and the code checks tab SHALL show that file as the code of the check, so the screen and the running code cannot differ. A failure text of a check SHALL be written only inside the file of that check. A rule that is written inside a longer function SHALL NOT be shown as a check: it SHALL first become such a file.

A check that both agent types run SHALL be one file that both use. A check of a tool that only one agent type offers SHALL be a file of that agent type.

The tests SHALL fail, and the server SHALL NOT start, when the list names a check whose file is missing. The tests SHALL also fail when:

- a check file exists that no entry of the list names;
- no running code calls the function of a check file;
- a file that runs checks writes a failure text itself, in place of calling a check file.

Moving the checks to their own files SHALL NOT change what the system does. For the same answer of a model, the result of every gate, every text a model receives (the result of a tool call, a refusal), every audit row and every `checks` list SHALL be the same as before this change, character for character. The checks SHALL run in the same order as before, and the first failing check SHALL be the same one.

#### Scenario: One check per file
- **WHEN** a developer opens the file of `set_company_in_quote`
- **THEN** the file holds one function, `setCompanyInQuote`, with the condition and the two failure texts of that check, and the code that judges a `set_company` call calls it

#### Scenario: Rule that was written inline
- **WHEN** a developer looks for the rule that refuses a call whose evidence quote is not found in the cited message
- **THEN** the rule is one file with one function, and the long function that held it before calls that file

#### Scenario: Shared check
- **WHEN** the annual report agent judges `set_managing_company_of_document` and the declaration of capital agent judges `set_company`
- **THEN** both run the same file of `set_company_in_quote`

#### Scenario: Check of one agent type
- **WHEN** a developer looks for a check of `attach_received_file_to_document`
- **THEN** its file is among the check files of the annual report agent

#### Scenario: Missing file
- **WHEN** the list names a check and the file of that check is not there
- **THEN** the server does not start, and a test fails and names the id

#### Scenario: File with no entry
- **WHEN** a developer adds a check file and adds no entry to the list
- **THEN** a test fails and names the file

#### Scenario: File that nobody calls
- **WHEN** a check file exists and no running code calls its function
- **THEN** a test fails and names the file

#### Scenario: Failure text outside a check file
- **WHEN** a developer adds a new refusal text straight into the code that judges a planner tool
- **THEN** a test fails and names the file and the line

#### Scenario: The refusal the model receives does not change
- **WHEN** the planner calls `set_company` with the company "מגדל" and the quote "כן, אשלח", before and after this change
- **THEN** the result of the call that the model receives is the same, character for character, and the `validate_message` row has the same `checks` list

#### Scenario: Same first failure
- **WHEN** a call breaks two rules of its tool, before and after this change
- **THEN** the model is told about the same rule, the one that ran first
