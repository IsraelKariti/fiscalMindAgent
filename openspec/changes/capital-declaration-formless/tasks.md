## 1. Profile and registration

- [x] 1.1 Extend `CollectorProfile` (`src/agents/shared/collectorProfileTypes.ts`): `intake` gains `'conversation'`, new fields `work: 'capital_declaration' | 'annual_report'` and optional `templatesFrom`; set `work` on the two existing profiles. Verify: `npm run typecheck` passes and `tests/capitalPins.test.ts` passes with no fixture change.
- [x] 1.2 Create `src/agents/capitalDeclarationFormless/agentType.ts`, `profile.ts` and `index.ts` (design, decision 1), with the capital declaration's catalog and tool list as the same objects. Verify: a new `tests/capitalDeclarationFormless.test.ts` asserts the profile's fields, `profile.catalog === CAPITAL_DOCUMENT_CATALOG` and `profile.tools === CAPITAL_TOOLS`.
- [x] 1.3 Register the type in `src/agents/registry.ts`, `src/agents/collectorTypes.ts` and the `PROFILES` map of `shared/collectorProfile.ts`; add the Hebrew default name and the 14-day window in `src/db/queries/agentInstances.ts`. Verify: `tests/collectorProfile.test.ts` is updated to three types and passes (id list equals the profiles; no two catalogs share a key still holds).
- [x] 1.4 Change `llmStagesOfAgentType` so every type whose intake is not `'form'` has no questionnaire mapping stage. Verify: a test asserts the stage list of the new type equals the capital declaration's without `questionnaire_schema_mapping`, and the annual report's list is unchanged.

## 2. No form anywhere

- [x] 2.1 Read every `intake === 'form'` branch (`kickoff.ts`, `prompt.ts` layout and `buildPrompt`, `testClient.ts`, `src/api/workspace.ts`, `evals/stages.ts`) and confirm the new value takes the no-form side; fix any place that assumes two values. Verify: a test builds the planner input for a client of the new type and asserts it holds no `SUBMITTED QUESTIONNAIRE` section and opens with `DOCUMENT TYPE REQUIREMENTS`.
- [x] 2.2 Kickoff: a row of the new type with a stored form link column reads no form item, stores no `form_answers`, and logs no missing-link warning. Verify: the decision is one function, `formItemOfRow`, and its test asserts that a row of the new type that links a form item gives no item to fetch and no warning; a new client of the type gets 17 unresolved lines (`catalogSeedRows`).
- [x] 2.3 Test client: the route stores no questionnaire answers for the new type even when the request carries some. Verify: a test of `testClient.ts` for the new type.
- [x] 2.4 `documentFetch/deliver.ts`: test `profile.work === 'capital_declaration'` instead of the type id. Verify: the existing delivery tests pass, and a new case shows the filter runs for the new type and not for the annual report.

## 3. Instructions of the type

- [x] 3.1 Create `src/agents/capitalDeclarationFormless/prompt/index.ts`: the section list of design decision 3, own files from this folder and the other sections taken from `CAPITAL_PROMPT_SECTIONS` by id. Verify: a test asserts the order of the ids, and that each shared section is the same object as the capital declaration's.
- [x] 3.2 Write `prompt/interview.md`: the interview rules of design decision 4, then the paragraph that explains the input without a questionnaire. Verify: the section opens with a `**bold title**` and `tests/promptSections.test.ts` passes for the new type.
- [x] 3.3 Write the eight own copies (`document_list`, `household`, `action_1_clarify`, `proven_facts`, `action_1b_update_list`, `scheduled_message`, `website_downloads`, `message_wording`), each the capital declaration's text with the questionnaire removed and, in `action_1_clarify` and `message_wording`, one subject per message instead of a small group of questions. Verify: a test asserts the system instructions of the new type hold no "שאלון" and do hold the title of the interview section.
- [x] 3.4 Add the new type to `tests/promptSections.test.ts` (its folder holds exactly the files its list names as own). Verify: the test passes, and fails when a stray `.md` file is put in the folder.
- [x] 3.5 Check the blocks the code appends (`platformSectionNames`, the untrusted-data doctrine) name no submitted questionnaire section for the new type. Verify: a test on `buildSystemPrompt(2025, now, profile)` of the new type.
- [x] 3.6 Add the third `planner` prompt variant in `src/llm/llmStages.ts`. Verify: `tests/agentTypeStages.test.ts` (or the test that covers the stage descriptions) passes with the new variant listed.
- [x] 3.7 Confirm `scripts/copyPromptAssets.mjs` copies the new `prompt/` folder. Verify: `npm run build` ends with the `.md` files under `dist/src/agents/capitalDeclarationFormless/prompt/`.

## 4. Templates

