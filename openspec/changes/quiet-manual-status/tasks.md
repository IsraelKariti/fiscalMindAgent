## 1. The rule

- [x] 1.1 Add `src/agents/declarationOfCapital/manualStatusRules.ts` with the pure function `manualStatusChange(client, documents, target)`: it returns a refusal (`already_complete`, `list_not_settled` with the count of unsettled rows, `client_not_found` for a deleted client), "unchanged" when the client already has the target state, or the write of design D2. It uses `isListSettled` and the dot-state function of `mondayDocumentsStatus.ts`. Verify with a new `tests/manualStatusRules.test.ts` that covers every scenario of the requirements "Complete is accepted only for a settled list" and "Requests that are refused", and each of the three targets from each of the three source states
- [x] 1.2 Add `tests/manualStatusRules.test.ts` to the `test` script of `package.json`; verify `npm test` runs it and passes

## 2. The database writes

- [x] 2.1 Add `clients.setStatusByHand(id, write)` to `src/db/queries/clients.ts`: one conditional `UPDATE` (`deleted_at IS NULL AND goal_status = 'pending'`) that writes `goal_status`, `paused`, the `agent_fields` keys of design D2 including `status_set_by_hand_at`, and clears `next_reminder_at` / `next_reminder_reason`; it returns the row or null. Verified by task 3.3
- [x] 2.2 Add the condition `(c.agent_fields->>'status_set_by_hand_at') IS NULL` to `HANDOFF_NOTICE_DUE`, and make `clearHandedOff` and `setDueDate` remove `status_set_by_hand_at` with the other handoff markers. Verify the existing `tests/handoffNotice.test.ts` and `tests/collectionWindow.test.ts` still pass

## 3. The action

- [x] 3.1 Add the audit action `client.status_set_by_hand` to the action list of `src/audit/audit.ts` and its label in `web/src/i18n.tsx` (`stepActionLabels`, the one map the trace and the audit screen read; it is English for every action); verify `npm run typecheck` and `npx tsc -p web --noEmit` pass and `tests/audit.test.ts` passes
- [x] 3.2 Add `src/agents/declarationOfCapital/manualStatus.ts` with `applyManualStatus(clientId, target, adminUserId)`: under `withClientLock` it reads the client and its rows, calls the rule, calls `setStatusByHand`, then `removeFutureMessage(clientId, 'goal_changed')` and `clearDraftingState`, records one audit row (`actorType: 'admin'`, detail `{ clientName, from, to }`) and calls `publishClientUpdated`. The file imports no send function, no `notifyAccountant` function and no `syncMondayDocumentsStatus`. Verify with a test in `tests/manualStatusRules.test.ts` that reads the file as text and fails if it imports any of them
- [x] 3.3 Add `tests/manualStatusDb.test.ts` (database test, added to the `test:db` script): for each of the three targets it creates a client, applies the change, and asserts the stored fields of design D2, one audit row with the right `from` and `to`, no new row in `messages`, and that the client is returned by none of `listHandoffNoticeDue`, `listOverdueForAgentTypes`, `listDraftingWithoutSchedule`, `listDeliveredWithoutPlan` and the open-question reminder listing. It also asserts: a scheduled message is removed; a second identical request writes no second audit row; after `clearHandedOff` the mark is gone; after `setDueDate` the mark is gone. Verify `npm run test:db` passes

## 4. The route

- [x] 4.1 Add the handler `setClientStatusByHandWith(apply)` (new file `src/api/manualStatusAdmin.ts`; the function that applies is passed in, so the handler is tested with no database): strict zod body `{ status }`, the answers and codes of design D6, `req.realUserId` as the admin. Register `apiRouter.post('/admin/clients/:clientId/status', wrap(requireFullAdmin), wrap(setClientStatusByHandWith(applyManualStatus)))` in `src/api/router.ts`, and add the route to the list of full-admin routes in `tests/adminRoutesGuarded.test.ts`. Verify that test passes
- [x] 4.2 Add route tests to `tests/manualStatusRules.test.ts`: the route line carries the full-admin guard (the guard itself is tested in `tests/adminViewerDb.test.ts`: a limited admin and an accountant are refused), an unknown status gives `invalid_status`, each refusal has its code; verify `npm test` passes

## 5. Docs

- [x] 5.1 Add the new junctions to `docs/pipeline.md` (the rule, the apply function, the query, the new condition of the handoff notice listing) with the sentence that a new job that messages stopped clients must be added to `tests/manualStatusDb.test.ts`; verify each function named there exists with `grep`
- [x] 5.2 Add a short part "Status set by hand" to `docs/agents.md`: the three states, the refusal codes, that the board is not written, how the client returns to the agent; verify it names the route exactly as `router.ts` does
- [x] 5.3 Add the section "Status by hand" to `CLAUDE.md`: read the client first, say what the rule will do, send the one request through the owner's signed-in Chrome, never for a client the owner did not name; verify the address and the three status values match the handler

## 6. Checks before the commit

- [x] 6.1 Run `npm run typecheck`, `npm test` and `npm run test:db`; all pass
- [x] 6.2 Run `openspec validate quiet-manual-status --strict`; it passes
- [x] 6.3 Local check with the dev stack the owner runs: create a test client with a scheduled message, call the route for window ended with a full-admin session, and confirm the dot is orange, the message is gone, no message row and no other audit row (an email to the accountant writes one) was added, and the client is not in the list the 09:00 job reads (the job itself is not run by hand: it would act on every local client). Also confirm an accountant's session is refused

## 7. After the deploy (the owner's request)

- [x] 7.1 After the owner deploys to production and says to go: set client `883423f3-9d14-4721-adaf-d78d904492d8` to complete through the owner's Chrome, then read the client again and confirm the goal is complete, no message row was added, and the web and worker logs show no email and no monday write for that client
