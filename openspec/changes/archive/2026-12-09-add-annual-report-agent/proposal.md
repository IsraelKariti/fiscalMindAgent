## Why

The office also prepares annual tax reports, and collecting the client's documents for a report is the same chase the capital declaration agent already does over WhatsApp. The platform is built to host several agent types but registers only `declaration_of_capital`; a second type, the annual report agent, reuses that machinery for a different job. The agent's real instructions (prompt, question list, document list) are not written yet, so this change builds the type end to end with placeholder content that a later change replaces.

## What Changes

- The annual report agent returns as a new version of itself. The type id stays `annual_report_assistant` ("דוח שנתי"), registered again beside `declaration_of_capital` in both registries and enabled per accountant from the admin panel. The platform has one annual report agent, not an old one and a new one: an accountant's switched-off agent from before the retirement (migration 041) is the same agent, switched on again. The agent starts fresh: every client the first version had is deleted for good with its messages, documents and files, the first version's cost records (LLM calls, daily usage) and its audit trail entries are deleted too, and the old board settings are cleared. The owner does not need that history, and the first version worked by email with another document model.
- The type works like the capital declaration agent: WhatsApp only, clients come from a monday board (CRM link, year, file number, tax advisor, documents status column), started by the monday kickoff webhook, first-message approval, collection window with a due date and the end-of-window stop, decline button and decline in words, handoff notice, pause/resume, admin review, admin test client, file screening / splitting / classification / verification.
- Same escalation to the tax advisor: the `ask_team` tool, the questions tab, the email to the advisor and the reminder work for the new type unchanged.
- **No prefilled form.** The monday mapping of this type has no form link column, the kickoff reads no form, no form pre-resolution call runs, and no questionnaire text is put in the planner input.
- **Intake questions in the chat.** The type has a fixed, code-defined list of questions. The agent asks them in the conversation and stores each answer with the client's exact words through a new planner tool `record_answer`. The agent decides which documents are needed from the answers (existing `set_required` / `add_instance`). The goal cannot complete while a question is unanswered.
- **Answers tab.** A client of this type has a tab "תשובות הלקוח" that lists every predefined question with the stored answer, or "not answered yet". It replaces the admin-only "שאלון" tab, which this type does not have.
- **Website downloads.** The agent offers and runs the same website downloads as the capital declaration agent, with the client's consent and a one-time code: Form 106 from the tax authority, and the annual report with tax certificates from the fund sites (pension / provident fund, study fund).
- Placeholder content, clearly marked: a short prompt, seven intake questions and seven document types. All are replaced when the real instructions arrive. The placeholder prompt takes its annual-report knowledge from the prompt of the retired annual report agent (kept in git history).
- Dedicated WhatsApp templates for the type: an intro (with the start / decline buttons), a reopen and a handoff template, scoped to `annual_report_assistant`.
- The planner's tool list of the new type is its own fixed list (no vehicle or cost tools). The capital declaration's tool list and prompt stay byte-identical.
- Every place that names `declaration_of_capital` in code to mean "the collector agent" (import scan types, overdue scan, handoff and reminder scans, admin review scope, admin agent page, web registry fallback) is generalized to "any registered collector type".

Not in this change: the real prompt, question list and document list; new download sites; per-document-type extraction fields (every annual-report document is verified with the generic checks); email as a client channel.

## Capabilities

### New Capabilities
- `annual-report-agent`: the `annual_report_assistant` agent type in its new version — how it is enabled, how clients are enrolled and started from monday without a form, which parts of the collector lifecycle it shares with the capital declaration agent, its placeholder prompt and documents, its tool list and its tax-advisor escalation.
- `intake-questions`: the predefined question list of an agent type, how the agent records the client's answer to a question, how a recorded answer is checked and stored, how the planner sees the questions, and how unanswered questions block completion.
- `client-answers-tab`: the client tab that shows the predefined questions and the client's stored answers, and who sees it.

### Modified Capabilities
- `whatsapp-templates`: adds the annual-report agent's own intro, reopen and handoff templates; no template of one agent type is ever offered to or sent by the other.

## Impact

- **Backend**: new `src/agents/annualReport/` (type definition, placeholder catalog, questions, prompt, profile); a per-type "collector profile" read by the engine files in `src/agents/declarationOfCapital/` (`plan.ts`, `prompt.ts`, `decisionTools.ts`, `decisionSchema.ts`, `decisionJudge.ts`, `analyzeFile.ts`, `kickoff.ts`, `router.ts`, the closing / decline / notice / team-question texts, the three daily scans, `documentFetch/`); `src/agents/registry.ts`, `src/agents/shared/clientImportScan.ts`, `src/webhook/mondayKickoffRoute.ts`, `src/orchestration/adminPause.ts`, `src/db/queries/emails.ts`, `src/db/queries/agentInstances.ts`, `src/api/workspace.ts`, `src/llm/llmStages.ts`.
- **Database**: one migration for a `client_answers` table; one migration that deletes the first version's clients, cost records and audit entries and clears its settings; one migration that seeds the three templates once their Twilio Content SIDs exist.
- **API**: one new read route for a client's answers under the agent-scoped workspace API.
- **Web**: `web/src/agents/annualReport.tsx`, both registry files, a new answers card, `ClientSourcesSettings` (hide the form link column), `TestClientForm` (hide the questionnaire field), `AgentPage.tsx`, `i18n.tsx`.
- **Outside the code**: the owner creates three templates in the Twilio Content Template Builder and waits for Meta's approval before the type can start a conversation.
- **Evals / tests**: unit tests for the profile lookup, the tool lists (capital list unchanged), the answer check and the answers tab; a few `planner` eval cases for the new type.
- **Docs**: `docs/agents.md`, `docs/pipeline.md`.
