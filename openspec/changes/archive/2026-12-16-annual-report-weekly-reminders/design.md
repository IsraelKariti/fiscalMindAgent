## Context

Both collector agents run on one engine (`src/agents/declarationOfCapital/`) with a profile per type (`CollectorProfile`). Today, one hour after a delivered message, `requestReplanAfterSend` starts a planner run that writes the next follow-up and picks its time. `scheduleDraftMessage` stores the message as a draft with a BullMQ job. Pause, resume, send now, admin review, the off switch, restart recovery and the cancel on a client message all work on that draft.

The capital declaration's prompt and tool list are pinned by `tests/capitalPins.test.ts` and must not move.

## Goals / Non-Goals

**Goals:**
- No model call for a reminder or for a first message of the annual report agent.
- Reuse the scheduled-message machinery, so the workspace controls work on the reminder without new code.

**Non-Goals:**
- No admin setting for the 7 days. It is one value in the profile.
- No reminder text written by the AI, not even a part of it.
- No second reminder text: a future reminder and a weekly one are the same message.
- No more than one future reminder per client.
- No change to the capital declaration agent, and no change to the overdue scan or the handoff notice.

## Decisions

1. **The reminder is an ordinary scheduled draft, not a daily scan.** Right after a delivery, code stores the filled template as a draft planned for 7 days later, or for the time the agent set. Pause, resume, send now and the cancel on a client message then work as they are, and the accountant sees the reminder and its date.
   Alternative: a daily 09:00 scan like the handoff notice. Rejected: the reminder would be invisible until it is sent, and every control would need new code.

2. **The profile says who writes follow-ups.** `CollectorProfile` gets `followUps: 'planner' | { everyDays: 7 }`. The capital declaration is `'planner'`. The engine asks the profile; it never compares the agent type.

3. **One junction decides between an answer and a fixed message.** `planNextAction` of a type with fixed follow-ups goes through a new pure function `nextStep(trigger, state)` in `weeklyReminder.ts`, with three results: `answer` (planner), `intro`, `reminder`.
   - The triggers `client_message`, `team_answer`, `file_verification`, `document_fetch` and `goal_reopened` give `answer`.
   - Every other trigger (`agent_message_sent`, `kickoff`, `resume`, `admin_unpause`, `admin_redraft`, `review_regenerate`, `channel_changed`) looks at the state. It gives `answer` when the client's last message is newer than the last delivered one, when a question was closed after the last delivered message, or when a file check result was not delivered yet. Otherwise it gives `intro` before first contact and `reminder` after it.
   This also covers the Retry button: a failed answer is retried by the planner, and a failed reminder by code.
   The database wiring is in `weeklyReminderSend.ts`, apart from the pure rules, like `handoffNotice.ts`, so tests open no Redis or Postgres.

4. **No wait after a send.** `sendMessageWorker` asks the profile. For fixed follow-ups it runs `setFutureMessage(clientId, 'agent_message_sent')` at once instead of `requestReplanAfterSend`, unless a turn of the client is already queued. The one-hour wait exists to save a planner run, and here there is none. `recoverLostReplans` finds the same clients at boot and goes through the same junction; the time is the one stored on the client (decision 7), or is counted from the delivery, so a restart does not move it. The junction after a delivery is `planAfterDelivery`.

5. **Send times come from one function, `nextBusinessMoment(instant)`,** next to `isBlockedDay` in `sendAtGuard.ts`: inside Sunday to Thursday 09:00-17:00 it returns the instant, otherwise 09:00 on the same or the next business day. The reminder, the intro and an answer outside the 24-hour window use it. An answer inside the window uses the existing `asap` path.

6. **The stop lives on the question.** `stop_weekly_reminders(reason)` writes the reason on the client's open question (`team_questions.weekly_stopped_reason`, empty = not stopped). Closing the question ends the stop with no cleanup. Every planner run for the type clears it at its start, so the reminders are on unless the run says again that they stop. If the agent forgets, the client gets one extra reminder; the other way round, a client would be forgotten. When no reminder is scheduled, the client is stamped with the existing `markWaiting` and this reason, so the page shows the notice it already has.
   Replaces: a yes/no field `only_office_question_left` in every ending. The owner found it noise, because it is almost always no.
   Alternative: code decides from the checklist. Rejected: the question is free text, and code cannot tell which items it covers.

