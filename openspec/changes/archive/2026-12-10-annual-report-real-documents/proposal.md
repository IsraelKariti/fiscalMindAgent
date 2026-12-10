## Why

The annual report agent runs on a placeholder: seven questions, seven document types and a short background text. The research in `docs/annual-report-documents.html` (the official Form 1301 guide for tax year 2025, checked against four accounting offices' lists) shows that this covers only part of what an accountant needs. Nothing asks about retirement, pensions, National Insurance payments, asset sales, income abroad, private insurance, credit points, disability or company ownership, and the savings question does not tell employer deposits from private ones. A client who answers all seven questions today leaves the accountant without many of the documents the report needs.

## What Changes

- The intake question list grows from 7 placeholder questions to 17 real ones, in the order of Form 1301. The seven stored keys are kept; ten are added. Every question covers the client and the spouse.
- The document list grows from 7 placeholder types to 26 real types. The seven stored keys are kept; nineteen are added (retirement papers, fund withdrawal, National Insurance certificates, self-employed papers, foreign broker report, asset sale papers, foreign income, private insurance, credit point papers, disability and care papers, company owner papers, family status papers, bank account confirmation, and more).
- Every document type except the catch-all is decided by exactly one question. A code test keeps this true.
- The savings question changes meaning: it asks only about deposits the client made privately, not through an employer. Employer deposits are already on Form 106, so no fund certificate is requested for them.
- The agent asks only for source documents the client holds. It never asks for a form the office fills (1322, 1399, 134, 119 and the others) and never asks the client to choose a tax track.
- Three kinds of answer are told apart: an answer that creates document items, an answer that is only a fact for the accountant (assets abroad, money transferred abroad, single-parent household), and a rare case (kibbutz, trust, oil partnership, solar roof and the like) that the agent hands to the tax advisor as a team question.
- The prompt's background text is rewritten from the research: what each document is, who issues it, where the client finds it, and which look-alike papers are not acceptable. It holds no money thresholds, because they change every year.
- Self-employed scope: the agent first asks who keeps the books. When the office keeps them, the agent does not ask for bookkeeping material. When someone else does, it asks for the yearly profit-and-loss report (or the books).
- A Form 106 download from the tax authority also fills Form 106 items of a pension payer.
- Not in this change: reading and checking fields per document type (the generic checks stay), new website downloads (donation summary, National Insurance certificates), and the company report (Form 1214). Each is a later change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `annual-report-agent`: the placeholder instructions and seven-type list are replaced by the real instructions and the 26-type list; new rules for what the agent never asks for, for rare cases, for self-employed scope, and for pension payer Form 106 downloads.
- `intake-questions`: the annual report's question list changes from seven placeholder questions to seventeen; a question may be a fact-only question; every document type has one deciding question.

## Impact

- Code: `src/agents/annualReport/questions.ts`, `catalog.ts`, `prompt.md`; no engine change is expected. `src/agents/declarationOfCapital/documentFetch/providers.ts` only if the pension payer Form 106 needs it.
- The capital declaration prompt and tool list are pinned by `tests/capitalPins.test.ts` and must not move.
- Tests: `tests/collectorProfile.test.ts` (question and type lists), `tests/annualReportFetch.test.ts`, a new consistency test (question ↔ type).
- Evals: annual report planner cases in `evals/cases/planner.json` and file classification cases for the new types; a new baseline run with the app's configured models.
- Data: no migration. Stored keys do not change. Annual report clients enrolled before this change keep their seven items (there are only test clients).
- Docs: `docs/agents.md` (collector profile table), `docs/pipeline.md` if a step is added.
- Cost: the planner's stable input grows (17 questions, 26 type paragraphs); it is cached.
- Open with the accountant, not blocking: which "customary" documents the office wants, and the 2026 guide when the tax authority publishes it (around March 2027).
