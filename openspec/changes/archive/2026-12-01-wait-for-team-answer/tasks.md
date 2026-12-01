## 1. Database

- [x] 1.1 Add `migrations/087_agent_wait.sql` (`clients.waiting_since`, `clients.waiting_reason`, `team_questions.reminded_at`, `team_questions.reminder_count`) and the fields on `ClientRow` / `TeamQuestionRow` in `src/db/types.ts`; verify `npm run db:migrate` applies it locally and `npm run typecheck` passes
- [x] 1.2 Add `clients.markWaiting(id, reason)`, clear both columns inside `clients.markDraftingStarted`, and add `AND c.waiting_since IS NULL` to `listDeliveredWithoutPlan`; verify with a query test or a local psql check that a started planner attempt clears the stamp and a stamped client is not listed
- [x] 1.3 Add `teamQuestions.listOpenForReminder()`, `claimReminder(id, previousRemindedAt)` and `releaseReminder(id, previousRemindedAt, previousCount)` in `src/db/queries/teamQuestions.ts`; verify the claim returns a row once and null on a second call with the same previous value

## 2. The `wait` tool and its gate

- [x] 2.1 Add `wait(reason)` to `TERMINAL_TOOL_NAMES`, `TERMINAL_TOOLS`, `DECISION_TOOL_NAMES` and `EXECUTION_ORDER` in `decisionTools.ts`, and name five terminal tools in `endingCorrectionNote` and in the `conclude` hint of `parseTurnCalls`; verify `tests/decisionTools.test.ts` (shape test) passes with the new tool
- [x] 2.2 Add `judgeWait` to `decisionJudge.ts` (refusals: run ended, empty reason, asked the team in this run, tie / collection / checklist change / fetch step in this run, trigger `admin_redraft`; no rule about an open question), pass the run's trigger to the gate, the `wait` value of `RunEndingKind`, and the branch in `judgeRun`; verify new cases in `tests/decisionJudge.test.ts` cover the acceptance with and without an open question and each refusal text
- [x] 2.3 Add `waitRun(run, call)` to `plan.ts` and call it from `runTerminals`: judge, set the ending, stamp the client with the reason, record the step, publish the update, and fail loudly if a scheduled job exists; extend `RunEnded` and `runEndingOf`; verify with a test of the executor (dependencies stubbed) that no draft and no job are created
- [x] 2.4 Add the `wait` step detail and the `wait` case of `RunEnding` / `concludeDetail` in `toolStepDetails.ts`, the audit action in `src/audit/audit.ts`, and the stage description in `src/gemini/llmStages.ts`; verify `tests/toolStepDetails.test.ts` and `tests/llmStages.test.ts` pass with the new kind

## 3. Prompt

- [x] 3.1 Update `KEEPALIVE_CONTRACT` in `prompt.ts` and action 2ב in `prompt.md` (open-question rules, the run after the holding message), and add the "when to wait" section, as design section 7 lists; verify the prompt fixture / snapshot tests are updated and pass
- [x] 3.2 Update the `ask_team` tool description (the holding message, then the next run decides) and write the `wait` description (when to wait, when not); verify `npm run typecheck` and the tool shape test pass

## 4. Reminder email

- [x] 4.1 Add `teamQuestionReminderDue(question, today, isBlocked)` and `teamQuestionReminderEmail(client, daysWaiting)` to `teamQuestions.ts`; verify a new unit test covers Wednesday → Sunday, Thursday → Monday, a holiday in between, a second reminder after the first, and that the email holds no question text
- [x] 4.2 Add `AccountantEmailKind` `team_question_reminder` and `sendTeamQuestionReminderEmail` in `notifyAccountantCore.ts` / `notifyAccountant.ts`; verify `tests/notifyAccountant.test.ts` records the kind, recipient, subject and body on the trace row
- [x] 4.3 Add `teamQuestionReminder.ts` with `runTeamQuestionReminderScanWith(deps)` (blocked date → nothing; skip paused, completed, declined, deleted and admin-paused; claim, send, release on failure) and its wiring `runTeamQuestionReminderScan`; verify a unit test with stubbed dependencies covers each skip, one send per due question and the release after a failed send
- [x] 4.4 Register the 09:00 scheduler and the third job kind in `src/queue/overdueScanWorker.ts` (`ensureTeamQuestionReminderScheduler`, `overdueQueueJobKind`); verify the job-kind test passes and the worker log shows the scheduler on boot

## 5. Workspace

- [x] 5.1 Carry `waitingSince`, `waitingReason` and the open question's addressee name on the client read (`src/api/workspace.ts` / `workspaceSerialize.ts`) and on the web client type; verify the read of a stamped local client returns both
- [x] 5.2 Add the `chosen_wait` state to `web/src/components/turnActivity.ts`, checked before the stuck rule; verify new cases in the turn-activity test (stamp set → `chosen_wait`; stamp set and drafting → `drafting`; stamp set and paused → null; no stamp after 3 minutes → `stuck`)
- [ ] 5.3 Render the waiting notice in `Timeline.tsx` with the reason and the "write now" control (the redraft route), plus the addressee's name and the control to the questions tab when a question is open, with Hebrew and English texts in `i18n.tsx`, in the standalone app and the monday custom object; verify in the browser on a local stamped client that the notice shows the reason, no Retry shows, "write now" produces a message, and with an open question the control opens the questions tab
- [x] 5.4 Add the `wait` icon and summary in `stepGlyph.ts` / `stepSummary.ts` and the "waiting" wording of the `conclude` row; verify `tests/stepSummary.test.ts` passes and the step modal shows the reason

## 6. Evals

- [x] 6.1 Let `evals/stages.ts` expect the ending `wait`; verify `npm run evals` re-judges the stored outputs with no new failure
- [x] 6.2 Add the six planner cases of design section 9 with the add-eval-case skill and run them with the run-evals skill; verify all six pass on the planner's current model, and restore unrelated regenerated files before committing

## 7. Docs and end-to-end check

- [x] 7.1 Add the rows for `judgeWait`, `waitRun`, `teamQuestionReminderDue`, `runTeamQuestionReminderScan` and the reminder email to `docs/pipeline.md`; verify every new function of this change is listed once
- [x] 7.2 Run `npm run typecheck` and `npm test`; verify both pass
- [ ] 7.3 Live check on the local stack with a test client: the agent asks the team, the holding message is delivered, the next run ends on `wait`, the timeline shows the waiting notice with the reason, a client message gets a reply and the agent waits again, "write now" produces a message, and a typed answer is relayed; verify each step on the trace
