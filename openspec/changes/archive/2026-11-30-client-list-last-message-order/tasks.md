## 1. Order in the roster query

- [x] 1.1 Add the option `order: 'lastMessage'` to `clients.listForInstance` in `src/db/queries/clients.ts` with the ORDER BY of design decision 1; the default order stays `created_at DESC`. Verify: `npm run typecheck` passes.
- [x] 1.2 Pass `order: 'lastMessage'` from the workspace `GET /clients` route in `src/api/workspace.ts` (live list only, not `?deleted=1`). Verify: with the dev stack running, the JSON of the route lists the client with the newest sent or received message first.
- [x] 1.3 Add a DB test `tests/clientListOrder.test.ts` (same style as `tests/testClientVisibility.test.ts`, runs under `npm run test:db`): received message newer than a sent one, a draft that does not move a client, a client with no messages placed by its creation time, a test client included with `includeTest`, and the default order unchanged without the option. Verify: `npm run test:db` passes.

## 2. Live reorder

- [x] 2.1 Publish `publishInstanceClientsUpdated(<instance id>)` after each `emails.markSent` call in `src/queue/sendEmailWorker.ts` and `src/twilio/sendAndRecord.ts`. Verify: `npm run typecheck` passes and every `markSent` call site has the publish next to it (grep).
- [x] 2.2 Publish the same tick after an inbound message is stored as received: `src/webhook/onInboundWhatsApp.ts` and the inbound email handler that calls `emails.insertInboundIfNew`. Publish only when a new row was stored. Verify: `npm run typecheck` passes and every `insertInboundIfNew` call site has the publish (grep).

## 3. Docs and checks

- [x] 3.1 Update the comments on `INSTANCE_CLIENTS_CHANNEL` in `src/events/clientEvents.ts` and on the `/events` route in `src/api/workspace.ts` to say the tick also fires on a sent or received message. Verify: both comments name the new trigger.
- [x] 3.2 Run `npm run typecheck` and `npm test`. Verify: both pass.
- [ ] 3.3 Browser check with the dev stack (owner runs `npm run dev`): open the workspace, send a WhatsApp message from a client that is low in the list, and see it move to the top without a reload while the open client stays open. Also check the search box and a color button keep the order, and the deleted-clients list is still by deletion time.
