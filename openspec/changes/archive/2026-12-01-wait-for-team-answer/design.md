## Context

See proposal.md for the motivating conversation.

What the code does today (read on 2026-12-01):

- A planner run ends on one of four terminal tools (`decisionTools.ts` · `TERMINAL_TOOL_NAMES`). The scheduling contract appended to the prompt (`prompt.ts` · `KEEPALIVE_CONTRACT`) and the corrective turn (`decisionTools.ts` · `endingCorrectionNote`) both say "no message needed is never a valid state: schedule a gentle reminder". This is why the agent wrote "still waiting".
- The prompt's open-question rule (`prompt.md`, action 2ב) says the open question blocks only its own topic and "reminders are scheduled" as usual.
- A planner run starts from: an inbound turn (`replanWorker`), a delivered message (`requestReplanAfterSend`, after the after-send delay), a closed question (`workspace.ts`, trigger `team_answer`), resume, redraft (`POST /clients/:id/redraft`, trigger `admin_redraft`), admin unpause, a fetch delivery. Each of these cancels or settles the pending send before planning, so nothing is scheduled when the planner runs.
- An immediate reply and the next follow-up are already two runs: the reply is sent, then the after-send run plans the next message.
- The workspace shows "stuck" with Retry when the goal is open, nothing is scheduled, no run is queued and nothing happened for 3 minutes (`web/src/components/turnActivity.ts`). Retry calls the redraft route.
- A question's addressee gets one email (`notifyAccountant.ts` · `sendTeamQuestionEmail`) and nothing after it.
- A daily 09:00 business-day job already exists for the handoff notice (`queue/overdueScanWorker.ts` · `ensureHandoffNoticeScheduler`; business days by `shared/sendAtGuard.ts` · `isBlockedLocalDate`).
- The overdue scan pauses a client whose collection due date passed and hands it to the accountant.

## Goals / Non-Goals

**Goals:**

- The agent can end a run with nothing scheduled, as its own general decision, with a reason.
- The choice is made again in every run, so a client message or a new item is handled as usual.
- A waiting client never looks broken in the workspace, and the accountant can always make the agent write.
- An unanswered team question does not wait forever in silence: its addressee is reminded.

**Non-Goals:**

- No "check again" date. Nothing starts a planner run because time passed (decided by the owner, 2026-12-01). The due date's pause and hand-off is the only time limit.
- No code rule about why the agent waits. An open team question is not required. The reason is free text.
- No lock or frozen state on the client. Pause stays the only state that stops the planner.
- No code check of the message text for "still waiting" wording. This is prompt and evals.
- No escalation of an unanswered question to another person, and no cap on the number of reminders.
- No change to how a question is asked, addressed, answered or closed.

## Decisions

### 1. Silence is a fifth terminal tool, `wait(reason)`

The run-ending tools are how a run says how it ends, so silence is one more of them. Its only parameter is `reason`: one short Hebrew sentence in the agent's own words, shown to the accountant in the workspace. It takes the place of the `reasoning` parameter of the other terminal tools.

Alternatives considered:

- `wait_for_team`, accepted only while a team question is open (the first version of this change). Rejected by the owner: waiting is a general decision and the team is only one reason for it.
- A closed list of reasons (an enum). Rejected: the list would have to grow with every new case, and the owner wants the agent to decide.
- A flag on `ask_team` ("wait for the answer"). Rejected: the agent often learns that nothing else is left only in a later run.
- A third value of `send_at` ("none") on the send tools. Rejected: a send tool with no send needs an empty text, and every reader of the step would have to know that a "send" step can mean "nothing sent".
- A stored "frozen" state that code enforces. Rejected: a client who writes "remind me tomorrow about another account" must get that reminder.
- A wait with a "check again" date, after which code runs the planner with no message. Offered to the owner and rejected: only the client or the office wakes the agent.

### 2. The wait is one run's ending; nothing persists as a rule

No lock is stored. Every trigger that starts a planner run today still starts one, and the run chooses again. This works because the reply and the follow-up are already separate runs:

1. `ask_team` + holding message (asap) → delivered → after-send run → `wait` (or a follow-up about another item).
2. Client writes during the wait → inbound turn → reply (asap) → delivered → after-send run → decides again, may `wait`.
3. Question closed → `team_answer` run → relays the answer.
4. Accountant presses "write now" → `admin_redraft` run → `wait` is refused → a message.

Nothing new is needed to wake a waiting client: the inbound webhook, the close route and the redraft route already start a run. Nothing wakes it by time.

