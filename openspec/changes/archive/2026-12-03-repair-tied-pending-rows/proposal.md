## Why

Until commit `2b6eed4` a planner `tie_file` call without `mark_collected` attached the file to its row and left the row `pending` with no check. Those rows are still there: the file is good, the row sits under the "Required" tab, and `verify_extraction` never ran on it. In production one agent has 9 clients with 31 such rows (the second agent is not counted yet). The fix only helps a row when a new planner run ties its file again, so a client who does not write again stays wrong.

## What Changes

- A new admin-only action on the platform settings page (`#/settings`): "check the attached files that were never checked". One press covers every agent.
- The action finds every row that is `pending`, was never checked, and has an analysed file attached. It collects the row and runs the normal document check (`verify_extraction`) on it.
- A file that passes approves its row. A file that fails reopens the row as `pending` with its reasons, exactly as a normal check does.
- **No planner run follows and no message is sent to any client** (decided by the owner). The next ordinary planner run of each client sees the new row states.
- The action shows how many rows it will check before it starts, asks for a confirm in an in-app modal, runs in the background, and shows its progress and its final counts.
- Every touched client gets one step in its trace that lists the rows and their outcomes, with the admin as the actor.
- Pressing it again is safe: a row that was checked is not a candidate any more.

## Capabilities

### New Capabilities
- `tied-rows-repair`: the admin's one-press check of rows that have a file attached and were never checked — which rows it takes, what it does to them, what it must not do (no planner run, no client message), its guards, its progress and summary, and its trace step.

### Modified Capabilities

None. `planner-answer-tools` ("A file tie is verified before the model continues") and `verification-reply` keep their requirements; the repair is a separate batch that starts outside a planner run and has no follow-up run.

## Impact

- **Server**: a new module in `src/agents/declarationOfCapital/` (the repair walk and its pure rules), two small queries (`clientDocuments`, `clients`), two admin routes in `src/api/router.ts` with their handler, one new audit action, and the repair state kept in `app_settings` (no migration).
- **Web**: a new card on `web/src/components/admin/AdminSettings.tsx`, API client functions in `web/src/api.ts`, labels in `web/src/i18n.tsx`, a label and summary for the new step in the trace.
- **Cost**: one `verify_extraction` LLM call per candidate row (about 31 in the counted agent), at the configured model of that stage.
- **monday**: the documents-status column of each touched client is synced, as after any status change.
- **Docs**: `docs/pipeline.md` lists the new functions.
- **Not touched**: the planner, the prompts, the check rules, the client-facing messages.
