## Context

See proposal.md for the motivation. What the code looks like today:

- The registries (`src/agents/registry.ts`, `web/src/agents/registry.ts`), `agent_instances` and the per-instance client model are generic. Only `declaration_of_capital` is registered.
- The whole collector engine lives in `src/agents/declarationOfCapital/` (about 15,000 lines: `plan.ts`, `prompt.ts`, `decisionTools.ts`, `decisionSchema.ts`, `decisionJudge.ts`, file intake, verification, kickoff, decline, notices, team questions, daily scans). It is not parameterized by agent type. It reads the capital catalog directly (19 files import `catalog.ts`), loads one `prompt.md`, exports one fixed tool list, and carries Hebrew texts that say "הצהרת ההון".
- About ten places outside the folder name the type id to mean "the collector": `CLIENT_IMPORT_AGENT_TYPES`, `overdueScan.ts`, `handoffNoticeSend.ts`, `teamQuestionReminderSend.ts`, `plan.ts:1675`, `orchestration/adminPause.ts`, two queries in `db/queries/emails.ts`, `api/workspace.ts:620`, `web/.../AgentPage.tsx:507`, the web registry fallback.
- Pieces that are already per type: `wa_templates.agent_type` + `listForAgentType`, `manualKickoff` / `whatsappOnly` flags read by the kickoff route and the import scan, `agent_fields` JSONB, the usage analytics keyed by type.
- The capital flow already has a chat interview: the catalog is seeded as `unresolved` rows and the planner settles each with a quote-checked `set_required`. The prefilled form only pre-settles rows before the first message. The new type is that interview without the form, plus a first-class record of the answers.
- Planner prompt caching depends on the tool list and the system prompt being byte-stable per request shape (openspec `planner-static-tool-list`, `planner-prompt-caching`).
- The retired `annual_report_assistant` type (migration 041) left disabled instance rows with their clients. The registries ignore unknown ids, so those rows are invisible today; registering the id again makes them visible.

## Goals / Non-Goals

**Goals:**
- A second collector type that shares one engine with the capital declaration type; a fix in the engine reaches both.
- Zero behaviour change for capital declaration clients, provable by tests (tool list, system prompt, extraction requests identical).
- Placeholder content (prompt, questions, catalog) isolated in one folder, so the later "real instructions" change touches content files only.
- Answers stored as structured rows, shown in a tab.

**Non-Goals:**
- Moving the engine out of `declarationOfCapital/` into a neutral folder. It would touch every import in the repo and all the docs for no behaviour gain; it can be a later refactor.
- New download sites, per-type extraction modules, cost or vehicle statements for the new type.
- Editing answers by hand in the UI.
- Converting first-version clients to the new model. They are deleted, not migrated.

## Decisions

### 1. One annual report agent: the id stays `annual_report_assistant`
The owner wants one annual report agent in the system, and this change is its next version, not a second agent. So the type is registered again under the id it always had. Consequences, all wanted:

- `enableInstance` upserts on `(user_id, agent_type)`, so enabling the type for an accountant who had the first version switches the same row on. One agent per accountant, and usage history (`llm_usage_daily`, `llm_calls`) continues under one id.
- The first version's clients are not usable by the new engine (email-keyed, no phone key, free-form document rows with no `type_key`, no tax year on `agent_fields`), and the owner does not want their history. Migration `094_annual_report_fresh_start.sql` hard-deletes every client (live or soft-deleted) whose instance has `agent_type = 'annual_report_assistant'`, and sets those instances' `settings` to `'{}'`. Most child tables cascade from `clients`; a few reference it without `ON DELETE CASCADE`, so the migration deletes those children first, in dependency order, inside one transaction. Every table that references `clients(id)` turned out to cascade, so no child table needs its own delete; the migration saves the blob keys of those clients' files in a small table `blob_purge_queue`, and `scripts/purgeAnnualReportBlobs.ts` removes the blobs after the migration (deploys run migrations on their own, so a script that had to run before the migration could be missed). The instance rows themselves are kept (the standing rule: never delete an `agent_instances` row) and none is enabled by the migration. Soft delete was considered and rejected: it keeps data nobody wants and shows the old clients in the admin's deleted list. Update 2026-12-06: the script ran on the sandbox and on production (0 keys queued in both) and was removed afterwards; the empty `blob_purge_queue` table stays.
- The owner also wants the first version's cost records and logs gone. The same migration deletes, for those instances and clients: `llm_calls` rows, `llm_usage_daily` rows, `audit_events` rows (they are also the conversation steps) and the `anomaly_alerts` raised from them. The rows are selected by `agent_instance_id` / `client_id` of an `annual_report_assistant` instance, captured into temporary id lists **before** the clients are deleted, because `audit_events` holds plain ids with no foreign key (migration 036).
- `audit_events` is append-only by a database trigger (`audit_events_no_rewrite`, migration 031) that rejects every DELETE. The migration disables that trigger, deletes the selected rows and enables it again, all in the one transaction, so the table is never writable-without-guard outside the migration. This is a deliberate one-time exception to the immutable audit log, made on the owner's decision; the migration writes one new audit event `admin.annual_report_history_purged` with the row counts per table, so the log itself records that rows were removed.
- Not deleted: application log files on Azure. They are not in the database, they hold no selectable per-agent records, and they expire on their own.
- The migration must run before the type is registered in a deploy that an admin could act on; both ship in the same release, and migrations run first in the deploy flow.
- The platform has no real customers, so the deleted clients are old test data.

