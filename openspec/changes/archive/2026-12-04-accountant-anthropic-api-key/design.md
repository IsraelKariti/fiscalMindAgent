## Context

See `proposal.md` for the motivation. What the code does today:

- `src/gemini/anthropic.ts` builds one Anthropic client for the whole process from `env.ANTHROPIC_API_KEY` (`getClient()`), and `generateContentAnthropic(request)` always uses it.
- `src/gemini/generate.ts` · `generateWithRetryDetailed(request, log, …)` is the one place every provider request is sent from. It already receives `log.userId` (the accountant that owns the client), `log.sink` (the evals harness writes to a file sink) and it writes the `llm_calls` row.
- `src/gemini/llmCall.ts` · `runLlmCall` checks the provider holds before a call (`outageRules.ts` · `routeUnderHold`); `runWithBackup` collects the failures of a call and `holdAfterFailure` turns them into a provider hold with `outageKindOf`. A 401 from Anthropic gives kind `auth` and opens a hold on Anthropic for every accountant.
- A stage that gets `ProviderHeldError` holds its work instead of judging it (`orchestration/outageHold.ts` · `holdClientForOutage` marks the client; messages wait for the safety check; files stay pending). `orchestration/outageRecovery.ts` re-runs the held work of every client of a provider when the probe (`queue/outageProbeWorker.ts`) gets an answer. The recovery order lives in `outageRecoveryCore.ts` behind injected dependencies (`createOutageRecovery(deps)`).
- `src/crypto/secretBox.ts` encrypts secrets at rest (AES-256-GCM, key from `SECRET_ENC_KEY`). The modules that use it encrypt and decrypt inside the query module, so callers only see plain values.
- Two processes send LLM calls: the web app and the worker. They share state only through the database.
- Every LLM call site passes the accountant's id in its log context (`client.user_id` or `ctx.userId`).

## Goals / Non-Goals

**Goals:**

- Up to two dedicated Anthropic keys per accountant, chosen at the single place where requests are sent.
- A hard rule: an accountant with a dedicated key never sends an Anthropic request on the generic key. The rule holds in every failure case.
- When no dedicated key is usable, that one accountant's work waits and recovers with the machinery that already exists for provider holds, not with a second copy of it.
- The secrets are readable in exactly one module and never leave the server.
- The records say which key served a call, and the admin page shows a check number that proves no call went out on the generic key.

**Non-Goals:**

- Dedicated keys for Gemini or OpenAI. A stage's backup model on another provider still runs on the shared key of that provider.
- An accountant typing their own key (only an admin sets it).
- Reading the real billed cost from Anthropic's usage API into the app.
- Creating Anthropic workspaces or keys from the app. The owner creates them by hand in Anthropic's console.
- Letting an accountant with working dedicated keys keep running while Anthropic is held for a problem of the generic key. The provider hold stays provider-wide (see the `llm-provider-outage` delta).

## Decisions

### 1. A table of its own, one row per key

New table `accountant_anthropic_keys` (migration `089`):

| column | meaning |
|---|---|
| `user_id` UUID, references `users(id)` ON DELETE CASCADE | the accountant |
| `slot` TEXT, `main` or `backup` (CHECK) | which of the two keys; primary key is (`user_id`, `slot`) |
| `api_key` TEXT NOT NULL | the key, encrypted (`enc:v1:…`) |
| `key_hint` TEXT NOT NULL | the last 4 characters, plain |
| `set_by` UUID, references `users(id)` ON DELETE SET NULL | the admin who saved it |
| `created_at` TIMESTAMPTZ NOT NULL | when the slot was first filled; kept on a replacement |
| `set_at` TIMESTAMPTZ NOT NULL | when the current key was saved; reset on a replacement |
| `rejected_at` TIMESTAMPTZ NULL | set while the key is set aside |
| `rejected_kind` TEXT NULL | `auth`, `billing`, `quota`, `rate_limit` or `unreadable` |
| `rejected_error` TEXT NULL | Anthropic's error text, capped at 600 characters |
| `last_checked_at` TIMESTAMPTZ NULL | the last check call on a set-aside key |

An accountant "has a dedicated key" when a row exists, whatever its state. The time the accountant got a main key is the `created_at` of the `main` row.

