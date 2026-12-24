## Why

The modal of a tool-call step does not answer the three questions an admin opens it for: what did the model send, what did the tool answer, and, when the call was refused, why. A refused `set_required` step shows no red mark, shows the same raw English refusal three times (`reason`, `result`, `refusal`) with a row id in place of the document name, and mixes some of the call's parameters (under other names) with facts the code added.

## What Changes

- A tool-call step stores the parameters of the call exactly as the model sent them.
- A refused tool-call step stores the id of the code check that refused it.
- Every code check of the planner stage marks its failure with its own id, so the code that records the step knows which check wrote the refusal.
- The modal of a tool-call step shows, in this order:
  - for a refused call: a red "refused" mark beside the title and a red box with the Hebrew name of the check, its Hebrew line on what it requires, the document or file the call was about, a link to the check, and the exact refusal text;
  - "what the model sent": the tool name and the parameters as sent, with a copy button;
  - "what the tool answered": the exact text the model received back;
  - "what the step recorded": the rows of today, without the rows the boxes above already show.
- On a refused tool-call step the refusal text shows once outside the raw JSON (today: three times).
- Steps stored before this change keep working: no "what the model sent" box, and a red box with the refusal text only.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: a tool-call step records the call as sent and the check that refused it; the step modal shows the call, the answer and the refusal.
- `code-gates`: a failed code check of the planner stage is known by its id.

## Impact

- `src/agents/declarationOfCapital/decisionTools.ts` (`parseTurnCalls`), `plan.ts` (`recordToolStep`, `recordRefusedStep`), `toolStepDetails.ts` (`refusedDetail`), the annual report step runner.
- The 145 check files of `checks/planner/` (engine, annual, shared): one helper call each. No refusal text changes.
- The routes that serve steps (`src/api/llmAdmin.ts` and the conversation routes): they add the Hebrew texts of the check on read.
- `web/src/components/StepDetailModal.tsx`, `stepSummary.ts`, `i18n.tsx`, `styles.css`.
- `tests/codeChecks.test.ts`, the `checkTexts.*` tests, `tests/turnCheckRowsDb.test.ts`, `tests/stepSummary.test.ts`.
- No migration. No change to what the model receives. No paid AI test is needed.
