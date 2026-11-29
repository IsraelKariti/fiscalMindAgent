## Why

The client list in the workspace sidebar is ordered by the day each client was added, newest first. The accountant cannot see which conversations moved last: a client who wrote a minute ago can sit at the bottom of the list.

## What Changes

- The sidebar client list is ordered by the time of the last message in each conversation, newest first.
- A message counts when it was really sent to the client or really received from the client. Drafts, held messages and discarded messages do not count.
- A client with no such message is placed by the time the client was added, as if that were its last message.
- The list reorders by itself when a message is sent or received, without a page reload. The open client stays open.
- The search box, the color buttons, the tax advisor picker and the questions button keep narrowing the list; they do not change the order.
- Not changed: the deleted-clients list (newest deletion first), the dashboard overview list, and the admin conversations table.

## Capabilities

### New Capabilities
- `client-list-order`: the order of the clients in the workspace sidebar list, and when that order is refreshed.

### Modified Capabilities

None.

## Impact

- `src/db/queries/clients.ts`: the roster query gets a last-message order for the workspace list.
- `src/api/workspace.ts`: the client-list route asks for that order.
- `src/queue/sendEmailWorker.ts`, `src/twilio/sendAndRecord.ts`, `src/webhook/onInboundWhatsApp.ts` (and the inbound email path): publish the existing "roster changed" tick after a message is sent or received.
- No database migration: the index `emails_client_id_idx (client_id, sent_at, created_at)` already serves the lookup.
- No change to the reply shape of the client-list route and no change in `web/` code: the browser already shows the list in the order it receives and already reloads it on the tick.
