## Context

The formless capital declaration type (`capital_declaration_formless`) runs on the capital declaration engine. Its profile (`src/agents/capitalDeclarationFormless/profile.ts`) gives it own instruction sections where the text must differ (9 own files, 11 shared), and takes everything else from the capital declaration: the tool list is the same object (`CAPITAL_TOOLS`), and the three blocks after the template (`scheduling_contract`, `input_safety`, `calendar`) are the shared files of `src/agents/shared/prompt/`.

The archived change `capital-declaration-formless` accepted one exception on purpose: the shared input-safety rule lists "questionnaire answers", and the test of the type removes that phrase before it searches for the word. The owner now decided against such exceptions: a text that names the questionnaire is not shared with this type.

A search of what the model of the type receives found four texts and one stored value (see the proposal). Checked and clean: the 20 sections of the template, the other 14 tool descriptions and all parameter descriptions, the text files of the input blocks (`run_context`, `client_identity`, `intake_status`, `collection_deadline`), the file stages (`FILE_SPLIT_PROMPT`, `ANALYSIS_PROMPT`, `PAGE_ORIENTATION_PROMPT`, the document type files, `FILE_SCREEN_PROMPT`), the message judge, and `fileTies.ts`. The refusal text "the checklist tools need the client's questionnaire" exists in `checklistToolsNeedQuestionnaire.ts`, but it is returned only when a run has no intake state, and every run of the type has one.

The way a type gives its own text for a shared block exists: `CollectorProfile.ownBlocks`, today for `scheduling_contract` and `calendar` (the annual report). The own text is a file in the type's `prompt/` folder, and its section id is the file name.

## Goals / Non-Goals

**Goals:**

- No text of the platform that the model of the formless type receives names a questionnaire or form answers.
- The capital declaration with the form and the annual report receive the same characters as today. The pinned files of `tests/capitalPins.test.ts` do not move.
- A text that names no questionnaire stays shared: one place, one change.
- A test that fails when a new text with the word reaches the type.

**Non-Goals:**

- A full own tool list for the type (the owner chose own copies only where the text names the questionnaire).
- The texts of the annual report type. It has a questionnaire of its own, in the chat.
- The texts of the capital declaration with the form. "married (questionnaire)" is written there also when the status came from the CRM card; that stays.
- The Hebrew names and notes of code checks and stages on the admin screens (`codeCheckEntries/`, `llmStages.ts`). They describe the platform to the admin and are not sent to a model.
- The words the client or the office wrote. They are data.

## Decisions

### 1. The input-safety rule: an own block of the type

`ownBlocks` gains the key `input_safety`. The formless profile sets it to a section read from `src/agents/capitalDeclarationFormless/prompt/conversation_input_safety.md`: the shared text without "תשובות השאלון, ". `buildUntrustedDataDoctrine` takes the text to use (the shared text by default) and keeps its handling of the last line, which names the platform sections.

The section id is `conversation_input_safety`, not `input_safety`. A section link with the id `input_safety` means the shared file for every type (CLAUDE.md "Section links"); a different id keeps that rule true, as `reply_contract` does for the annual report.

The file is an own block, not an own section of the template. `FORMLESS_OWN_SECTION_IDS` stays nine ids; the test that compares the files of the folder with that list adds the own block file.

A test asserts that the own text equals the shared text with the one phrase removed. So a change of the shared rule that is not made in the own file fails the test.

Alternative: a `{{client_content_kinds}}` variable in the shared file, filled per type. Rejected: the system instructions are a fixed text with one variable for the year, and the owner asked for own copies.

### 2. The vehicle tool: an own description in the formless folder

A new file `src/agents/capitalDeclarationFormless/tools.ts` exports `FORMLESS_TOOLS`: `CAPITAL_TOOLS`, where the tool whose shared name is in the map `FORMLESS_OWN_DESCRIPTIONS` gets the description of the map, passed through the same function that writes the long tool names (`inCapitalToolNames`). Today the map holds one entry, `state_vehicle`. Every other tool object of the list is the capital declaration's object itself.

The profile uses `FORMLESS_TOOLS`. The engine reads the tools from the profile everywhere (`ctx.tools`), so no other code changes. The tools tab of the agent type screen reads the list of the type and shows the own description.

Two tests: the own description equals the capital declaration's description with " or the questionnaire" removed; and every tool that is not in the map is the same object in both lists.

Alternative: replace the phrase in code when the list is built. Rejected: the text of the type would exist nowhere as a text a person can read and change, and the owner asked for an own copy.

### 3. CLIENT IDENTITY: the marital status names where it came from, for this type