Why not columns on `users`: `users` rows are read in many places and parts of them are sent to the browser. A secret in its own table can only be read through one query module (`src/db/queries/accountantAnthropicKeys.ts`), which encrypts on write and decrypts on read like `mondayOauthTokens.ts`.

`llm_calls` gets one nullable column `dedicated_key_hint` TEXT, with a partial index on `(user_id)` WHERE `dedicated_key_hint IS NOT NULL` for the key card's totals.

### 2. The keys are read from the database before every Anthropic request, with no cache

New module `src/gemini/anthropicKeys.ts`. `resolveAnthropicKeys(userId)` returns `{ dedicated: false }` or `{ dedicated: true, usable: [{ slot, apiKey, hint }], rejected: [{ slot, kind, error, at }] }`, the usable keys in the order main, backup. It is one primary-key lookup, about a millisecond beside a model call of seconds.

Why no cache: a cache means a window in which the other process still sends on the generic key after the first key was saved, or still sends on a key that was removed. The accuracy rule does not allow that window. A row that cannot be decrypted is marked set aside with kind `unreadable` and counted as rejected.

Alternative considered: a 30 second per-process cache like the hold state. Rejected for the reason above.

### 3. The key is chosen in `generateWithRetryDetailed`

A request looks for dedicated keys only when all of these hold: the provider is Anthropic, the call has a log context with a `userId`, and the log's sink is the database. This excludes, with no extra flag, the evals harness (file sink) and the provider probe (no `userId`).

`generateContentAnthropic(request, apiKey?)` takes the key as an argument. The module keeps a small map from key to client instead of one client; a call without the argument uses `env.ANTHROPIC_API_KEY` as today. For a `dedicated: true` accountant the argument is always given, so the generic client cannot be reached by mistake: when `usable` is empty the function throws before any request (decision 5).

### 4. A rejected key is handled inside the retry loop

New pure rule in `outageRules.ts`: `dedicatedKeyRejectionOf(err)` returns `'now'` when `outageKindOf(err)` is `auth`, `billing` or `quota`, `'after_retries'` when it is `rate_limit`, else `null`. In the `catch` of the loop, when the failed attempt used a dedicated key:

- `'now'`: `setKeyAside(userId, slot, hint, kind, message)` runs. If the accountant has another usable key, the loop continues on it at once; the change does not count as an attempt and has no back-off sleep. If not, the loop throws the accountant-held error (decision 5).
- `'after_retries'`: the loop retries on the same key as today. When the attempts are used up, the key is set aside with kind `rate_limit`, and the loop continues on the other usable key with a fresh attempt count, or throws the accountant-held error.
- `null` (server error, timeout, network, a plain bad request): today's handling on the same key. The error leaves the function as a normal provider error, so the existing code may open a provider hold for a server error or an unreachable provider, as the `llm-provider-outage` delta says.

`outageKindOf` gets one more text pattern: Anthropic's answer when a workspace or organization usage limit is reached ("You have reached your specified API usage limits", HTTP 400) is kind `quota`. Today that text is not recognized and would look like a bad request.

`setKeyAside` updates the row only `WHERE user_id = $1 AND slot = $2 AND key_hint = $3 AND rejected_at IS NULL`. The hint guard stops a late call that still holds an old key from setting aside a key that was just replaced. Only when a row changed it writes the audit row and raises the alert: rule `llm.dedicated_key_rejected` (scope = accountant id and slot, warning), and, when no usable key is left, rule `llm.accountant_keys_unusable` (scope = accountant id, critical). Both use the 60 minute throttle.

### 5. "No usable key" is not a new hold record: it is derived, and it reuses `ProviderHeldError`

An accountant is key-held exactly when `resolveAnthropicKeys` returns `dedicated: true` with an empty `usable` list. Nothing else is stored, so the state cannot disagree with the key rows.

