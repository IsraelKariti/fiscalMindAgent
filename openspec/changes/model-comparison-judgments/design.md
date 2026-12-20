## Context

See proposal.md for the motivation. What the code already gives us:

- `llm_call_reruns` (migration 110) holds one row per answered rerun: call, turn, both models, answer, tokens, prices, cost, admin. No verdict or note; the first change listed "a verdict on a run" and "an address of one single run" as non-goals.
- `src/db/queries/llmCallReruns.ts`: `insert`, `listForCall(callId)` (all runs of a call) and `listCalls({ before, limit })` (one row per call, with the list of rerun models).
- `src/api/llmAdmin.ts`: `toAdminRerun` (row → camelCase), `adminListLlmCallReruns`, `adminListRerunCalls` (50 per page, `nextBefore`). All routes use `requireAdmin`. The rerun itself is `executeRerun(deps, input)` in `src/llm/callRerun.ts`, with injected dependencies, so `tests/callRerunRoute.test.ts` needs no database.
- `web/src/components/admin/AdminCompare.tsx`: the list (`SavedComparisons`) renders only when no call is loaded (`!callId`). The shown run is component state (`shownRunId`); the address holds the call only (`#/compare/<callId>`, `routePaths.ts`).
- Production data is reachable for a Claude Code session only through the admin's signed-in Chrome (`fetch` on `/api/admin/...`). The production database is not reachable directly. So a judgment must be writable over the admin API.

## Goals / Non-Goals

**Goals:**
- One judgment per saved run, readable by the screen and writable by a session that has only the admin's browser session.
- The list and the summary read the same rows, so their counts cannot disagree.
- No change to how a rerun is sent or saved.

**Non-Goals:**
- The judging session: its rules for "equal enough", a skill for it, and a read route that hands it both answers in one response. It can read `GET /api/admin/llm-calls/:id` and `GET /api/admin/llm-calls/:id/reruns` today. Its own change will add what it needs.
- A button on the screen to set or change a judgment by hand.
- Deleting a judgment (a wrong one is replaced by a new one).
- A filter or a sort on the list in the screen.
- A history of earlier judgments of one run (the audit trail has the events).
- A third verdict such as "better" or "cannot tell".

## Decisions

**D1. The judgment is four columns on `llm_call_reruns`, not a new table.**
Migration `111_llm_call_rerun_judgments.sql` (or the next free number):

- `judgment_verdict TEXT` with `CHECK (judgment_verdict IN ('equal', 'different'))`
- `judgment_reason TEXT`
- `judged_at TIMESTAMPTZ`
- `judged_by UUID REFERENCES users(id) ON DELETE SET NULL`
- one more `CHECK`: `judgment_verdict`, `judgment_reason` and `judged_at` are all NULL or all set.

A run has at most one judgment and a new one replaces it, so the judgment is a property of the run. The list and the summary then need no join.
Alternative considered: a `llm_call_rerun_judgments` table with one row per judgment. Rejected: it keeps a history nobody asked for, and every list and count query would need "the latest row per run".

**D2. Two verdict values, stored as `equal` and `different`.**
The owner asked for "equal enough" and a count of it. Two values keep the summary a plain "X of Y". The reason text carries the detail. The Hebrew labels are "שוות מספיק", "לא שוות" and, for no judgment, "טרם נשפטה".

**D3. One write route: `PUT /api/admin/llm-call-reruns/:runId/judgment`.**
Body `{ verdict: 'equal' | 'different', reason: string }`, zod-checked (`reason` trimmed, 1–2000 characters). Answers `{ run }` in the `toAdminRerun` shape. 404 for an id that is not a UUID or not a saved run, 400 for a bad body. `requireAdmin`, like the other routes. `judged_by` is `req.realUserId`.
`PUT` because the call sets the run's one judgment and is safe to repeat.
The work is a small function `executeJudgment(deps, input)` next to `executeRerun` in `src/llm/callRerun.ts`, with the row write and the audit write injected, so the test stubs them like the rerun test does.
Why an API route and not a script on the database: a Claude Code session reaches production only through the admin's Chrome session; a route works the same on the local stack and on production.

