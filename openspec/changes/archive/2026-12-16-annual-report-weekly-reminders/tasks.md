## 1. Database and rules

- [x] 1.1 Add `migrations/102_weekly_reminder.sql`: `clients.next_reminder_at timestamptz` and `clients.next_reminder_reason text` (both empty by default), `clients.draft_failed_reason text` (why a fixed message could not go out, design decision 12), `team_questions.holds_reminders boolean NOT NULL DEFAULT false`, and `weekly_reminder` as an allowed `messages.plan_trigger`; update `PlanTrigger`, the client row and the question row in `src/db/types.ts`; run `npm run db:migrate` and verify the columns and the constraint in the local database.
- [x] 1.2 Add `nextBusinessMoment` to `src/agents/shared/sendAtGuard.ts`; verify with tests: inside hours, before 09:00, at 17:00, Friday, holiday eve with the holiday after it, and the daylight-saving change.
- [x] 1.3 Add `followUps` to `CollectorProfile` (`'planner'` for the capital declaration, 7 days for the annual report); verify in `tests/collectorProfile.test.ts`.
- [x] 1.4 Add the pure rules in `src/agents/declarationOfCapital/weeklyReminder.ts`: `nextStep`, the reminder's time (the time the agent set, with or without an hour, else 7 days from the last delivery), the variables and the delivery check of the intro and the reminder; verify with tests for every trigger and every state in the `weekly-reminder` spec.

## 2. Sending without the AI

