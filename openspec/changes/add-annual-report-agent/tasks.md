## 1. Pin the capital declaration behaviour

- [x] 1.1 Add fixtures + a test that pin, for the capital type, `buildSystemPrompt` for tax year 2025 and `toolJsonSchemas()` (names, order, schemas); verify the test passes on the unchanged code and `npm run typecheck` is clean
- [x] 1.2 Run the `planner` and `file_classification` evals for the capital type with the configured models and keep the result as the baseline; verify the report shows the run

## 2. Collector profile

- [x] 2.1 Add `src/agents/shared/collectorProfile.ts` (`CollectorProfile`, `registerProfile`, `profileFor`, `isCollectorType`) and `declarationOfCapital/profile.ts` holding today's catalog, prompt template, tool list, `intake: 'form'`, no questions, capital texts, all features on; verify a unit test resolves the capital profile and returns undefined for an unknown id
- [x] 2.2 Rename `CapitalDocumentType` to `CatalogDocumentType` and make the key lookups (`getCatalogType`, `papersOf`, `isInstitutionBound`, `isEmployerBound`, paper helpers) search every registered catalog; add a test that fails when two profiles share a type key; verify `tests/documentTypes.test.ts` still passes
- [x] 2.3 Make the catalog-listing call sites take the profile: `catalogSeedRows`, `buildTypeRequirementsSection`, the classifier type list and `YEAR_CONTEXT` in `analyzeFile.ts`, and the seed in `enrollDeclarationClient`; verify the 1.1 fixtures are still byte-identical
- [x] 2.4 Make `buildSystemPrompt`, `toolJsonSchemas`, `parseTurnCalls` and `toolUnavailableReason` read `profile.promptTemplate` / `profile.tools`; a tool outside the profile's list is rejected as unknown; verify the 1.1 fixtures and `tests/decisionTools.test.ts` pass
- [x] 2.5 Move the fixed Hebrew texts that name the work (closing message, decline acknowledgement, the accountant emails in `notifyAccountant.ts`, the team question email, the generic extraction prompt's year sentence) to `profile.workLabelHe` / `profile.yearContextHe`; verify existing tests of those texts pass with the capital profile unchanged
- [x] 2.6 Replace every `declaration_of_capital` check that means "the collector" with `isCollectorType` or the client's own type: `CLIENT_IMPORT_AGENT_TYPES`, `overdueScan.ts`, `handoffNoticeSend.ts`, `teamQuestionReminderSend.ts`, `plan.ts` (`getWaChannelState` call and the agent-type default), `adminPause.ts`, the two review-queue queries in `emails.ts`, `workspace.ts:620`; verify with a grep that the remaining matches outside `declarationOfCapital/` are comments, `DEFAULT_INSTANCE_NAMES` and the registry
- [x] 2.7 Gate `state_cost` / `state_vehicle` (and the prompt text about them) on `profile.features.chatStatedFacts`, and keep document fetch and company clarification behind their feature flags; verify a unit test shows the two tools absent for a profile with the feature off, and the 1.1 fixtures unchanged

## 3. Intake questions (engine)

- [x] 3.1 Add migration `093_client_answers.sql` and `src/db/queries/clientAnswers.ts` (`listForClient`, `upsert` returning the previous answer); verify `npm run db:migrate` applies it locally and a DB test upserts twice and reads one row
- [x] 3.2 Add the `record_answer` tool definition (flat: `question_key`, `answer`, `quote`) and the pure judge `judgeRecordAnswer` (unknown key → reason listing valid keys; quote not found in the sanitized inbound messages → reason; returns the message id); verify unit tests for the four spec scenarios (valid, invented quote, unknown key, withheld message)
- [x] 3.3 Add `applyRecordedAnswers` to `executeTurn` (upsert, audit `client.answer_recorded` with the previous answer, trace step `record_answer` in `toolStepDetails.ts`); verify a test run with two calls writes two rows, two audit entries and two steps
- [x] 3.4 Add `buildIntakeQuestionsSection` and place it after the documents section for a profile with questions; verify a prompt test shows seven questions with three answered / four unanswered, and that the capital prompt holds no such section
- [x] 3.5 Add `unansweredQuestions` to the `goal_complete` judge; verify a test refuses completion with one open question (reason names it) and accepts it when all are answered and the list is settled

## 4. The annual report type (backend)

- [x] 4.1 Create `src/agents/annualReport/` with `agentType.ts`, `catalog.ts` (seven `ar_*` placeholder types; the two fund types institution-bound and employer-bound), `questions.ts` (seven placeholder questions with `decides`), `prompt.md` (placeholder, marked as such on its first line; annual-report knowledge taken from `git show 08fc56b^:src/agents/annualReport/prompt.md`) and `profile.ts` (`intake: 'questions'`, `ANNUAL_REPORT_TOOLS`, document fetch and company clarification on, chat-stated facts off); verify a test reads seven questions for 2025 in the spec's order and the fourteen tools in the spec's order
- [x] 4.2 Extract the shared hook body into `collectorAgentDefinition(profile)` and build both `index.ts` definitions from it (both keep `maybeHandleOtpInbound`); register `annualReportAgent` (id `annual_report_assistant`) in `src/agents/registry.ts` and add `annual_report_assistant: 'דוח שנתי'` to `DEFAULT_INSTANCE_NAMES`; verify `listAgentTypes()` returns both and typecheck is clean
- [x] 4.3 Kickoff without a form: in `resolveDeclarationClient` read the form item and warn about a missing link only for `intake: 'form'`; skip `preResolveFromForm` otherwise; verify a test with a stubbed monday row enrolls an annual report client with seven unresolved rows, no `form_answers`, and no form warning in the log
- [x] 4.4 Let the collector router serve both types (handlers skip only for a non-collector type) and add `GET /clients/:id/answers` returning the rendered question list joined with the stored answers (404 for a type without questions; deleted and test clients under view-as as the other read routes); verify with a route test for an annual report client, a capital client and a deleted client
- [x] 4.5 Make the admin test client work for the type: `createTestClient` skips form intake when the profile has no form; verify creating a test client on an annual report instance yields a paused client with a held first draft request and seven unresolved rows
- [x] 4.6 Show the planner's prompt and tools per agent type on the LLM stages description (`llmStages.ts`); verify `tests/llmStages.test.ts` passes and `GET /api/admin/llm-stages` lists two planner variants

- [x] 4.7 List every table that references `clients(id)` and its delete rule, then add migration `094_annual_report_fresh_start.sql`: in one transaction capture the ids of the `annual_report_assistant` instances and of their clients, delete their `llm_calls`, `llm_usage_daily`, `anomaly_alerts` and `audit_events` rows (disable `audit_events_no_rewrite` for the delete and enable it again in the same transaction), write one `admin.annual_report_history_purged` audit event with the row counts, hard-delete every client (live or soft-deleted) of those instances with its child rows in dependency order, set those instances' `settings` to `'{}'`, clear first-version leftovers on the instance row (sender mailbox address, tax year), delete and enable no instance; verify on a copy of the local database that the row counts per table drop only for those clients, and with a DB test that enabling an instance that held first-version clients gives an empty roster and an empty deleted list, the accountant has one annual report instance, every instance is still disabled right after the migration, no `llm_calls` / `llm_usage_daily` / `audit_events` row of the old agent remains, a DELETE on `audit_events` is rejected again after the migration, and capital declaration clients, cost records and audit entries are unchanged
- [x] 4.8 Save the blob keys of the first-version clients' files in `blob_purge_queue` inside migration 094, and add the one-off script `scripts/purgeAnnualReportBlobs.ts` that, run once per environment after the migration, lists the queued keys and (with `--delete`) removes those blobs and empties the queue; verify on the local stack that it lists the queue and never deletes a key a live file row still uses

## 5. Website downloads

- [ ] 5.1 Word the names of `ar_form_106`, `ar_pension_provident` and `ar_study_fund` so the provider rules match, and add a test that runs every provider's `matchesRequiredDocument` over the seeded rows and over fund rows named with each supported company; verify the tax authority matches the 106 row and each fund site matches its company's pension and study fund rows and nothing else
- [ ] 5.2 Add `fetchTypeKey` to the profile and use it in `fetchedRows.ts`; verify a test where a take-everything site returns a study fund for an annual report client creates an `ar_study_fund` row, and the same test for a capital client still creates `study_fund`
- [ ] 5.3 Replace capital wording in the download texts of `providers.ts` (progress lines, WhatsApp confirmation, email subject and body, file labels) with `profile.workLabelHe` where they name the work; verify the capital texts are unchanged by snapshot and the annual report texts hold no "הצהרת הון"
- [ ] 5.4 Verify with unit tests on an annual report client that the WEBSITE DOWNLOADS section lists the matching sites, `document_fetch` is accepted, a fund row without a company is sent to company clarification first, and an inbound one-time code is routed to the download with no planner run
- [ ] 5.5 Run the tax authority Form 106 download against the mock for an annual report test client; verify the forms are delivered and tied to the Form 106 item

## 6. Web

- [ ] 6.1 Add `withFormLink` to `ClientImportSettings` (default true) and `withQuestionnaire` to `TestClientForm` (default true); verify the capital settings panel and test form render exactly as before
- [ ] 6.2 Add the answers API call to `web/src/api.ts` and `AnswersCard` (header "N of M", one card per question, answer / quote / date or "not answered yet", plain text only, jump control via `ctx.focusMessage`, refetch when `ctx.emails` changes, no edit controls); add a pure helper with a unit test for the header count and the unanswered state
- [ ] 6.3 Create `web/src/agents/annualReport.tsx` (tabs: conversation, dashboard, documents, questions, details, answers, cost, cost graph; settings panel with `withFormLink={false}`; test panel with `withQuestionnaire={false}`) and register it; add `agentAnnualReportName`, `agentAnnualReportDesc`, `tabAnswers` and the card's strings to all three locales in `i18n.tsx`; verify `npm run typecheck` and `npm run build:gui`
- [ ] 6.4 Show the supervision card on `AgentPage.tsx` for every collector type; verify in the local browser check (headless Playwright with a minted cookie) that the admin agent page of an annual report instance shows the review and first-message-approval switches

## 7. WhatsApp templates

- [ ] 7.1 Owner: create `annual_report_intro` (quick-reply, buttons `start` / `decline`), `annual_report_update` and `annual_report_finish` in the Twilio Content Template Builder with the bodies in design.md, and submit them to Meta; done when the three Content SIDs are in hand
- [ ] 7.2 Add migration `095_seed_annual_report_templates.sql` with the three SIDs, bodies copied verbatim from Twilio, `agent_type = 'annual_report_assistant'`, purposes `intro` / `reopen` / `handoff`; verify after `npm run db:migrate` that the admin template list shows them and a capital client's planner input lists none of them
- [ ] 7.3 Add a test that a missing intro for `annual_report_assistant` fails planning with the missing-purpose message and never offers a capital template

## 8. Evals and tests

- [ ] 8.1 Let a `planner` eval case name its agent type (default capital) and add five annual report cases: first free-form message asks the questions; an answer is recorded and its document settled in one run; a "no" answer makes the item not required; `goal_complete` is not called with an open question; a download is offered for a pending Form 106 item and started only after the client agrees; verify with the evals harness on the configured planner model that the five pass
- [ ] 8.2 Re-run the capital `planner` and `file_classification` evals and compare with the 1.2 baseline; verify no case flipped
- [ ] 8.3 Run the full unit suite, `npm run test:db` and `npm run typecheck`; verify all pass

## 9. End-to-end check and docs

- [ ] 9.1 On the local dev stack (the user runs `npm run dev`): enable the type for the test accountant, add an admin test client, resume it, answer two questions from the test phone, send one file; verify the intro (or the loud missing-template failure before 7.2), the two answers on the answers tab, the settled items on the documents tab and an `ask_team` question on the questions tab
- [ ] 9.2 Update `docs/agents.md` (two agent types, the collector profile, the engine folder name, the "Adding an agent type" checklist, the answers table and tab, downloads for both types) and `docs/pipeline.md` (`judgeRecordAnswer`, `applyRecordedAnswers`, `unansweredQuestions`, `buildIntakeQuestionsSection`); verify every new junction function is listed once