**D4. `toAdminRerun` gains `judgment`.**
`judgment: { verdict, reason, judgedAt } | null`. Every place that returns a run (the rerun route, a call's runs, the list) carries it, so the screen has one type.

**D5. The list route returns runs.**
`GET /api/admin/llm-call-reruns?before=&judged=` now returns `{ runs, nextBefore }`, one entry per saved run, ordered by `created_at DESC`, 50 per page; `before` is the `createdAt` of the last entry. `judged=false` keeps only runs with no judgment (for the judging session); the screen does not send it.
An entry has: `id`, `callId`, `turn`, `callTurns`, `fromModel`, `model`, `createdAt`, `callCreatedAt`, `clientName`, `judgment`. No answer text in the list.
`callTurns` is `json_array_length(lc.sent_bodies)` (the column is `json`, an array for every call that has a run); the card shows the turn only when it is above 1.
`callTurns` falls back to 1 when the column is not an array. `listCalls` in `llmCallReruns.ts` is replaced by `listRuns({ before, limit, judged })`; the index `llm_call_reruns_created_idx` already serves the order.
Alternative considered: keep one card per call and put a line per run inside it. Rejected: the owner's rule for admin screens is one card per item with no rows inside a card, and the unit that is judged and counted is the run.

**D6. The summary is its own route: `GET /api/admin/llm-call-reruns/summary`.**
One `GROUP BY from_model, model` over the whole table: `total`, `equal` and `different` (two `COUNT(*) FILTER`), ordered by the pair's newest run. Answers `{ pairs: [{ fromModel, model, total, equal, different }] }`. The screen derives "not judged yet" as `total - equal - different`.
Registered before any `:runId` route so `summary` is not read as an id.
Alternative considered: count in the browser from the loaded list. Rejected: the list is paged, so the counts would be wrong past 50 runs.

**D7. The address can name a run.**
`routePaths.ts`: the `compare` route gains an optional `runId`; `#/compare/<callId>/<runId>` parses and round-trips. `AdminCompare` takes `runId` from the route in place of the `shownRunId` state:

- on load, when `runId` is a run of the call, the turn is that run's turn and that run is shown; otherwise today's rule (`initialTurnOf`);
- a click on a saved-run button, a card of the list, and a new successful rerun navigate to the run's address;
- picking another turn navigates to `#/compare/<callId>` (the newest run of the turn is shown, as today).

The load effect keeps depending on the call id only, so moving between runs of one call does not read the call again.

**D8. Layout.**
- Summary: a row of small cards under the link field (`compare-summary`), one per pair, always above everything else.
- Judgment of the shown run: one full-width card between the turn picker and `compare-halves`. It is outside the two halves, so the three-part alignment of the halves is not touched.
- List: `SavedComparisons` renders always, as the last part of the page. With a call loaded it comes after the two halves. It keeps its own paging state; the parent tells it about a new run (prepend) and about the shown run (mark the card).
- Verdict marks reuse the existing badge colors: green for `equal`, red for `different`, neutral for not judged.

After a new rerun the screen reads the summary again (one cheap request) instead of patching counts by hand.

**D9. Audit.**
`executeJudgment` records `admin.llm_call_rerun_judged` with `targetType: 'llm_call'`, `targetId: callId` and the detail `{ rerunId, turn, fromModel, model, verdict }`, with no client id, the same way `admin.llm_call_rerun` stays out of the client's trace. The reason text is not copied into this event.
Found while building: `requireAdmin` already records every changing admin request (`auditAdminMutation`, action `admin.put:/admin/llm-call-reruns/:runId/judgment`), refused ones too, with the request body. So the reason text is in that general event, and a refused request leaves that general event but no judgment event. The rerun route has the same pair of events.

## Risks / Trade-offs

- [The list route changes shape] → Only `AdminCompare.tsx` reads it; server and screen ship in one deploy. A browser tab opened before the deploy shows a list error until refresh.
- [A session writes a wrong judgment] → A new judgment replaces it, and the audit trail keeps each write.
- [The judge writes the reason in English on a Hebrew screen] → The reason is shown as written, in its own direction (`dir="auto"`). The language is a rule for the judging session's own change.
- [Two runs saved in the same millisecond break the `before` paging] → Same risk as today's list; acceptable for a hand-driven admin screen.
- [The list under two long answers is far down the page] → The summary is on top, and `#/compare` (the tab) still shows the list right under the field.

## Migration Plan

1. Deploy runs migration 111; the columns are nullable, so every saved run starts as "not judged yet".
2. Rollback: the old code ignores the new columns; no data change is needed.