- [x] 2.1 Add `weeklyReminderSend.ts` (loads the state, picks the template of the client's own type, stores the draft with `scheduleDraftMessage`, respects the held first message and the hold by an open question) and call it from `planNextAction` for a profile with fixed follow-ups; verify with a test that no model call is made for `intro` and `reminder`, and that a missing template ends in the failed state with its reason.
- [x] 2.2 In `src/queue/sendMessageWorker.ts`, schedule the reminder at once after a delivery for such a profile, and leave a queued client turn as it is; verify with tests that the capital declaration still calls `requestReplanAfterSend`.
- [x] 2.3 Make the boot recovery in `src/queue/replanWorker.ts` schedule a lost reminder for the time the agent set, else for 7 days after the delivery; verify both with a delivery from two hours ago.
- [x] 2.4 Delete an unsent `weekly_reminder` draft in `removeFutureMessage`, and leave the trigger out of `draftOutcomes.ts`; verify with a database test that a client message leaves no reminder row and that the analytics rows hold no reminder.

## 3. Planner answers of the annual report

- [x] 3.1 Add the annual report's own `send_whatsapp_text`, `send_whatsapp_template` and `wait` definitions, without `send_at` and with `next_reminder`, `next_reminder_reason` and `only_office_question_left`; verify that `tests/capitalPins.test.ts` passes unchanged and that the annual report list keeps its fourteen names in order.
- [x] 3.2 Refuse `only_office_question_left: true` without an open or just-asked question in `judgeMessage` and `judgeWait`, and write the accepted value on the open question; verify with judge tests for yes, no and refused.
- [x] 3.3 Judge and store the moved reminder: refuse a past time, a time after the due date, an empty reason and a time together with the office mark; store or clear the two columns at every accepted ending; clear them when a reminder is delivered; show the agreed time and reason in the planner's input of this type only; record both on the trace step. Verify with judge tests, a database test for "thanks" before the agreed date, and unchanged capital pins.
- [x] 3.4 Pick the send time of an answer in code (at once inside the 24-hour window, else `nextBusinessMoment`); verify with tests for Saturday inside the window and Thursday evening outside it.
- [x] 3.5 After a `wait`, schedule the reminder for the time the agent set, else for 7 days later, or mark the client as waiting for the office when the hold applies; verify with tests for each.

## 4. Prompt

- [x] 4.1 Rewrite the annual report's prompt sections named in design decision 9, remove the `send_at` section, and give the profile its own contract text; verify with the prompt section tests, and verify that a search for `send_at` in `src/agents/annualReport/prompt/` finds nothing.
- [x] 4.2 Update the admin agent page's texts and stage descriptions that say the annual report's planner writes follow-ups (`src/llm/llmStages.ts`, the agent type description); verify on `#/agents/annual_report_assistant`.

## 5. Workspace, docs and evals

- [x] 5.1 Check the client page for an annual report client: the scheduled reminder with its date, pause and resume, send now, the waiting notice during an office question; fix the texts that say "the agent is drafting" when only code runs; verify in the local browser.
- [x] 5.2 Update `docs/agents.md` and `docs/pipeline.md` (the new junction and its named functions); verify both name `weeklyReminder.ts`.
- [x] 5.3 Change the annual report planner cases in `evals/cases/planner.json` that expect a reminder or a send time, and add six: "remind me in 2 weeks" moves the reminder, a document that comes on a date moves it, an ordinary answer leaves it empty, "thanks" keeps the agreed date, the office mark set when only that question is left, and not set when other documents are missing; verify with the evals type check. Run the paid evals only after the owner says yes.
- [x] 5.4 Run `npm run typecheck`, `npm test` and `npm run test:db`; verify they pass (the known failure about 7 and 17 intake questions in `tests/annualReportDb.test.ts` is older than this change).

## 6. Reminder tools (they replace the three reminder fields of group 3)

- [x] 6.1 Add `migrations/103_weekly_stopped_reason.sql` (design, migration plan step 2) and update the row type and the queries; run `npm run db:migrate` and verify the column in the local database.
- [x] 6.2 Add `create_future_reminder`, `remove_future_reminder` and `stop_weekly_reminders` after `ask_team` in the annual report's tool list, and remove the three reminder fields from `send_whatsapp_text`, `send_whatsapp_template` and `wait`; verify seventeen names in order, and that `tests/capitalPins.test.ts` passes unchanged.
- [x] 6.3 Judge the three calls in `decisionJudge.ts` with the rules in `weeklyReminder.ts`: every refusal named in the `weekly-reminder` spec, and the order of the calls in one turn; verify with a judge test for each refusal and each accepted call, also together with `wait`.
- [x] 6.4 Execute the calls in `plan.ts` at once, each with its own trace step; clear the stop at the start of a planner run; clear the future reminder at its delivery, when its time passed before the answer was delivered, at `goal_complete` and at `client_declined`; verify with database tests: "thanks" keeps the reminder, a new one replaces it, a removal brings the week back, and the stop ends when the client writes and when the office answers.
- [x] 6.5 Send the future reminder as the same template as the weekly one, at its own time; verify with a database test that both hold the same text.
- [x] 6.6 Show the reason of the stop in the waiting notice, and the reason of the future reminder on its trace step; verify with a database test and a trace step test.
- [x] 6.7 Rewrite the annual report's prompt for the three tools (`action_2c_reminders`, and the texts in `scheduled_message`, `action_3_end_run`, `action_2b_ask_team`, `reply_contract`, `reminder_calendar`), and replace the input section `NEXT REMINDER` by `FUTURE REMINDER`; verify with the prompt section tests, and that a search for `next_reminder` and `only_office_question_left` in `src/agents/annualReport/prompt/` finds nothing.
- [x] 6.8 Update the trace labels, `docs/agents.md`, `docs/pipeline.md`, `CLAUDE.md`, the stage description and the eval cases `ar_13` to `ar_18`, and add two cases: the document of a waiting reminder arrives (the agent removes it), and an ordinary answer while a reminder waits (no reminder tool is called); verify with the evals type check and hand-written answers. Run the paid evals only after the owner says yes.
- [x] 6.9 Check the client page in the local browser (a future reminder with its date, the waiting notice with the reason of the stop); run `npm run typecheck`, `npm test` and `npm run test:db`.

## 7. Templates

- [ ] 7.1 Owner: create `annual_report_intro` and `annual_report_update` in Twilio with the texts in `openspec/changes/archive/2026-12-09-add-annual-report-agent/design.md`, and send them to Meta; done when both Content SIDs are known and approved.
- [ ] 7.2 Add `migrations/104_seed_annual_report_templates.sql` with the two SIDs, the agent type and the purposes `intro` and `reopen`; verify after `npm run db:migrate` that the admin template list shows them.
- [ ] 7.3 Owner, on the local dev stack: start an admin test client, get the intro, answer once, and check that the weekly reminder shows for 7 days later; press send now on it and check that the next one is scheduled; write "remind me in 3 days to send Form 106" and check the new date; then write "no need to remind me about it" and check that the weekly reminder is back.
