## Why

Every Anthropic call of the platform goes out on one API key (`ANTHROPIC_API_KEY`), so Anthropic's console shows one total for all accountants. The app already records its own cost per accountant, but that number is the app's calculation (tokens times a price table), not what Anthropic billed. For some accountants the owner must know the Opus cost with full accuracy. That needs calls that are billed on keys of that accountant only, and never on the shared key.

## What Changes

- The generic key stays where it is: `ANTHROPIC_API_KEY` in the app settings of each environment. It serves every accountant that has no key of their own.
- An admin can save, on an accountant's admin page, two dedicated Anthropic API keys for that accountant: a main key and an optional backup key. The backup key can be added later; the page shows a note while it is missing.
- An accountant with a dedicated key never uses the generic key. Every Anthropic call made for that accountant goes out on the main key, or on the backup key when the main key is not usable.
- When Anthropic rejects a key (cancelled key, no credit, limit reached, a rate limit that does not pass), that key is set aside and the accountant's other key takes the calls. The admin gets one alert that names the accountant and the key.
- When no key of the accountant is usable, only that accountant's Anthropic work waits, in the same way work waits during a provider outage: nothing is lost, the accountant sees the neutral waiting state, and the admin sees it on every admin page. Other accountants are not affected and no provider hold opens.
- A set-aside key is checked again by itself at the outage probe interval, and at once when the admin presses "check again". When a key answers, it is used again and the accountant's waiting work continues by itself.
- Each key is a secret. It is stored encrypted in the database, the admin page never shows it again (only its last 4 characters and the date it was set), and it is never written to a log, an audit row or a call record.
- Before a key is saved, the server checks it with one very small Anthropic call. A key that Anthropic refuses is not saved.
- The admin can replace or remove each key. Removing the last key puts the accountant back on the generic key, and the page says so before the admin confirms.
- Each recorded LLM call says which key served it (the last 4 characters of the dedicated key, or nothing for the generic key). The accountant's admin page shows the calls and the cost the app recorded on the accountant's dedicated keys, to compare with Anthropic's console.
- Only Anthropic calls change. Gemini and OpenAI calls keep their keys. The evals harness and the outage probe always use the generic key.
- Sandbox and production each have their own database, so each one holds its own dedicated keys. Nothing is copied between them.

## Capabilities

### New Capabilities

- `accountant-anthropic-key`: the dedicated Anthropic API keys of an accountant (main and backup): who can set them, how they are stored and shown, which calls use them, that the generic key is never used for such an accountant, what happens when Anthropic rejects a key, how the accountant's work waits and recovers when no key is usable, and how the records show which key served a call.

### Modified Capabilities

- `llm-provider-outage`: one requirement is added. A provider hold on Anthropic is about the generic key only: a rejected dedicated key never opens it, the probe of the hold always uses the generic key, and while Anthropic is held, accountants with dedicated keys wait like everyone else.

## Impact

- **Database**: one new table for the dedicated keys (up to two rows per accountant: encrypted key, last 4 characters, set-aside state) and one new nullable column on `llm_calls` for the key hint. One migration.
- **LLM call path** (`src/gemini/anthropic.ts`, `src/gemini/generate.ts`, `src/gemini/llmCall.ts`, `src/gemini/outageRules.ts`): the Anthropic adapter takes the key per request instead of one fixed client; the retry loop moves between the accountant's keys; a call of an accountant with no usable key is refused like a call to a held provider.
- **Waiting and recovery** (`src/orchestration/outageRecovery.ts`, `src/queue/outageProbeWorker.ts`, `src/queue/replanWorker.ts`): the probe tick also checks set-aside keys; the recovery runs for one accountant's waiting clients.
- **Secrets** (`src/crypto/secretBox.ts`): reused as it is, with the existing `SECRET_ENC_KEY`. No new environment variable.
- **Admin API** (`src/api/admin.ts`, `src/api/router.ts`): new admin-only routes to read the key state (never the key), save, remove and re-check a key; the outage report also lists accountants whose keys are all set aside.
- **Admin UI** (`web/src/components/admin/AccountantPage.tsx`, `OutageBar.tsx`, `AdminLlmCalls.tsx`, `web/src/i18n.tsx`, `web/src/api.ts`): a key card on the accountant page; a line on the outage bar; one line in the call modal naming the key.
- **Alerts and audit**: alert rules for a set-aside key and for an accountant whose work waits; audit rows for save, remove, set-aside and restore.
- **Docs**: `docs/agents.md`, `docs/pipeline.md`, `.env.example` (a comment only).
- **Anthropic side (owner, by hand)**: the owner creates the two keys of an accountant in Anthropic's console. For an exact cost per accountant, both keys belong in one Anthropic workspace that is used for that accountant only. A key in a separate workspace does not share the prompt cache with the generic key.
- **Not affected**: accountants without a dedicated key, the per-stage model settings and backups, the daily spend cap, the usage and cost screens' existing numbers, the conversation with the client.