7. **The future reminder is stored on the client,** in the two existing columns `clients.next_reminder_at` and `clients.next_reminder_reason`. `create_future_reminder` writes them at once and `remove_future_reminder` clears them, like every other tool call. Code reads them when the answer is delivered, because only then a reminder is scheduled. A client message deletes the waiting draft but not the columns, so after a "thanks" the same reminder is scheduled again without any call. They are cleared when the reminder is delivered, when its time passed before the answer was delivered, and at `goal_complete` and `client_declined`.
   The planner's input shows the time and the reason in a section `FUTURE REMINDER` (it replaces `NEXT REMINDER`), in the part of the input that changes on every run.
   Why a reason that the client never sees: a later run must know why the reminder exists to decide whether it is still relevant, and the admin can check it.
   Alternative: a topic inside the message. Rejected by the owner: the text is fixed and does not depend on the AI. It would also need one more approved template.

8. **Three tools of their own, and clean endings.** `create_future_reminder(when, reason)`, `remove_future_reminder(reason)` and `stop_weekly_reminders(reason)` stand after `ask_team` in the annual report's list, which grows from fourteen to seventeen tools. They do not end the run. In one turn they run after `ask_team` and before the ending, so a stop in the same turn as the question is accepted. The annual report keeps its own `send_whatsapp_text`, `send_whatsapp_template` (both without `send_at`) and `wait`, but the three reminder fields are removed from them. Each call gets its own trace step.
   The three tools do not block `wait`, and do not depend on each other: a stop does not touch a future reminder.

9. **Prompt.** The annual report's `send_at` section is removed. The sections about scheduling, reminders and ending a run say: you only answer; a fixed reminder goes out after a week without you; create a future reminder only for a specific reason, and promise the client a date only when you created it; remove it when it is no longer relevant; call `stop_weekly_reminders` only when the office question is the only thing left, already in the run that asks it, and again in each later run while this is still true. The three tools get their own prompt section `action_2c_reminders`. The shared `scheduling_contract` block speaks about `send_at`, so the profile names its own contract text (`reply_contract.md`) and the capital declaration keeps the shared one.

10. **A cancelled reminder is deleted.** `removeFutureMessage` deletes an unsent draft whose trigger is `weekly_reminder` instead of stamping it as discarded. It has no model cost and a known text, and it would add a grey bubble to the trace on every client message. The analytics query leaves the trigger out, so sent reminders do not change the discard rate.

11. **The template is `annual_report_update`,** for both reminders, with the two variables that code fills in (client name, office name). It has the purpose `reopen`. Code picks the template of this purpose whose agent type is the client's own type, never one without an agent type. Both reminders also share the trigger `weekly_reminder`, so every rule for the one holds for the other.

12. **A failed fixed message says why.** The app had no place for a failure reason, so migration 102 also adds `clients.draft_failed_reason` (Hebrew, shown next to the retry). It is set only when code could not send a fixed message (`FixedMessageError`); a failed planner run leaves it empty. That difference also tells the retry what to do: with no reason the planner runs again, with a reason code tries the fixed message again.

13. **Only "write now" moves the reminder to now.** The redraft route serves three controls: redraft, retry and write now. It passes `writeNow` only when the agent was waiting by choice; a retry keeps the reminder's time. The waiting reminder has no redraft control, because its text is fixed. A planner message that was written and never delivered (redrafted, dropped by an admin pause, not sent) still waits for an answer, so the junction runs the planner and not the reminder.

## Risks / Trade-offs

- [The templates are not created in Twilio yet] → Without them the client shows the failed state with a reason. Task group 6 registers them. The change must not reach production before that.
- [A client may get up to 17 equal reminders in 120 days] → This is the rule the owner chose. The accountant can pause the client, and the client can decline.
- [The agent creates a reminder without a real reason] → The instructions name the allowed reasons, the reason is recorded on the trace step, and evals cover both directions.
- [The agent promises a date and does not create the reminder] → The instructions tie the two together, and an eval case checks it.
- [A future reminder stays although it is no longer relevant] → The agent sees it in every run, the instructions say to remove it, and an eval case checks it.
- [More calls in a run] → Only in the few runs that need a reminder. The endings get shorter in all the others.
- [A client who does not send the login code gets no quick question about it] → The login session ends after a few minutes, and its result starts an answer.
- [In review mode the admin must approve each reminder] → Same rule as for every message. A reminder nobody approves is not sent.
- [A late answer inside the 24-hour window can leave at night, for example after an outage] → Accepted. The client wrote less than a day ago.

## Migration Plan

1. Migration 102 (done): the first version of the columns and the trigger `weekly_reminder`.
2. Migration 103: replace `team_questions.holds_reminders` by `weekly_stopped_reason`. No client uses the old value yet.
   Migration 104, when the Content SIDs exist: the two templates.
3. Messages that the planner already scheduled for annual report clients are sent as they are. The weekly rule starts after each of them.

To go back, set `followUps` to `'planner'` and restore the prompt and tool changes. The columns and the trigger value can stay.