- **Before a call** (`runLlmCall`): when the primary or the backup model is on Anthropic and the call belongs to an accountant, the key state is read and the pure `holdsForCaller(holds, keyState)` adds an Anthropic hold to the hold state of this one call when the accountant is key-held (kind and text of the main key's rejection). `routeUnderHold` then does what it does for a provider hold: a backup model on a free provider takes the call, else `ProviderHeldError` is thrown before anything is sent.
- **Inside a call** (decision 4, the last key was just rejected, or a later turn of a tool loop finds no usable key): the loop throws `ProviderHeldError('anthropic', kind, message)` with a new field `accountantUserId`. `runWithBackup` treats this error from the primary like a provider failure for one purpose only, sending the request to the stage's backup model on another provider when there is one. `holdAfterFailure` opens no hold for it (`outageKindOf` gives `null`) and the error reaches the stage.
- **In the stage**: nothing changes. Every stage already turns `ProviderHeldError` into held work (`holdClientForOutage`, messages waiting for the safety check, files pending). The client is marked with `outage_held_provider = 'anthropic'` as today; the trace step's detail also names "accountant keys" when `accountantUserId` is set.
- **The deferred planner run** (`queue/replanWorker.ts`): `plannerHeld()` becomes `plannerHeld(client)` and also answers true when the planner's route is held for this client's accountant.

Alternative considered: a second hold record per accountant in `app_settings` beside `llm_outage`. Rejected: it would be a copy of a fact the key rows already hold, and two copies can disagree.

### 6. Check, restore and recovery

`checkAnthropicKey(apiKey, { userId, hint })` sends one direct `messages.create` with a throwaway client: the cheapest Anthropic model of the catalog (today `claude-haiku-4-5`), the text "ping", a small `max_tokens`, a 20 second timeout, no SDK retries. An answered check writes one `llm_calls` row (purpose `key_check`, the accountant, the hint, the real usage and cost), so the app's record of the key is complete. A failed check writes no row (Anthropic bills nothing for it) and never opens a hold. A failure is turned into a kind with `outageKindOf` and shown with the existing plain-word labels plus Anthropic's text.

Format checks before the call: trimmed, starts with `sk-ant-`, does not start with `sk-ant-admin`.

`probeSetAsideKeys()` in `orchestration/outageRecovery.ts` runs on the probe worker's tick after `probeAllHolds()`, and for one accountant from the admin's "check again": every set-aside key whose kind is not `unreadable` gets a check; success clears the rejection columns; failure updates `rejected_error` and `last_checked_at`. When an accountant goes from no usable key to at least one, `recoverAccountant(userId)` runs and the informational alert `llm.accountant_keys_recovered` is raised with the counts.

`recoverAccountant` is a second instance of `createOutageRecovery` with two dependencies changed: `heldClients` returns the held clients of that accountant (`clients.user_id`), and `stillHeld` asks whether the accountant is key-held again. The order of the work, the "stays held when it hits a hold again" rule and the planner request are the shared core. The same function runs after the admin saves a key that passes its check, and after the admin removes the last key (the accountant is then back on the generic key).

The existing recovery of a provider hold needs no change: it re-runs the clients marked for the provider; a client whose accountant is key-held hits the accountant-held error again and keeps its marker for `recoverAccountant`.

The one calm acknowledgement (`acknowledgeHeldClients`) is extended with one more source of "old enough" waits: an accountant whose latest `rejected_at` is older than `LLM_OUTAGE_ACK_AFTER_SECONDS`.

### 7. Which key a call row names

`generateWithRetryDetailed` returns the hint of the key that the last request used and passes it to `recordLlmCall`, which writes `dedicated_key_hint` (also on an error row). A tool loop writes one row for all its turns: the row names the key of its last turn. Every key the loop used belongs to the same accountant, so the row's cost is the accountant's whichever key it names.

A change of key inside a client's call is one trace step: `keySwitchStepOf(purpose, model, fromHint, toHint, kind, message)` in `wireRequest.ts` builds a step with action `api_key_switch`, recorded under the same condition as the other code steps (`traceStepsEnabled(log)`).

The check number of the card is one query: Anthropic rows of the accountant with no hint whose start time (`created_at` minus `duration_ms`) is later than the `created_at` of the `main` row.

### 8. Admin API

All behind `requireAdmin`, all replies without a key:

- `GET /api/admin/accountants/:userId/anthropic-keys` → `{ available, dedicatedSince, main, backup, totals: { calls, cost }, genericCallsSince, waitingClients }`. `main` and `backup` are `null` or `{ hint, setAt, setAside: null | { kind, error, at, lastCheckedAt }, calls, cost }`. The totals live on this detail route, not on the accountants list, so the list stays cheap.
- `PUT …/anthropic-keys/:slot` with `{ apiKey }` → slot rules (backup needs a main key; the two keys differ), format check, `checkAnthropicKey`, upsert (clears the rejection columns, resets `set_at`), audit, recovery when the accountant was key-held, reply as GET. A refusal answers 400 with `{ error, kind, detail }`.
- `DELETE …/anthropic-keys/:slot` → refused for `main` while a `backup` row exists; delete, audit, recovery when it was the last key and clients waited.
- `POST …/anthropic-keys/:slot/check` → the check of decision 6 for that key; reply as GET plus the check result.
- `GET /api/admin/llm-outage` (existing) also returns `accountantKeyHolds: [{ userId, name, kind, since, waitingClients }]` for the bar.

The server refuses the key routes for an account that is an admin or a staff viewer, and when `env.ANTHROPIC_API_KEY` is not set.

### 9. Admin UI

A card on `AccountantPage.tsx`, between the agents card and the spend card, shown only when `available` is true and the row is not a staff viewer. Two rows, main and backup. Each row is in one of three states: empty (a password-type field and "save"), set (hint, date, calls and cost on this key, "replace", "remove", "check again"), set aside (the same plus a red note with the reason, the error text, the time and the last check). Above the rows: the totals on the dedicated keys and the check number ("0 calls on the generic key since the main key was set"). A note when there is no backup key. A red line with the number of waiting clients when no key is usable. "Remove" opens an in-app confirmation dialog (no browser dialog); for the last key the dialog names the generic key. The field is cleared after every save attempt. Strings in Hebrew and English in `web/src/i18n.tsx`.

`OutageBar.tsx` draws one line per item of `accountantKeyHolds`, with a link to the accountant's page.

The call modal in `AdminLlmCalls.tsx` gets one line when `dedicatedKeyHint` is set.

## Risks / Trade-offs

- [An accountant with dedicated keys stops when both keys fail, even while the generic key works] → This is the owner's choice: accuracy before availability. The backup key, the alert, the bar line and the automatic check keep the wait short. Two keys in one Anthropic workspace fail together on a credit or limit problem; the owner can put the backup key in a second workspace of the same accountant.
- [A key in another Anthropic workspace does not share the prompt cache with the generic key, so that accountant's planner calls pay their own cache writes] → Accepted and written in the docs. It is also what makes that accountant's cost exact.
- [A change from the main key to the backup key in the middle of a tool loop can lose the prompt cache when the keys are in different workspaces, and Anthropic may drop the earlier thinking blocks] → Happens once per set-aside event. Anthropic drops blocks it cannot read without an error.
- [One more database read before every Anthropic request] → A primary-key lookup on a table of a few rows. Only calls with an accountant on Anthropic pay it.
- [The decrypted keys pass through the memory of both processes] → Same exposure as the generic key in the environment. The keys are never logged, and without a cache they are not kept between calls (only inside the client map of the adapter).
- [A stage's backup model on another provider can serve an accountant whose Anthropic keys are all set aside, and that cost is on the shared key of that provider] → It is the existing backup rule and is visible as a fallback row. The exact number the owner needs is the Anthropic cost, which stays on the dedicated keys only.
- [Anthropic's usage-limit answer is recognized by its text] → One line in `outageKindOf` with a test. An unknown wording fails the call like a bad request, is visible in the call browser, and never falls to the generic key; the pattern is then extended.
- [A wrong `SECRET_ENC_KEY` makes stored keys unreadable] → The keys are set aside with kind `unreadable`; the accountant's Anthropic work waits and the admin sees the state on the card and the bar. The generic key is still not used.
- [A call that was already running on the generic key when the first key was saved is answered after the save] → It started before the accountant had a key, so it is correct that it has no mark. The check number counts by start time and leaves it out.

## Migration Plan

1. Deploy with migration `089` (new table, new `llm_calls` column and index). No existing row changes; with no key saved, every call behaves exactly as today.
2. The owner creates the two keys of an accountant in Anthropic's console, in a workspace used for that accountant only, and saves them on the accountant's page, first in sandbox, then in production.
3. Rollback: remove the keys on the admin page (or empty the table); the accountants go back to the generic key. Older code ignores the table and the column.

## Open Questions

- Later, should the card also show Anthropic's own billed number, read with an Anthropic admin key? Not needed for this change.
