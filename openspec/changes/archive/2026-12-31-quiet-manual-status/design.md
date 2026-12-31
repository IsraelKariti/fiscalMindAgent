## Context

See proposal.md for the motivation. The facts of the code that shape the approach:

- The dot is computed, not stored (`web/src/format.ts` · `clientDotState`, and the server twin `src/agents/shared/mondayDocumentsStatus.ts`): red = `agent_fields.declined_at` on a pending goal; green = `goal_status = 'complete'`; orange = `agent_fields.overdue_stopped_at`; blue = everything else.
- Each of the three stopped states has exactly one writer today, and each writer also notifies:
  - complete — `plan.ts` (`goal_complete`) and `router.ts` · `onDocumentsChanged`: closing WhatsApp message, email to the accountant, monday write.
  - window ended — `overdueScan.ts` · `markOverdueStopped`: email to the accountant, monday write, and the next business morning the 09:00 job sends the client the handoff notice (`listHandoffNoticeDue` selects any pending, paused client with `overdue_stopped_at` in the last 7 days and no `handoff_notice_sent_at`).
  - refused — `clientDeclineRules.ts` · `handleClientDeclineWith`: acknowledgement to the client, email to the accountant, monday write.
- The goal is re-derived only when a document row changes (`goalTransitionAfterChange`). A settled list with a pending goal stays pending until then.
- Production Postgres is not reachable from outside Azure, so a hand-written SQL fix is not an option. The fix has to be a route of the app.
- The background jobs that could wake a client (`listDraftingWithoutSchedule`, `listDeliveredWithoutPlan`, the overdue scan, the team-question reminder) all require `goal_status = 'pending' AND NOT paused`. A paused or complete client is already left alone by them.

## Goals / Non-Goals

**Goals:**
- One request that moves one client to green, orange or red and provably sends nothing, now or later.
- No new state model: write the same fields the existing stops write, so the dot, the filters, the resume and the due-date routes work with no change.
- The silence is enforced in code paths, not by the caller remembering a flag.

**Non-Goals:**
- No screen control, no permission row, no sample-of-the-app entry. The owner asked for the action to be done for him on request; a control can be a later change.
- No bulk action and no backfill of every old client. One client per request.
- Setting a client back to blue by hand. That is a resume, it exists, and it is not silent by nature (the agent starts writing again).
- A green dot for a client whose list has open rows.

## Decisions

### D1. One pure function decides, one function applies
`manualStatusChange(client, documents, target)` (pure, new file `manualStatusRules.ts`) returns either a refusal code or the exact write to make. `applyManualStatus(clientId, target, adminUserId)` (new file `manualStatus.ts`) takes the client lock, reads the client and the rows, calls the rule, makes the write, removes the pending send, records the audit row and publishes the workspace update. Both are single-purpose named functions and are listed in `docs/pipeline.md`, as the repo requires for every junction.

*Alternative considered:* add a `quiet: true` flag to `onDocumentsChanged`, `markOverdueStopped` and the decline routine. Rejected: three code paths would each have to remember to skip each notification, and a new notification added later to any of them would leak through the flag. A separate function that simply contains no send call cannot leak.

### D2. What each target writes
All three happen in one `UPDATE` (new query `clients.setStatusByHand`), conditional on `deleted_at IS NULL AND goal_status = 'pending'`, so two requests at once cannot both win.

| Target | `goal_status` | `paused` | `agent_fields` | Other |
|---|---|---|---|---|
| complete | `complete` | unchanged | remove `overdue_stopped_at`, `declined_at`; set `status_set_by_hand_at` | `next_reminder_at`, `next_reminder_reason` = NULL |
| window ended | unchanged (`pending`) | `true` | set `overdue_stopped_at`, `overdue_notified_at`, `status_set_by_hand_at`; remove `declined_at` | same |
| refused | unchanged (`pending`) | `true` | set `declined_at`, `status_set_by_hand_at`; remove `overdue_stopped_at` | same |

`overdue_notified_at` is stamped with window ended for the same reason the overdue scan stamps it: it is the key that stops the scan from handling the same due date twice. After a resume the client is not stopped again for that date, exactly as after a real stop.

After the write, inside the same client lock: `removeFutureMessage(clientId, 'goal_changed')` and `clients.clearDraftingState(clientId)`. `removeFutureMessage` already supersedes a draft that waits for review and deletes an unsent fixed reminder. The reason `goal_changed` is reused; `DiscardReason` gets no new value, so no migration.

### D3. The mark `status_set_by_hand_at` is what keeps the handoff notice away
`HANDOFF_NOTICE_DUE` (shared by `listHandoffNoticeDue` and `claimHandoffNotice`) gains one condition: `(c.agent_fields->>'status_set_by_hand_at') IS NULL`. Because the claim uses the same text, a client that is set by hand between the listing and the claim is also skipped.

