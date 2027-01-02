## 1. The input-safety rule of the type

- [x] 1.1 `CollectorProfile.ownBlocks` gains the key `input_safety`; `buildUntrustedDataDoctrine` takes the text to use; `systemPromptBlocks` passes the own text of the profile. Verify: the system instructions of the capital declaration and of the annual report are the same characters as before (`tests/capitalPins.test.ts` and the annual report pin pass with their stored files unchanged).
- [x] 1.2 Add `src/agents/capitalDeclarationFormless/prompt/conversation_input_safety.md` (the shared text without the questionnaire answers) and set it in the formless profile. Verify: a test asserts the own text equals the shared text with the one phrase removed, and that the system instructions of the type hold no "שאלון".
- [x] 1.3 `agentTypeDescription.ts`: the input-safety block of the type is shown with the id `conversation_input_safety`. Verify: the description of the type names the own file, and the test that compares the files of the folder with the own sections counts the own block file.

## 2. The vehicle tool of the type

- [x] 2.1 Add `src/agents/capitalDeclarationFormless/tools.ts` (`FORMLESS_OWN_DESCRIPTIONS`, `FORMLESS_TOOLS`) and use it in the formless profile. Verify: a test asserts the same fifteen names, order and parameters as `CAPITAL_TOOLS`; every tool but the vehicle tool is the same object; the vehicle description equals the capital declaration's with " or the questionnaire" removed.
- [x] 2.2 Update the tests that assert the two lists are one object (`tests/capitalDeclarationFormless.test.ts`). Verify: `npm test` passes; `tests/capitalToolNames.test.ts` and the capital pins are unchanged.
- [x] 2.3 Check the tools tab data of the type (`agentTypeDescription.ts`) shows the own description. Verify: a test reads the description of the type and finds no "questionnaire" in its tools.

## 3. CLIENT IDENTITY and the test client

- [x] 3.1 Profile field `maritalStatusSourceEn`; `buildClientIdentitySection` takes the profile. Set "CRM card" for the formless type. Verify: a test builds the block for a married formless client and reads "married (CRM card)"; the same client of the capital declaration type reads "married (questionnaire)" as today.
- [x] 3.2 `testClient.ts`: the spouse source of a test client is `'crm'` for a type whose clients fill no form. Verify: a test creates the stored fields for the formless type and for the annual report type and reads `'crm'`; for the capital declaration type it reads `'questionnaire'`.
- [x] 3.3 Reword the admin note of the marital status variable in `prompt.ts` so it is true for every type, and add the two CRM card texts to its list of values (the note of the spouse variable already names the three sources). Verify: the variables tab data of the formless type holds no sentence that says the status comes from the questionnaire only.

## 4. The text security screen

- [x] 4.1 `SCREEN_PROMPT` gets the variable `{{typed_content}}`; `buildInjectionScreenCall(content, typedContentHe?)` fills it, with today's phrase as the default (`src/agents/shared/screenTypedContent.ts`). Add its entry in `STAGE_VARIABLES` and its meaning in `STAGE_PLACEHOLDER_MEANINGS`. Verify: a test asserts the built instructions with the default are the same characters as the text before the change.
- [x] 4.2 Profile field `screenTypedContentHe`; the formless profile sets "הודעת צ'אט"; `screenInbound.ts` passes it through the screen context. Verify: a test builds the screen call of a formless client's message and finds no "טופס" in its instructions; the call of a capital declaration client is unchanged.
- [x] 4.3 The stages tab shows the phrase of the agent type of the page as the example of the variable, and the admin title of the text screen names no questionnaire (`llmStages.ts`, the sample fixture of the admin screens). Verify: the stage description of the formless type holds the formless phrase.
- [ ] 4.4 Ask the owner before any paid AI test of the screen with the new phrase (`npm run evals` needs a yes). Verify: the owner's answer is written in this task line.

## 5. The guard test

- [x] 5.1 Add `tests/formlessModelTexts.test.ts` and list it in the `test` script of `package.json`: it collects every platform text of a model call of the type (design, decision 6) and fails for "שאלון", "questionnaire" or "תשובות טופס". Verify: the test passes; it fails when the own safety file is pointed back at the shared text (tried once by hand, then reverted).
- [x] 5.2 The refusal texts: the test lists `checklist_tools_need_questionnaire` as the one check text with the word, and asserts that a list tool call of a run of the type is not refused by it. Verify: the test fails when a second check text with the word is added without an entry.
- [x] 5.3 Delete the old exception of `tests/capitalDeclarationFormless.test.ts` (the phrase removed before the search). Verify: that test asserts no "שאלון" in the whole system instructions.

## 6. Docs

- [x] 6.1 `docs/agents.md`, the formless section: what the type shares and what it owns (the own safety rule, the own tool description, the screen variable, the source of the marital status), and the rule for the future. Verify: the section names each file.
- [x] 6.2 `CLAUDE.md`: "Section links" (the id `conversation_input_safety`), "Tool links" (the list of the type is the capital list with own descriptions in `capitalDeclarationFormless/tools.ts`; a change of a capital description that has a formless copy is made in both files), "Stage links" (the screen variable). Verify: each of the three paragraphs is updated.

## 7. Checks and commit

- [x] 7.1 `npm run typecheck`, `npm test`, `npm run test:db`, `npm run build`. Verify: all pass, and the pinned files of the capital declaration and the annual report are unchanged in `git status`.
- [x] 7.2 Commit and push per the Git workflow of the repo.