- [x] 4.1 Add the function that returns the templates of a profile (own type, unscoped, plus the `templatesFrom` purposes) and use it in `plan.ts`, `handoffNoticeSend.ts` and `weeklyReminderSend.ts`. Verify: a unit test with rows of three types shows the new type gets the capital declaration's `reopen` and `handoff`, never its `intro`, and the capital declaration never gets the new type's `intro`; the existing `tests/collectorProfile.test.ts` template cases pass.
- [ ] 4.2 Owner step: create `capital_declaration_formless_intro` in the Twilio Content Template Builder (3 variables, quick reply, buttons `start` and `decline` with the text "העברה ישירות למשרד"; draft text in design.md, decision 5) and give the Content SID after Meta's approval. Verify: the template shows as approved in Twilio.
- [ ] 4.3 Write the seed migration for the intro template with the owner's SID and the body copied from Twilio (pattern of migrations 072 and 108). Verify: `npm run db:migrate` runs twice with no error, and the template is listed under the new type on the admin templates screen.

## 5. Settings, checks and admin description

- [x] 5.1 Migration 124: copy the capital declaration's model, backup model and cache lifetime rows to the new type (without the questionnaire mapping stage) and set its judge mode to `record_only`, all with `ON CONFLICT DO NOTHING`. Verify: after `npm run db:migrate`, `tests/agentTypeModelsDb.test.ts` (extended) reads the same model for every stage of both types.
- [x] 5.2 Code checks: add the id to `CheckAgentType`, make the three `CAPITAL_ONLY` lists name both capital declaration ids, keep the questionnaire mapping entries on `declaration_of_capital`. Verify: `tests/codeChecks.test.ts` and `tests/agentTypeChecks.test.ts` pass, and a new case asserts the checks of the new type equal the capital declaration's without the questionnaire mapping group.
- [x] 5.3 `shared/agentTypeDescription.ts` and `web/src/api.ts`: the third intake value (the agent type screen draws no intake line; the Hebrew description of the type in `web/src/i18n.tsx` says it). Verify: a test of `describeAgentType` for the new type (`tests/capitalDeclarationFormless.test.ts`); the screen `#/agents/capital_declaration_formless` opening with every tab is part of the live check 9.1.
- [x] 5.4 Go through every test that lists the agent types (`tests/agentTypeTools.test.ts`, `agentTypeDocuments`, `agentTypeFunctions`, `stageVariables`, `plannerInputLayout`, `modelSettings`, `messageJudge`, `accessRules`, `adminRoute`) and add the new type where the list is meant to be complete. Verify: `npm test` passes.

## 6. Web

- [x] 6.1 Create `web/src/agents/capitalDeclarationFormless.tsx` (design decision 8) and register it in `web/src/agents/registry.ts`. Verify: the web typecheck and build pass; the look of the workspace (the capital declaration's tabs without the questionnaire tab, no form link column) is part of the live check 9.1.
- [x] 6.2 Add the name "הצהרת הון ללא שאלון" and a description to `web/src/i18n.tsx` (one locale). Verify: the web typecheck passes; the name in the admin panel is part of the live check 9.1.
- [x] 6.3 Run `npm run check:permission-sample` and `tests/drawnPermissions.test.ts`; add the type to the sample fixtures only if a check asks for it. Verify: both pass.

## 7. AI test cases

- [x] 7.1 Add the id to the `agent_type` unions of `evals/stages.ts` and confirm a case of the new type runs through `evals/capitalRun.ts` with the new profile's prompt. Verify: the code-judged planner tests (`tests/` that load the eval cases) pass.
- [x] 7.2 Add the eight planner cases of design decision 9 to `evals/cases/planner.json`. Verify: the cases load and validate without a model call.
- [ ] 7.3 Ask the owner for a yes, then run the planner AI tests of the new type on the configured models and fix the instructions by the results. Verify: the report shows every case of the new type, and the owner saw the cost before the run.

## 8. Docs

- [x] 8.1 `docs/agents.md`: a third column in the collector profiles table, the new intake value, the shared and own prompt sections with the rule for changing a copied section, the shared templates, and the checklist for a collector type. Verify: the doc names every new file and field.
- [x] 8.2 `docs/pipeline.md`: the no-form start and the interview in the conversation, with the functions that already carry them. Verify: every junction the doc adds names one existing function.
- [x] 8.3 `CLAUDE.md`: the section, tool, document type, stage and code check link rules for `capital_declaration_formless` (a section is the file of the new folder when it exists there, else the capital declaration's). Verify: each link kind of the new type resolves to a file by the written rule.

## 9. Live check

- [ ] 9.1 On the dev stack (the owner runs it): enable the type for the local accountant, create an admin test client, and walk one conversation step by step with the owner: intro, start button, three answers (a no, a yes with a count, two subjects at once), one file in the middle, one reminder. Verify: each message asks about at most one subject, the documents tab shows each decision with its quote, and the trace holds no questionnaire mapping call.
- [x] 9.2 Run `npm run typecheck` and `npm test`, then commit per the Git workflow. Verify: both pass and `tests/capitalPins.test.ts` fixtures are unchanged in the diff.