`clearHandedOff` (resume) and `setDueDate` (new or cleared due date) remove the mark together with the other handoff markers. So a later real stop of the same client sends its notice as today.

*Alternative considered:* stamp `handoff_notice_sent_at` at the change. Rejected: the field would then say a notice was sent when none was, and the timeline and any later reading of that field would be wrong.

*Alternative considered:* stamp `overdue_stopped_at` with a time older than 7 days. Rejected: it relies on a limit of another feature and stores a false time.

### D4. Complete requires a settled list
The rule calls the existing `isListSettled`. A client with open rows is refused with `list_not_settled` and the count of unsettled rows.

Why: with an unsettled list and a complete goal, the next change of any row makes `goalTransitionAfterChange` return `reopen`, which turns the dot blue and schedules a new chase message to the client. That is the opposite of silent, and it would happen at an unrelated moment. Requiring a settled list removes the case instead of patching the reopen rule, and green keeps its one meaning in `client-status-indicator`.

For a client whose papers reached the office another way, the honest states are window ended (orange), or settling the rows first.

### D5. A complete client is not changed by hand
Source states accepted: in progress, window ended, refused. A complete client is refused with `already_complete`. Moving a complete client with a settled list to orange would leave a pending goal over a settled list, and the next row change would complete it again with the email and the closing message. There is no need for this move today.

### D6. Full admin only, no permission row
The route starts with `wrap(requireFullAdmin)`. `openspec/specs/admin-permissions` allows an action to be "for full admins only" in place of a row of the list, and `tests/adminRoutesGuarded.test.ts` accepts that guard. A permission row would have to be drawn in the sample of the app, which has no control to draw. If a screen control is added later, that change adds the row.

Route: `POST /api/admin/clients/:clientId/status`, body `{ "status": "complete" | "window_ended" | "refused" }`, strict schema.

Answers:
- `200 { changed: true, from, to }`
- `200 { changed: false, from, to }` when the client already has that state
- `400 { code: "invalid_status" }`
- `404 { code: "client_not_found" }` (also for a deleted client)
- `409 { code: "already_complete" }`
- `409 { code: "list_not_settled", unsettledRows: <number> }`

`from` and `to` are dot states (`in_progress`, `done`, `window_ended`, `refused`), computed with the existing server function of `mondayDocumentsStatus.ts`. No name, phone or message text is in any answer.

### D7. Audit
One new audit action, `client.status_set_by_hand`, `actorType: 'admin'`, `actorUserId` = the real user of the session, detail `{ clientName, from, to }` (the same shape as the other client audit rows). It gets its English and Hebrew label where the other actions have theirs (`web/src/i18n.tsx`), so the audit screen and the conversation trace show it by name.

The row appears in the client's trace for an admin who views the conversation. The accountant's own view does not show admin audit rows today, and this change does not alter that.

### D8. How the owner uses it
No UI. `CLAUDE.md` gets a section "Status by hand": when the owner names a client and a color, read the client first (`/api/admin/clients/<id>/conversation` and the document rows), report what the rule will do, then send the one request through the owner's signed-in Chrome. This mirrors how the checks of the model testing tab are written today.

## Risks / Trade-offs

- **The monday board and the dot disagree after a silent change** → Intended (the owner asked for no board write). The board catches up at the client's next ordinary event. Stated in the `monday-documents-status` delta and in `docs/agents.md`.
- **The orange hover text says "the due date passed"** for a client that never had a due date → Accepted. The text still says the true part: the file is in the accountant's hands.
- **A new background job is added later that messages stopped clients and forgets the mark** → Task 3.3 adds one database test that sets a client to each of the three states by hand and asserts that none of today's automatic selections returns it (handoff notice, overdue scan, the two lost-plan recoveries, the team-question reminder). A new job must be added to that test by whoever writes it; `docs/pipeline.md` says so next to the new junction.
- **A website download (document fetch) is in progress for the client at the moment of the change** → Its result arrives on a paused or complete client, which the existing gates already handle (no send while paused or complete). Not changed here.
- **The client writes again after the change** → Handled as an inbound message of any paused or complete client today. Not changed here; the agent does not answer a paused client on its own.
- **A wrong change** → Window ended and refused are undone by a resume (not silent: the agent writes again). Complete is undone by reopening a row. The audit row records who and when.

## Migration Plan

No migration and no data change at deploy. The route does nothing until it is called. Rollback is a revert of the commit; clients already changed keep their state, and the only leftover is the unused `status_set_by_hand_at` key, which the reverted code ignores — so before a rollback, any client set to window ended by hand in the last 7 days must be resumed or checked, or the reverted 09:00 job would send it the handoff notice.
