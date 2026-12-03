## Context

See proposal.md for the motivation. The facts that shape the approach:

- The document check is `verifyCollectedDocumentFiles(client, documentId, fileIds)` in `verifyDocument.ts`. It only checks a row whose status is `collected` (`loadCollectedDocument`), approves through `markApproved`, and reopens through `revertToPending`. Both writes are guarded on `status = 'collected'`.
- `verifyBatch` wraps it and stamps `clients.processing_since` before each row (`markProcessingStarted`), which also clears `draft_failed_at`. That is right inside a turn and wrong for a repair.
- `outageReverify.ts` already does "collected, a file tied, no verdict → check now" for one client. `verifyBatchAndReplan` adds the follow-up planner run. The repair is the same idea without the planner run and across all clients.
- A planner run holds the client's advisory lock (`withClientLock`) for the whole run (`replanWorker.ts`).
- The normal check can hand a row to the accountant (`stall`): file missing, quarantined, unsupported type or size, attack text found, or the third failure in a row. `stall` emails the accountant.
- Production closes an HTTP request after about four minutes, and one check is one LLM call. 31 checks do not fit in one request.
- Production Postgres is not reachable from a developer machine, so the repair must run inside the app.
- `app_settings` is a key/value table the web and worker processes both read (`appSettings.get` / `upsert`).
- Precedent for an admin one-press walk with counts: `taxAdvisorBackfill.ts` + `TaxAdvisorBackfillPanel.tsx`.

## Goals / Non-Goals

**Goals:**
- Reuse the normal check unchanged, so a repaired row is indistinguishable from a normally checked row.
- No side effect on any conversation: no planner run, no message, no activity state.
- Safe to press twice, safe to interrupt.
- One named single-purpose function per step, listed in `docs/pipeline.md`.