`buildClientIdentitySection` writes "married (questionnaire)" for every type. The marital status is stored with no source. For a client of this type the only source is the CRM card (`crmIdentity.ts` reads the form columns and the CRM columns, and this type has no form columns).

The profile gains `maritalStatusSourceEn?: string` ("CRM card" for the formless type). `buildClientIdentitySection` takes the profile and writes "married (CRM card)" / "not married (CRM card)" when the field is set, and today's text when it is not. "CRM card" is the wording the same block already uses for the source of the spouse.

Alternative: store the source of the marital status. Rejected: a migration of meaning for one phrase, and it would change the text of the capital declaration.

### 4. The test client of a type with no form stores the spouse source "crm"

`testClient.ts` stores `nameSource: 'questionnaire'` and `idSource: 'questionnaire'` for a spouse the admin typed. The test client form stands for what the kickoff reads from monday. For a type whose clients fill no form (`clientFillsForm(profile)` is false) that is the CRM card, so the source is `'crm'`. This also changes a test client of the annual report type, where the stored source was wrong in the same way; its planner input then reads "name from CRM card".

### 5. The text security screen: one text, one variable for the kind of typed content

`SCREEN_PROMPT` opens with "תוכן שהקליד משתמש חיצוני (תשובות טופס או הודעת צ'אט)". The rest of it is the security rule itself and must stay one text for all types: a fix of the screen has to reach every type.

The phrase in the brackets becomes the variable `{{typed_content}}`. `buildInjectionScreenCall(content, typedContentHe?)` fills it. The default value is today's phrase, so the call of every other type and of the evals harness is the same characters as today. The profile gains `screenTypedContentHe?: string`; the formless profile sets "הודעת צ'אט". `screenInbound.ts` passes the value of the client's type through the screen context. The screen of form answers (`formIntake.ts`) never runs for this type.

The shared phrase is a constant in its own small file (`src/agents/shared/screenTypedContent.ts`). The variable has an entry in `STAGE_VARIABLES` and a meaning in `STAGE_PLACEHOLDER_MEANINGS`, as every variable of a stage has. It is a value the code passes as it is, like `tax_year`, so it has no value function. The stages tab shows the one text with the mark, and the example of the variable is the phrase of the agent type of the page.

Changed while building: the plan gave the value a function file in `promptValues/`. No function builds it: the value is a fixed phrase of the profile.

Alternative: an own copy of the whole screen text for the type. Rejected: it is a security text, and two copies of it will drift.

This is the one place where the type gets a variable and not an own copy. The reason is written in the docs.

### 6. The guard test builds what the model receives

A new test file collects, for the formless type, every platform text of a model call: the blocks of the system instructions; the JSON tool definitions (names, descriptions, parameter descriptions, enum values); a planner input built for a fictional client who is married with a spouse from the CRM card, with no message and no file; the instructions of the text screen and the file screen as the type gets them; the instructions of the file stages with the year sentence of the type; the instructions and the questions of the message judge; and the text of every planner check file, filtered to the checks listed for the type.

It fails when one of them holds "שאלון", "questionnaire" (any case) or "תשובות טופס", and names the text. The check files are read as source: a refusal text that holds the word must be proven unreachable for the type by a named entry in the test (today one: `checklist_tools_need_questionnaire`, with a test that a run of the type is not refused by it).

The old exception in `tests/capitalDeclarationFormless.test.ts` (the phrase removed before the search) is deleted.

### 7. The admin's variable notes become true for every type

`prompt.ts` holds Hebrew notes of the CLIENT IDENTITY variables for the admin's variables tab: "המצב המשפחתי של הלקוח, כפי שנקבע מהשאלון". The note is shown for every type. It is reworded to name both sources (the questionnaire, or the CRM card for a type with no questionnaire), and the list of values the variable can have gains the two CRM card texts. The note of the spouse variable already names the three sources and stays. The admin title of the text screen ("לטקסט: תשובות השאלון או הודעה של הלקוח") becomes "לטקסט שהלקוח הקליד". These are not model texts; they are changed so the admin page of the formless type says nothing false.

## Risks / Trade-offs

- The system instructions and the tool list of the formless type change once → its cached prompt is rebuilt once. No client is live on the type.
- Two own copies (the safety rule, the vehicle tool) can fall behind their originals → the tests of decisions 1 and 2 fail when the original changes alone.
- The security screen text of the formless type differs from the tested one by one phrase → the paid AI tests of the screen are run for the new phrase only after the owner says yes; without them the change still ships, since the rule text is unchanged.
- A test client of the annual report type changes its stored spouse source → only new test clients; no stored row is rewritten.
- The guard test reads check files as source text, so a comment with the word would fail it → the test reads string literals only.
