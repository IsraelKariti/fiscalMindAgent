## 1. Report the body that was sent

- [x] 1.1 In `src/gemini/anthropic.ts`, build the request body as one object before `messages.create`, send that object, and report it through `onBody` (the retry loop puts it on the answer, and on the error of a failed call). Verify with tests on three fixture requests (planner with block cuts and three marks, a schema stage, a tool loop with a transcript) that the object given to the SDK is unchanged from today and equals `sentBody`.
- [x] 1.2 Do the same in `src/gemini/openai.ts` with the `fetch` body. Verify with tests on a schema stage and a tool stage that `sentBody` equals the parsed `fetch` body and holds no `Authorization` value.
- [x] 1.3 Do the same for the Gemini path in `src/gemini/generate.ts` (the request without `httpOptions`). Verify with a test.

## 2. Store it

- [x] 2.1 Add the migration (next free number) `llm_calls.sent_bodies json NULL` and run `npm run db:migrate`. Verify the column exists locally.
- [x] 2.2 Carry the body of the answered attempt (or the last one) out of `generateWithRetry`, collect one per turn in the tool loop next to `raw_usage`, and write the array in `llmCalls.insert` for the planner stage only; keep the column out of the list query, `getById` and `toAdminCall`. Verify with tests (`tests/sentBodies.test.ts`): one turn stores one body, several turns store them in order, a failed call stores the turns sent before it or the last attempt, another stage stores null. Verified on the local stack with a real two-turn Anthropic call and a real three-turn OpenAI call: the row holds one body per turn. A retried turn keeps one body by construction (each attempt overwrites the one before); storing happens inside the call log's existing try/catch.
- [x] 2.3 Verify with a test that the body an adapter reports never contains the configured API key values, and on the local stack that the stored row holds no key.

## 3. Serve it

- [x] 3.1 Add `llmCalls.getSentBodies(id)` and `GET /api/admin/llm-calls/:id/payload` (admin only) in `src/api/llmAdmin.ts` and `router.ts`. Verified against the running local server (the suite has no route harness): admin gets `{ provider, bodies }` (200), an old planner call gets `bodies: null`, a call of another stage 404, an unknown or malformed id 404, no session 401, an accountant's session 403, and the call detail answer carries no bodies.

## 4. The modal section

- [x] 4.1 Add the pure page function `payloadSummaryOf(provider, body)` (block count, marks with place, lifetime and the query section a marked block ends in). Verify with unit tests: Anthropic with three marks, Anthropic with none, OpenAI, Gemini.
- [x] 4.2 Add the client call in `web/src/api.ts` and the Hebrew texts in `web/src/i18n.tsx` (title, loading, error + retry, summary lines, turn picker, not recorded, copy, copied). Verify with `npm run typecheck`.
- [x] 4.3 Add the collapsed section under the raw usage section in `AdminLlmCalls.tsx`, for planner calls only: loads on first open, turn picker when there are several bodies, summary, JSON with marked blocks highlighted and a lifetime badge, its own copy button with the in-app confirmation, the "not recorded" line. Verify in the browser on a fresh local Anthropic planner call: the block count and the marks match `request.sent.cacheMarks`, and closing and reopening does not request again.
- [x] 4.4 Verify in the browser the other cases: a call with several turns (picker changes body and summary), an OpenAI call (no marks line), a planner call recorded before the change ("not recorded" only), a call of another stage (no section), and that the rest of the modal looks as before.

## 5. Finish

- [x] 5.1 Run `npm run typecheck` and the test suite. Verify both pass.