**Non-Goals:**
- No planner run after the repair (owner's decision). No closing of a declaration.
- No repair for rows whose file is not analysed (`not_needed`, `pending`, `split`): these are not products of the tie bug.
- No new table, no migration, no queue.
- Not a recurring job. The planner fix (`2b6eed4`) stops new rows of this kind.

## Decisions

### 1. The repair calls the check directly, not `verifyBatch`
The walk calls `verifyCollectedDocumentFiles` per row. It skips `verifyBatch` because its `beforeEach` stamps "processing" and clears a failed-draft marker.
*Alternative:* add a flag to `verifyBatch` to skip the stamp. Rejected: a flag on a shared function for one caller; the direct call is three lines.

### 2. One row at a time, each under the client lock
For each candidate row: take `withClientLock(clientId)`, read the row and its files again, decide again with the pure rule, `markCollected([id])`, run the check, release. A planner run of that client therefore never interleaves with a row's mark-and-check, and the lock is held for one LLM call, not for the client's whole batch.
*Alternative:* one lock per client for all its rows. Rejected: a client with nine rows would block its inbound turn for minutes.

### 3. A row never stays `collected` without a result because of the repair
After the check of a row, if the row is still `collected` and has no check result (the check returned `skipped` or `error`, or threw), the walk puts it back to `pending` with a new guarded query `clientDocuments.revertUncheckedToPending(id, clientId)` (`WHERE status = 'collected' AND verification IS NULL`). A provider-hold error does the same and then stops the whole walk. The walk never calls `holdClientForOutage`: marking a client held would make the outage recovery run a planner for it.
The candidate rule also accepts `collected` + no result + analysed file, so a process crash between the mark and the verdict is healed by the next press.

### 4. Candidates are decided by one pure function
`tiedRowsRepairRules.ts` exports `repairTargets(documents, files)` → `{ documentId, fileId, otherFileIds }[]`. Rule: status `pending` or `collected`; `verification === null`; attached files filtered by `isVerifiedLegibleFile`, not `isSplitParent`, and `isAnalyzable(content_type, size)`; newest file first. Filtering unsupported and quarantined files up front keeps the `stall` path (and its accountant email) to the one case that deserves it: attack text found by the check itself.
A reopened row keeps its old `verification` record (`updateForClient` never clears it), so `verification === null` already excludes rows the accountant reopened and rows a check rejected.
Clients: a new query `clients.listOpenWithUncheckedTiedRows()` returns the live (`deleted_at IS NULL`), `goal_status = 'pending'` clients that have at least one coarse candidate row (SQL: status in pending/collected, verification null, a `document_files` row with `analysis_status = 'done'`). Test clients and paused clients are included.
The preview count and the walk both use these two pieces, so the number on the page is the number the walk will take.

### 5. The walk runs in the web process, in the background
`POST /api/admin/tied-rows-repair` checks the guards, writes the state as running, starts the walk without awaiting it, and answers 202. Manual actions that call the model already run in the web process (redraft).
*Alternative:* a BullMQ queue and a worker. Rejected for a one-time repair: a new queue, a worker and their boot wiring, to survive a restart that decision 3 and idempotency already make harmless.

### 6. State lives in one `app_settings` row
Key `tied_rows_repair`, JSON: `{ status: 'running' | 'done' | 'stopped', startedAt, startedBy: { id, name }, heartbeatAt, finishedAt, total, handled, clients, approved, reopened, stalled, failed, stopReason }`. The walk updates it after every row. `GET /api/admin/tied-rows-repair` returns this state plus the live preview count. A `running` state whose `heartbeatAt` is older than 10 minutes is returned as `stopped` (reason: interrupted), which also frees the start. The start reads and writes the state under a fixed advisory lock, so two presses cannot both start.
*Alternative:* in-memory state. Rejected: lost on restart and wrong with more than one web instance.

### 7. Guards
Start is refused with 409 while the kill switch is on (`isKillSwitchOn`) or a repair is running. During the walk, `isProviderHeld(err)` stops it with `stopReason: 'provider_held'`. Admin pause and conversation pause do not block the repair: they stop sending, and the repair sends nothing.

### 8. Trace and audit
- The check itself records `verify_extraction` and `document.verified` / `document.verification_failed` as today.
- New audit action `repair.tied_rows_checked`, one per touched client when its rows are done: `actorType: 'admin'`, `actorUserId`, detail `{ clientName, documents: [{ documentId, name, fileId, outcome }], listSettled }`. `listSettled` (from `isListSettled`) tells the admin on the audit page which clients now have nothing open and may deserve a manual redraft.
- The start is audited through the `adminAudit.ts` route map: `'POST /admin/tied-rows-repair': { action: 'admin.tied_rows_repair_started', severity: 'warning' }`.
- The web trace gets a label and a summary line for the new step (`i18n.tsx`, `stepSummary.ts`, `stepGlyph.ts`).

### 9. After a client's rows: monday sync only
`void syncMondayDocumentsStatus(clientId)` and `publishClientUpdated(clientId)`. No `requestReplan`, no `setFutureEmail`, no goal-completion call.

### 10. UI
A new card on `AdminSettings.tsx`, after the message-timing card: title, one-line explanation, the preview ("N rows of M clients"), a start button that opens an in-app confirm modal (the app's existing modal component), a progress line while running (polls the GET every few seconds), and the last summary. Counts only; no per-client list on this page (the audit page and each trace hold the detail).

## Risks / Trade-offs

- [A rejected row waits for the client's next message before the client hears about it] → This is the owner's decision. The row carries the reasons, and after `2b6eed4` the planner's next tie of that file is answered with the rejection, so the next reply reports it.
- [A client whose last open row is approved stays open until its next planner run] → The per-client audit step carries `listSettled`; the admin can press redraft on those clients. Documented in the summary text.
- [The web process restarts during the walk] → State shows "stopped" after 10 minutes; a second press continues. No row is lost (decision 3).
- [A check takes longer than 10 minutes and the page shows "stopped" while the walk still runs] → The walk refreshes `heartbeatAt` after every row and a check is one bounded LLM call; and a second walk would re-decide each row under the client lock, so no row is checked twice.
- [The check rejects files a person would accept] → Same checks as every other document; the accountant keeps "approve manually" on the row. No new risk.
- [Cost] → One `verify_extraction` call per row; the preview shows the row count before the admin confirms.

## Migration Plan

No migration. Deploy, open `#/settings` in production, read the preview, press once, read the summary, then open one repaired client's trace. Rollback: none needed for the code; a row the repair approved can be reopened by hand from its row menu.