Alternative considered: a new id `annual_report` beside the retired one. It needs no cleanup migration, but it leaves two annual report agents in the data and in the usage pages forever. Rejected on the owner's decision.

The code names follow the product, not the id: folder `src/agents/annualReport/`, constant `ANNUAL_REPORT = 'annual_report_assistant'`.

**Why the retired agent is not the base.** Its code no longer exists in the tree: commit `08fc56b` (2026-07-31) deleted `src/agents/annualReport/` (about 830 lines: `plan.ts`, `decide.ts`, `decisionSchema.ts`, `prompt.ts`, `prompt.md`, `router.ts`, `notifyAccountant.ts`) and its UI file. It was a thin layer on the document collector engine of that time, and that engine has since been removed and rebuilt inside `declarationOfCapital/`. The old code therefore has none of what this change asks for: WhatsApp-only clients keyed by phone, the monday kickoff with the CRM link and the tax advisor, template purposes, the planner tool loop, file splitting and verification, the collection window, decline and handoff, team questions, website downloads through the current runner, admin review. Restoring it would mean rewriting each of those parts against an engine that is gone. What is still useful is its content: `git show 08fc56b^:src/agents/annualReport/prompt.md` (105 lines of annual-report instructions for an interview-based collector). The placeholder `prompt.md` takes its annual-report knowledge from that file (decision 4).

### 2. One engine, a per-type "collector profile"
A new `CollectorProfile` object describes what differs between collector types. The engine asks for the profile of the client's agent type instead of importing capital constants.

```
src/agents/shared/collectorProfile.ts     the interface + profileFor(agentType) + isCollectorType(agentType)
src/agents/declarationOfCapital/profile.ts   capital profile (today's constants, unchanged values)
src/agents/annualReport/profile.ts           annual report profile
```

Fields of the profile:

- `agentType`
- `catalog` — the document types (`CapitalDocumentType[]`; the interface is renamed `CatalogDocumentType`, same shape)
- `promptTemplate` — the loaded `prompt.md`
- `tools` — the fixed, ordered tool list of the type
- `intake` — `'form'` (capital) or `'questions'` (annual report)
- `questions` — the intake questions (empty for capital)
- `workLabelHe(taxYear)` — the phrase fixed texts use ("הצהרת ההון" / "הדוח השנתי לשנת 2025")
- `yearContextHe` — the sentence the file-reading prompts use for the year rule (31.12 valuation date vs "documents of tax year X")
- `features` — `documentFetch`, `companyClarification` (both true for annual report), `chatStatedFacts` (cost / vehicle; false for annual report)
- `fetchTypeKey(capitalTypeKey)` — the document type of this profile that a downloaded fund document belongs to (decision 11)

