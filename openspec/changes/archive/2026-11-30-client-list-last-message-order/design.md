## Context

See proposal.md for the reason. Current state:

- `clients.listForInstance` (`src/db/queries/clients.ts`) returns the roster `ORDER BY created_at DESC`. The workspace route `GET /clients` (`src/api/workspace.ts`) sends it as is.
- The sidebar (`web/src/components/Sidebar.tsx`) only filters the list; it never sorts. `Workspace.tsx` reloads the list when the server sends a tick on the `/events` stream.
- That tick (`publishInstanceClientsUpdated`) is published only when a client is added or deleted, so a new message does not reload the list today.
- `emails.lastMessageAtByClient` already defines "last message" for the admin conversations table: `MAX(COALESCE(sent_at, created_at))` over rows with status `sent` or `received`.
- Index `emails_client_id_idx (client_id, sent_at, created_at)` exists since migration 001.

## Goals / Non-Goals

**Goals:**
- One definition of "last message", the same one the admin table already uses.
- The order is decided in one place, the database query.

**Non-Goals:**
- Showing the last-message time in the row.
- A sort control in the sidebar.
- Changing the order of other callers of `listForInstance` (admin conversations table, review admin, tax advisor backfill).

## Decisions

1. **Sort in SQL, behind an option.** `listForInstance` gets an option `order: 'lastMessage'` (default stays `created_at DESC`). With the option the query orders by
   `COALESCE((SELECT MAX(COALESCE(e.sent_at, e.created_at)) FROM emails e WHERE e.client_id = c.id AND e.status IN ('sent','received')), c.created_at) DESC, c.created_at DESC, c.id`.
   Only the workspace `GET /clients` route passes the option.
   Alternative: sort in the browser from a new `lastMessageAt` field. Rejected: it changes the reply shape and adds a second place that knows the rule.
   Alternative: change the default order for every caller. Rejected: it silently reorders the admin conversations table, which is out of scope.

2. **No stored column.** A `clients.last_message_at` column would need a migration, a backfill and a write at every send and receive. The roster is tens of clients and the index covers the subquery, so computing at read time is enough.

3. **Reuse the roster tick for the live reorder.** Publish `publishInstanceClientsUpdated(instanceId)` after a message is marked sent and after an inbound message is stored. The browser already reloads the list on that tick as a background request, so no web change is needed.
   Places: `sendEmailWorker.ts` (three `markSent` calls), `twilio/sendAndRecord.ts`, the inbound WhatsApp handler, and the inbound email handler. Each already has the client row, so the instance id is at hand.
   Alternative: a new event type that carries the client id so the browser moves one row. Rejected: more code for the same visible result.

4. **Open client stays open.** `loadClients` keeps the current route when the open client is still in the new list, so nothing to build; it is covered by a check.

## Risks / Trade-offs

- [More list reloads: one per sent or received message] → The reload is one small query per open workspace tab; message volume per instance is low.
- [`listDeletedForInstance` is untouched, so the deleted list ignores the new rule] → Intended; the spec states it.
- [A message stored out of time order, for example a late webhook retry] → The rule uses the stored times, so the client moves by the stored time; no special handling.
