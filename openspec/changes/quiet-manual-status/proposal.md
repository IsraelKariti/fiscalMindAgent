## Why

Clients that were contacted before the collection window existed carry no due date, so nothing ever stops them: their dot stays blue for months. Some of them have a list that is fully settled and a goal that is still `pending`, because the goal is only re-checked when a document changes (example on production: a client with 4 approved and 14 not-required rows, paused since October, still blue).

The only way to correct such a client today is a change of a document row. That change also emails the accountant ("all documents received"), writes the documents status column on the monday board, and can send the client the closing WhatsApp message. The owner wants to correct the status of the clients he names with no side effect at all: nothing to the client, nothing to the accountant, nothing on monday.

## What Changes

- A full admin can set the status of one client by hand to one of three states: complete (green dot), window ended (orange dot) or refused (red dot).
- The change is silent. It sends no WhatsApp message and no template to the client, sends no email to the accountant or to the staff, writes nothing on the monday board, and starts no planner run.
- The change stops the agent for that client: a message that waits to be sent is removed, and a future reminder is removed.
- Complete is accepted only when every row of the client's list is settled. For any other client the request is refused and names how many rows are open, so a green dot keeps meaning "every document is in".
- A client whose goal is already complete is not changed by hand.
- A status set by hand is marked on the client. The morning job that tells a stopped client "the collection ended" skips a client with this mark, so an orange dot set by hand never sends that notice.
- A resume, or a new due date, hands the client back to the agent exactly as today and removes the mark.
- Every change writes one audit row: the admin, the client, the old state and the new state.
- No screen control is added. The action is one admin request, made on the owner's instruction from his signed-in browser (the same way the checks of the model testing tab are written). `CLAUDE.md` gains a short section that says how.

## Capabilities

### New Capabilities
- `manual-conversation-status`: a full admin sets the status of one client by hand, silently — which states, when it is refused, what it stops, what it never sends, the audit row, and how the client returns to the agent.

### Modified Capabilities
- `declaration-completion`: the closing message is not sent when the goal was completed by the admin's silent change.
- `handoff-notice`: a client whose stop was set by hand receives no handoff notice.
- `monday-documents-status`: the admin's silent change writes no label; the column is written again at the next ordinary event of the client.

## Impact

- **API**: one new route, `POST /api/admin/clients/:clientId/status`, for full admins only (`requireFullAdmin`). No permission row is added, so no limited admin can use it.
- **Database**: no migration. One new key inside `clients.agent_fields` (`status_set_by_hand_at`). `overdue_stopped_at`, `overdue_notified_at`, `declined_at` and `goal_status` are written as the existing stops write them.
- **Code**: a new module for the action and its rules under `src/agents/declarationOfCapital/` (both agent types run on this engine); one new query and two changed queries in `src/db/queries/clients.ts` (`HANDOFF_NOTICE_DUE`, `clearHandedOff`, `setDueDate`); `src/api/router.ts`; the audit action list.
- **Docs**: `docs/pipeline.md` (the new junctions), `docs/agents.md`, `CLAUDE.md` (how to run the action from the owner's browser).
- **Not touched**: the screens, the permission catalog, the sample of the app, the planner, the prompts, the data pages for analysis.