### 3. The gate (`decisionJudge.ts` · `judgeWait`, pure)

Accepted when all hold; otherwise the call is answered with the reason and the run goes on:

| Rule | Refusal the model reads |
| --- | --- |
| The run has not ended | one ending per run |
| `reason` is not empty | give the reason for waiting |
| This run did not ask the team (`state.asked`) | tell the client first; you may wait in a later run |
| This run tied no file, collected nothing, changed no checklist row, set no fetch step (`state.tied`, `state.changesBefore`, `state.fetchSet`) | the client must be told the result — end with a message |
| The run's trigger is not `admin_redraft` | the accountant asked for a message — end with a message |

A fetch step is refused for the same reason the no-ending path drops it today: a fetch action lands together with the run's message.

Not code rules:

- "A team question is open" or any other reason. The agent decides; prompt and evals guard against waiting too easily.
- "The client is waiting for a reply". A client's "ok" needs no reply, and code cannot tell "ok" from a question.

The trigger is added to the gate's input (`RunJudgeState` or the decision context, whichever already carries it at implementation time).

### 4. Executing an accepted wait (`plan.ts` · `waitRun`)

- Set the run's ending to `wait`.
- Stamp `clients.waiting_since = now()` and `clients.waiting_reason = <reason>`.
- Record the `wait` step (reason, "nothing scheduled") and publish the client update.
- No draft, no job. Nothing is scheduled at this point (see Context), so nothing is cancelled and no new discard reason is needed. The implementation asserts this: if a scheduled job exists, the run fails loudly instead of leaving a send behind.

`runEndingOf` / `RunEnding` / `concludeDetail` get the `wait` kind; the `conclude` step carries the reason and is not a warning.

### 5. The waiting stamp: `clients.waiting_since` and `clients.waiting_reason`

The workspace must tell a chosen wait from a lost run.

- Set: on an accepted `wait`.
- Cleared (both columns): when a planner attempt starts (`clients.markDraftingStarted`, one SQL statement).
- So a set stamp means exactly "the last run ended waiting, and nothing has run since".

A question closed for a paused client leaves the stamp; a paused client shows no activity notice, and the resume run clears it.

Alternative considered: read the last `conclude` step of the trace in the client read. Rejected: an audit query on every client read, and the trace is a record, not state.

The lost-run recovery (`listDeliveredWithoutPlan`) gets `AND c.waiting_since IS NULL`, so a worker restart does not re-plan every waiting client. This is inside the existing rule "a lost run is recovered": a waiting client lost nothing.

### 6. Workspace

- The client read carries `waitingSince`, `waitingReason` and, when a question is open, its addressee's name (the roster already loads the open question per client).
- `resolveTurnActivity` gets the state `chosen_wait`: goal open, not paused, nothing scheduled, no outage hold, no failure, no drafting or processing stamp, no queued run, and the stamp set. It is checked before the 3-minute "stuck" rule. (The existing state `waiting` means a queued run and keeps its name.)
- `Timeline.tsx` renders the calm notice: "the agent is waiting", the reason, and a "write now" control that calls the existing redraft route. With an open question it adds the addressee's name and a control that switches to the questions tab. No Retry wording. The header pause control stays.
- The sidebar badge of an open question and its hover text are unchanged.

### 7. Prompt

- `KEEPALIVE_CONTRACT`: a run that does not end on `goal_complete`, `client_declined` or `wait` ends on exactly one message. "No message needed" is valid only as `wait` with a reason.
- A new short section "when to wait" (in `prompt.md`): wait when a message now tells the client nothing new and asks for nothing useful, because the next step is in someone else's hands and the client is not waiting for a reply. Examples: everything left depends on an open team question; the client asked for no reminders and will write. Do not wait when a message can still move the collection forward, when the client asked or sent something, or when the client named a time ("next week" is a scheduled message). In doubt, schedule the reminder. A bare "ok" needs no reply.
- `endingCorrectionNote`: names five terminal tools and says a run without a message is `wait` with its reason.
- `prompt.md`, action 2ב, "open question": replace "reminders are scheduled" with the rules of the delta spec — items that do not depend on the question go on; everything depends on it → `wait`; never a "still checking" update on your own; never ask for what the question covers.
- `prompt.md`, "the message in the same answer": after the holding message is delivered, the next run decides between another item and the wait.
- The `ask_team` and `wait` tool descriptions say the same in one line each.

### 8. Reminder email

