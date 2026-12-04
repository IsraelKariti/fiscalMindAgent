## Context

See proposal.md for the motivation.

What the code does today:

- `llm_calls.request` holds the request as the code declared it (`requestForLog` in `src/gemini/requestLog.ts`), plus `sent`: the parts the adapter changed and the positions of the cache marks. It does not hold the provider-shaped body.
- The Anthropic body is built inline inside the call to `messages.create` (`src/gemini/anthropic.ts`); the OpenAI body is built before `fetch` (`src/gemini/openai.ts`); Gemini gets the request as declared, after `generate.ts` strips the fields that are not Gemini's.
- One `llm_calls` row is one call; a tool loop makes several provider requests inside it (`raw_usage` already holds one usage block per turn). `generateWithRetry` retries a turn up to 5 times.
- A stored planner request is about 135 KB. List queries already leave the payload columns out.

## Goals / Non-Goals

**Goals:**
- Show what was sent, not a reconstruction.
- No change to what is sent, and no risk to the call when storing fails.

**Non-Goals:**
- Bodies for calls recorded before this change (no rebuild, no backfill).
- The provider's raw response.
- Any change to the existing panes of the modal or to "copy details".

## Decisions

**1. Store the body at call time, in a new column.**
`llm_calls.sent_bodies json NULL` (`json`, not `jsonb`: `jsonb` reorders the keys of every object, and the body must read in the order it was sent — found while applying): an array, one body per model turn, filled for the planner stage only (`purpose === 'planner'`); null for every other stage. The owner needs the body to study the planner's cache; the other stages send one block and no input marks. A separate column, not a key inside `request`, so the call detail answer, "copy details" and `npm run call` stay the size they are, and the new route selects this one column.
Alternative considered and dropped on the owner's decision: rebuild the body at view time from the stored request. It saved space but showed today's code, not what was sent, and needed extra notes for old versions.

**2. Each adapter reports the body it sent.**
The adapter builds the body object once (`anthropicBodyOf`, `openAiBodyOf`, `geminiBodyOf`), tells it to its caller through an `onBody` callback right before sending, and sends that same object. The retry loop puts the body of the answered attempt on the answer (`sentBodies`, like `rawUsage`) and the body of the last attempt on the error of a call that failed for good. It keeps a body only for a stage that stores one, so no other answer or error carries a copy of its request. `generateWithRetry` keeps the body of the answered attempt (or the last attempt) and the tool loop collects one per turn, the same way it collects `raw_usage`. The body is the object given to the Anthropic SDK, the object serialized for the OpenAI `fetch`, and the request given to the Gemini SDK without `httpOptions`.
The API key and headers are never part of these objects; they are passed separately today. A test pins that no stored body holds the key value.

**3. A separate admin route, loaded when the section opens.**
`GET /api/admin/llm-calls/:id/payload` → `{ provider, bodies }` (`bodies: null` for a call without them; 404 for a call of another stage). The page shows the section only when the call's stage is the planner. The summary (block count, marks, the query section a marked block ends in) is computed in the page from the body shown, by a small pure function with tests: for Anthropic it walks `system` and `messages[].content[]` for `cache_control`; for the other providers it reports no marks. The section name of a marked block is the last `--- NAME [token] ---` opening border at or before the end of that block.

**4. JSON rendering.**
The page renders the JSON itself, as the existing raw sections do. A block object that holds `cache_control` gets a highlighted background and a badge with the lifetime. No JSON viewer library. The section scrolls inside the modal.

## Risks / Trade-offs

- [Database size: about 135 KB more per planner turn; planner rows about double, other rows do not grow] → Accepted by the owner. Postgres compresses large JSON values. If it becomes a cost, a later change can drop bodies older than N days; the page already handles a call without a body.
- [Returning the body from the adapters touches the hot path] → The body object is the one already built; no second build. Storing happens inside the existing try/catch of the call log, so a failure only logs.
- [A body on the error path may be missing] → Then `sent_bodies` is null or shorter than the turns; the section shows what exists, or the "not recorded" line.
- [Sensitive client text is stored a second time] → Same data and same access rule as `request` today: admin routes only.

## Migration Plan

1. Migration (next free number) adds the nullable column. Old code ignores it.
2. Deploy. New calls store bodies; old calls show the "not recorded" line.
3. Rollback: remove the section and the route; the column can stay.
