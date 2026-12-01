## Why

A planner run must end with a message today, so an agent that has nothing to say keeps writing to the client anyway. In production (client `dfd076a2`, 25.11–1.12.2026) the client said he had already sent everything to a staff member; the agent asked her, she did not answer for six days, and the agent sent "still waiting for an answer" on 26.11 and a "let us continue where we stopped" template on 1.12. The client answered "we already talked about this and you said you would come back with an answer". The staff member got one email and no reminder.

Waiting for the team is the case that showed the problem, but it is only one reason to stay silent. The agent needs a general way to say "I write nothing now".

## What Changes

- A fifth way to end a planner run: the new tool `wait(reason)` ends the run with **no message and nothing scheduled**. It is a general decision of the agent. The reason is one short sentence in the agent's own words; waiting for the team's answer is one possible reason, not a condition.
- The wait has no end date. The next planner run starts only when the client writes or the office acts (a team question is closed, a resume, a manual redraft). The collection due date still pauses the client and hands it to the accountant, as today.
- The wait is a choice of one run, not a lock. Every later run decides again: an immediate reply, a future follow-up, or waiting again. A client who writes is still answered.
- The agent's instructions change: "no message needed" becomes a valid state, as `wait`. An open team question no longer means "reminders go on as usual" for everything. The agent never sends a "still waiting / still checking" update on its own, and it does not ask the client for something an open question covers. When a message can still move the collection forward, the agent writes it and does not wait.
- Code refuses `wait` when the same run asked the team (the client must be told first), when the same run tied a file, changed the checklist or set a fetch step (the client must hear the result), and when the accountant started the run with the manual redraft (a message was asked for). Code does not check the reason.
- The workspace shows a calm "the agent is waiting: <reason>" notice on a waiting client instead of the "stuck" notice with Retry. The notice has a control that makes the agent write now. When a team question is open, the notice also names its addressee and links to the questions tab.
- A reminder email goes to the addressee of an open team question every two business days, at 09:00 on a business day, recorded on the client's trace.
- The trace gets a `wait` step and a `conclude` step that says "waiting" with the reason.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: a fifth terminal tool `wait`; the rules of the waiting ending; the loop's ending rule, the tool list, the always-offered set and the corrective turn name five terminal tools.
- `team-questions`: the open-question rules of the planner change (wait when everything depends on the answer, never a "still checking" update); an unanswered question is reminded to its addressee.
- `conversation-trace`: a `wait` tool step; the `conclude` step records the waiting ending.
- `inbound-turn`: the workspace shows a "waiting" state for a client whose last run ended on the wait, never "stuck".

## Impact

- Planner: `src/agents/declarationOfCapital/decisionTools.ts`, `decisionJudge.ts`, `plan.ts`, `toolStepDetails.ts`, `prompt.md`, `prompt.ts` (the scheduling contract), `src/gemini/llmStages.ts`, `src/audit/audit.ts`.
- Reminder: `src/agents/declarationOfCapital/teamQuestions.ts`, `notifyAccountant.ts`, `notifyAccountantCore.ts`, a new scan module, `src/queue/overdueScanWorker.ts`, `src/db/queries/teamQuestions.ts`.
- Database: migration 087 — `clients.waiting_since`, `clients.waiting_reason`, `team_questions.reminded_at`, `team_questions.reminder_count`. Production needs it at deploy.
- Workspace API and UI: the client read carries the waiting stamp, the reason and the open question's addressee name; `web/src/components/turnActivity.ts`, `Timeline.tsx`, `stepGlyph.ts`, `stepSummary.ts`, `i18n.tsx`.
- Evals and tests: planner eval cases with the new ending (`evals/stages.ts`, `evals/cases/planner.json`), `tests/decisionJudge.test.ts`, `tests/decisionTools.test.ts`, `tests/toolStepDetails.test.ts`, the turn-activity test, a reminder test.
- Docs: `docs/pipeline.md` (one row per new function).
- The planner's tool list grows by one tool, so the cached prompt prefix is rebuilt once after deploy.
- The change folder keeps its name `wait-for-team-answer`, although the wait is now general.