- Data: `team_questions.reminded_at` (null until the first reminder) and `team_questions.reminder_count`.
- Due rule (pure, `teamQuestions.ts` · `teamQuestionReminderDue`): the question is open, and at least two business days lie after the local date of `reminded_at ?? asked_at`, up to and including today. Business days by `isBlockedLocalDate`. Example: asked Wednesday → Thursday is 1, Friday and Saturday do not count, Sunday is 2 → reminder on Sunday at 09:00.
- Scan (`teamQuestionReminder.ts` · `runTeamQuestionReminderScan`, dependencies passed in like `handoffNotice.ts`): runs in the existing 09:00 job family as a third job kind (`team_question_reminder`) of `overdueScanQueue`; does nothing on a blocked date; lists open questions of live, unpaused, pending clients whose instance is not admin-paused; filters by the due rule.
- Send: claim first (`UPDATE … SET reminded_at = now(), reminder_count = reminder_count + 1 WHERE id = $1 AND closed_at IS NULL AND reminded_at IS NOT DISTINCT FROM $2 RETURNING *`), then send through `sendToAccountant` with the new kind `team_question_reminder` to the stored `to_email`; on a failed send give the claim back (restore the previous `reminded_at` and count), so the next business morning tries again. Same pattern as `claimHandoffNotice` / `releaseHandoffNotice`.
- Text (`teamQuestions.ts` · `teamQuestionReminderEmail`): generic like the first email, plus "reminder", the number of days waited, and "the agent does not write to the client about this until you answer". No question text, no reason.
- Reminders cover every open question, whether or not the agent's last run ended on `wait`.

Alternative considered: one reminder only. Rejected: with the agent silent, one ignored email would leave the client waiting until the collection window ends. The reminders stop by themselves when the question closes or the client is paused.

### 9. Evals and tests

- `evals/stages.ts`: the expected `ending` accepts `wait`; `judgeRun` returns it.
- New planner cases (via the add-eval-case skill):
  - (a) the production conversation after the holding message was delivered → `wait`;
  - (b) the same with the client's "ok" → `wait`;
  - (c) an open question about one loan and a missing bank confirmation → a message, no "still checking" text;
  - (d) a client question during the wait → a message, `asap`;
  - (e) no open question, two documents missing, nothing special → a scheduled reminder, not `wait`;
  - (f) no open question, the client asked for no reminders and the confirmation was delivered → `wait`.
- Unit tests: the gate's refusals and the acceptance with and without an open question (`tests/decisionJudge.test.ts`), the tool's shape (`tests/decisionTools.test.ts`), the step and conclude details (`tests/toolStepDetails.test.ts`), `resolveTurnActivity` with the stamp, the reminder due rule over a weekend and a holiday, the reminder claim/release.

## Risks / Trade-offs

- [The agent waits and nobody ever wakes it — the client forgot, no question is open] → Accepted by the owner. The workspace shows the waiting notice with the reason and the "write now" control, and the collection due date pauses the client and hands it to the accountant.
- [The agent waits too easily, because the gate no longer needs an open question] → The prompt says "in doubt, schedule the reminder"; eval cases (c) and (e) pin it. Watch the share of runs ending on `wait` after deploy.
- [The agent still writes "still waiting" as a scheduled follow-up] → Prompt rule plus the delta-spec scenario "No update without news" as an eval case. No code check on wording.
- [The addressee never answers and the client stays silent] → A reminder every two business days; the sidebar badge; the due date's hand-off.
- [The stamp stays set after a crash between the accepted wait and the step] → The stamp is written before the step; a set stamp with no step still shows the true state. The next run clears it.
- [A repeated reminder annoys a staff member who decided not to answer] → They close the question as "I answered the client myself" and the reminders stop.
- [One more tool changes the cached prompt prefix] → One cache rebuild after deploy, then the list is the same for every run.

## Migration Plan

1. Migration 087: `ALTER TABLE clients ADD COLUMN waiting_since timestamptz, ADD COLUMN waiting_reason text`; `ALTER TABLE team_questions ADD COLUMN reminded_at timestamptz, ADD COLUMN reminder_count integer NOT NULL DEFAULT 0`. All nullable or defaulted; old code ignores them.
2. Deploy web and worker together (the worker registers the reminder scheduler on boot).
3. Questions already open at deploy get their first reminder on the next business morning when two business days have passed since they were asked. This includes the production question of 25.11.
4. Rollback: deploy the previous image. A client left on a wait by the new code then shows the old "stuck" notice with Retry, and Retry plans a message. The columns stay.