`profileFor` takes the type id from `ctx.instance.agent_type` (or the client's instance). The registry of profiles is a small map in `collectorProfile.ts`, filled by the two profile files. `isCollectorType(id)` = a profile exists; it replaces every `=== 'declaration_of_capital'` check listed in Context.

Alternatives considered:
- **Copy the folder** into `annualReport/`. Fast, but two 15,000-line engines drift apart at the first bug fix. Rejected.
- **Move the engine to `src/agents/collector/`** first. Cleaner names, far larger diff. Deferred (Non-Goal).

### 3. Document type keys are unique across all profiles
Many engine functions look a type up by key with no agent type in reach (`getCatalogType(key)`, `papersOf`, `isInstitutionBound`, `documentTypeSpec`). Threading the profile through all of them is the bulk of the cost of decision 2. Instead: every annual-report key carries the prefix `ar_` (`ar_form_106`), a unit test fails when two profiles share a key, and the key lookups search all catalogs. Only the places that **list** a catalog take the profile: seeding (`catalogSeedRows`), `buildTypeRequirementsSection`, the classifier's type list in `analyzeFile.ts`, and `llmStages.ts`. Keys are frozen once shipped, so the prefix stays when the real list arrives.

Verification needs no work: `documentTypeSpec` already returns the generic module for a key it has no module for.

### 4. The annual report folder holds content only
```
src/agents/annualReport/
  agentType.ts     ANNUAL_REPORT = 'annual_report_assistant'
  catalog.ts       seven placeholder types (ar_form_106, ar_rental_contract, ar_form_867,
                   ar_pension_provident, ar_study_fund, ar_donation_receipts, ar_other);
                   the two fund types are multi-instance, institution-bound and
                   employer-bound like their capital twins; none has papers
  questions.ts     seven placeholder questions: { key, textHe, decides: typeKey[] }
  prompt.md        placeholder prompt, first line marks it as a placeholder
  profile.ts       the profile
  index.ts         AgentTypeDefinition: the capital definition's hooks, id and seed swapped
```
`index.ts` reuses `planFollowUp`, `analyzeInboundFile`, `screenInboundMessage`, the decline handling, `startCollectionWindow`, `reverifyCollected` and `buildRouter` from the engine folder. It keeps `maybeHandleOtpInbound` (downloads are on). The shared hook body moves into one function `collectorAgentDefinition(profile)` so the two `index.ts` files stay a few lines each.

The placeholder prompt is written in the structure of the capital `prompt.md` (role, hard limits, goal, WhatsApp conduct, the actions and their tools) with the capital-specific knowledge removed and the annual-report knowledge of the retired agent's `prompt.md` (git `08fc56b^`) put in its place, rewritten for WhatsApp and the current tools. It keeps every platform rule the engine relies on (template use when the window is closed, one question to the team at a time, quote rules, the `wait` tool), because those are engine contracts, not business instructions.

### 5. Answers: a table and one new tool
Migration `093_client_answers.sql`:

```
client_answers(
  id uuid pk,
  client_id uuid not null references clients(id) on delete cascade,
  question_key text not null,
  answer text not null,
  quote text not null,
  message_id uuid null references emails(id) on delete set null,
  created_at, updated_at,
  unique (client_id, question_key)
)
```
A table follows the documented rule (relational per-agent data gets its own table keyed by `client_id`) and gives each answer a link to its message. `agent_fields` JSONB was considered (no migration, like `form_answers`) and rejected: concurrent JSONB writes to one row need care, and the tab wants the message link and dates.

Tool `record_answer { question_key, answer, quote }`, non-terminal, flat (every provider accepts it). One named function per step, listed in `docs/pipeline.md`:
- `judgeRecordAnswer` (pure, `decisionJudge.ts`) — key is in `profile.questions`; quote is found by the same sanitized-substring search `set_required` uses, which also returns the message id.
- `applyRecordedAnswers` (`plan.ts`, inside `executeTurn`) — upsert, audit `client.answer_recorded` (`{questionKey, answer, previousAnswer?}`), trace step `record_answer` (details in `toolStepDetails.ts`).
- `unansweredQuestions` — the gate `goal_complete` asks; refusal reason lists the open keys.
- `buildIntakeQuestionsSection` (`prompt.ts`) — the planner section, placed after the documents section among the stable sections (answers change rarely, so the cache prefix before it survives).

The answer does **not** settle documents in code. The planner calls `set_required` / `add_instance` for the types the question decides, each with its own quote, in the same turn. This reuses the audited path and needs no structured yes/no parsing while the question list is still a placeholder. A code rule ("answer no → not required") can be added with the real list if the planner proves unreliable.

### 6. Per-type tool lists, capital list untouched
`decisionTools.ts` keeps `DECISION_TOOLS` as the capital list, in today's order. A second constant `ANNUAL_REPORT_TOOLS` is built from the same tool definitions (terminal five, `ask_team`, `mark_collected`, `tie_file`, `set_required`, `add_instance`, `retire_document`, `set_company`, `document_fetch`) plus `record_answer` as the last tool. `toolJsonSchemas(profile)` and the parser read `profile.tools`. A tool not in the profile's list is an unknown tool. A test pins `toolJsonSchemas(capitalProfile)` against a stored fixture so the capital cache prefix cannot move by accident. The two types get separate provider caches, which is expected: their system prompts differ anyway.

### 7. Enrollment without a form
`resolveDeclarationClient` already works when the form link is missing (it warns and continues). Changes: the warning and the form read run only when `profile.intake === 'form'`; `preResolveFromForm` in the kickoff route is skipped otherwise; `enrollDeclarationClient` seeds `profile.catalog`. Spouse cells are still read from the CRM card (the generic identity check uses the spouse). The settings schema is shared; `formLinkColumnId` simply stays unset. Web: `ClientImportSettings` gets `withFormLink` (default true); the annual report UI passes `false`.

Tax year stays per client from the board row (`agent_fields.tax_year`, `capitalClientTaxYear`). `collectsTaxYear: false`.

### 8. Templates
Three rows scoped `agent_type = 'annual_report_assistant'`. `listForAgentType` already isolates types; the handoff scan and `plan.ts:1675` stop passing the capital constant and pass the client's type. Proposed bodies for the owner to create in Twilio (Utility, Hebrew):

- `annual_report_intro` (quick-reply, buttons `start` / `decline`, 3 variables):
  "שלום {{1}},
  כאן העוזר הדיגיטלי של משרד רואה החשבון {{2}}.
  המשרד מתחיל בהכנת הדוח השנתי שלך לשנת המס {{3}}.
  כדי לחסוך לך זמן, נוכל לעבור יחד כאן בוואטסאפ על כמה שאלות קצרות ולרכז את המסמכים הנדרשים, בצורה מאובטחת ובקצב שלך.
  מעדיף/ה להעביר את המסמכים ישירות לצוות המשרד? אין בעיה, אנחנו לשירותך בכל דרך שנוחה לך."
- `annual_report_update` (text, 2 variables):
  "שלום {{1}}, כאן העוזר הדיגיטלי של משרד רואה החשבון {{2}}.
  נשמח להמשיך מהנקודה שבה עצרנו באיסוף המסמכים לדוח השנתי.
  כשנוח לך — השב לי כאן שאתה מוכן, ונמשיך."
- `annual_report_finish` (text, 3 variables):
  "שלום {{1}},
  תקופת איסוף המסמכים לדוח השנתי כאן בוואטסאפ הסתיימה, והשיחה כאן נסגרה.
  המסמכים שהתקבלו מועברים להמשך טיפול אצל יועץ/ת המס {{2}}.
  לשאלות או להעברת מסמכים נוספים אפשר לפנות במייל {{3}}.
  תודה רבה על שיתוף הפעולה!"

Migration `095_seed_annual_report_templates.sql` is written only after the SIDs exist, in the same form as migrations 064 / 072 / 084. Until then the type can be enabled and clients enrolled, and planning fails loudly on the missing intro (existing behaviour).

### 9. Web
`web/src/agents/annualReport.tsx` reuses the same tab components. Tabs: conversation, dashboard, documents, questions, details, **answers**, cost (admin), cost graph (admin). No questionnaire tab.

`AnswersCard` loads `GET /api/agents/:agentId/clients/:id/answers` (added to the collector router; `clientScope(req)` + `includeDeleted` like the other read routes; refused with `next('router')` for a type without questions). The response is the question list rendered for the client's tax year joined with the stored rows, so the web holds no copy of the questions. The card refetches when `ctx.emails` changes, which the existing live stream already triggers after every planner run. The jump control calls `ctx.focusMessage(messageId)`.

The tab is visible to the accountant and staff, not admin-only: the office prepares the report from these answers. Making it admin-only later is one flag (`adminOnly: true`).

`TestClientForm` gets `withQuestionnaire` (default true); the annual report test panel passes `false`. The web registry fallback (`getAgentUI`) stays the capital UI for unknown ids.

### 10. Admin supervision applies to both types
`isSupervised` (`adminPause.ts`), the review queue queries and the supervision card on `AgentPage.tsx` switch to `isCollectorType`. A new type in a placeholder state is exactly where admin review of drafts is wanted.

### 11. Website downloads work for both types
The download machinery (`documentFetch/`: providers, runner, session tracker, delivery, OTP routing, site-access routes) is keyed by client and provider, not by agent type. A site is offered when a list item's **name** matches the provider's rule (`matchesRequiredDocument`: "106" for the tax authority; the company name plus the fund words for the fund sites). So downloads work for the new type once its item names follow the same wording. Three things are tied to the capital type and change:

- **Item names.** The names of `ar_form_106`, `ar_pension_provident` and `ar_study_fund` use the words the provider rules look for ("106", "פנסיה" / "גמל", "השתלמות"); the company gets into the name through the existing company clarification (`set_company`, `companySplit.ts`), which is why that feature and tool stay on. A test runs every provider's `matchesRequiredDocument` against the seeded and company-named annual report rows.
- **Rows created by a download.** `FetchDocumentType.catalogTypeKey` names a capital type (`pension_provident`, `study_fund`), and `fetchedRows.ts` creates a row of that type for a site that takes every document. `fetchedRows.ts` asks `profile.fetchTypeKey(key)` instead: identity for capital, `pension_provident → ar_pension_provident`, `study_fund → ar_study_fund` for annual report.
- **Texts and wiring.** The delivery texts and progress lines in `providers.ts` are checked for capital wording and take `profile.workLabelHe` where they name the work; `documentFetchWorker`, the session expiry and the WEBSITE DOWNLOADS section already work per client.

The tax authority provider gives every employer's Form 106 in one login and counts them all toward the 106 items; that fits the annual report directly. It needs the client's portal credentials (`client_portal_credentials`), exactly as today.

The fund sites download "annual report and tax certificates". The capital extraction modules demand the capital-declaration certificate title; the annual report types use the generic checks, so the same downloaded file is accepted on its type and owner.

## Risks / Trade-offs

- [Registering the old id makes old rows visible to the new engine] → Migration 094 deletes the old clients and clears the old settings before any instance can be enabled; a DB test enables an instance that held first-version clients and asserts an empty roster, no scheduled job and no planner call.
- [Deleting from the audit log weakens its "nothing is ever removed" guarantee] → One-time, scoped to the retired agent's ids, done only inside the migration with the trigger restored in the same transaction, and recorded by its own audit event. A test asserts the trigger rejects a DELETE again after the migration.
- [Cost totals of past months drop by the first version's spend] → Wanted by the owner; the provider's own billing console keeps the true totals.
- [The delete is permanent and runs on production at deploy] → The `WHERE` is bound to instances of type `annual_report_assistant` only; the migration is first run on a copy of the local database and the row counts per table are checked, and a test asserts the capital declaration clients are byte-for-byte unchanged.
- [Files of the deleted clients stay in blob storage with no row pointing at them] → Task 4.7 lists the blob keys before the rows go and a one-off script removes those blobs; a missed blob is unreachable test data, not a leak to any user.
- [Leftovers of the first version on the instance row or its clients (a sender mailbox address, `agent_fields.interview_complete`, queued jobs)] → Task 4.7 lists the instance columns and pending `scheduled_jobs` for those clients and clears what the new version does not use.
- [The tax authority download has had no list item to serve since the document collector was removed, so it is the least exercised path] → Run it against the mock first (the existing mock-first procedure), then one live check by the owner, before the type is enabled for a real office.
- [A downloaded fund file is the capital-flavoured certificate, not what the annual report needs] → The fund sites' download already includes the annual report with the tax certificates; confirm the content with the owner per site when the real document list arrives.

- [The profile refactor changes capital behaviour by accident] → Pin tests before refactoring: the capital system prompt for a fixed year, `toolJsonSchemas`, and the existing extraction-request fixtures must be byte-identical after. Run the `planner` and `file_classification` evals for capital before and after.
- [The placeholder prompt gives poor conversations] → Accepted; it is a placeholder. Admin review stays on for the type, and the type is enabled only on the admin's own test accountant until the real instructions land.
- [Meta rejects or delays a template] → The type cannot start conversations until the intro is approved; nothing else is blocked. The handoff scan already retries the next business morning.
- [A generic-only verification approves a wrong document] → Same risk as capital's untyped rows today; per-type modules come with the real document list.
- [The planner records an answer but forgets to settle the document type] → The item stays `unresolved`, which blocks `goal_complete`, so the next run settles it. Covered by an eval case.
- [Type keys prefixed `ar_` are frozen] → Chosen on purpose; the prefix is harmless in the real list.
- [Engine code for a second type keeps living in a folder named `declarationOfCapital`] → Confusing name, noted in `docs/agents.md`; the move is a separate refactor.

## Migration Plan

1. Deploy code + migrations 093 and 094. Capital declaration clients are untouched. First-version annual report clients are deleted for good and every annual report instance stays disabled.
2. Owner creates the three templates in Twilio; after Meta approves, add migration 095 with the SIDs and deploy.
3. Admin enables the annual report agent for the test accountant, maps a board, fires a kickoff on a test row (or uses the admin test client).
4. Rollback: disable the instance(s) (`enabled=false`). The code can stay; a reverted build ignores the unknown type id (non-throwing registry lookups) and the `client_answers` table is unused. The deletion of first-version clients cannot be undone by a rollback; only a database backup restores them.

## Open Questions

- The real prompt, question list and document list (the follow-up change). The placeholder keys `ar_*` and the question keys may be kept or replaced then; no client data needs migrating while only test clients exist.
- Whether a "no" answer should settle its document types in code instead of through the planner — decide with the real question list.
