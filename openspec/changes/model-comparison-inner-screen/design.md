## Context

See proposal.md for the motivation. What the code has today (after `model-comparison-judgments`):

- `web/src/components/admin/AdminCompare.tsx` is one component for the whole tab. It always renders the lead text, the link field and the summary, then the loaded call (`LoadedCall`: turn picker, `RunJudgment`, the two halves), then the list (`SavedComparisons`). To keep the list and the summary right after a new rerun it holds extra state (`newRuns`, `savedCount`) and scrolls to the top when a list card is clicked.
- The addresses already exist in `routePaths.ts`: `#/compare`, `#/compare/<callId>`, `#/compare/<callId>/<runId>`. The shown run follows the address (`initialShownOf` in `callLink.ts`).
- The verdict colors: `VerdictBadge` uses `badge-success` / `badge-danger` / `badge-neutral`; `VerdictDot` uses green / red / grey. "Not judged yet" is grey, the same as the model badges beside it.
- Two runs of one call, turn and model are already saved as two rows of `llm_call_reruns`. Nothing numbers them: the list cards and the saved-run buttons differ only by their time.
- `callIdOfText` takes the last id of the pasted text. For a comparison link that is the run id, so the field cannot load such a link today.
- A Claude Code session reads production only through the admin's Chrome session (`fetch` on `/api/admin/...`). To read one comparison it needs two requests today (`/llm-calls/:id` for the original, `/llm-calls/:id/reruns` for the run) and must cut the original answer to the run's turn itself.

## Goals / Non-Goals

**Goals:**
- One screen for "all comparisons", one screen for "this comparison", with no shared scroll.
- A comparison waiting for a judgment is seen at once in the list.
- Several runs of one call on one model are told apart by a stable number.
- A pasted comparison link is enough for a Claude Code session to read the comparison in one request.

**Non-Goals:**
- A button that sends one model several times in one click. The admin clicks "run" again; every run is a paid call the admin starts.
- Grouping list cards by call, a filter, a search or a sort on the list.
- Next / previous buttons between comparisons, and keeping the list's scroll place after "back".
- A local script for comparison links (`npm run comparison`): the local stack has no Anthropic planner calls, so there is nothing local to read.
- New addresses. The three addresses stay as they are.

## Decisions

**D1. Two components in `AdminCompare.tsx`: `CompareMain` and `CompareDetail`.**
`AdminCompare` only chooses: no call in the address → `CompareMain`, else `CompareDetail`. Each mounts when its screen opens, so the main screen reads the summary and the list again on every visit (a judgment written meanwhile shows up), and the `newRuns` / `savedCount` state and the scroll code of today go away.
`CompareDetail` is today's `LoadedCall` with its loading logic, plus a head: the link back (`#/compare`), the client name, the model pair and the run number. It scrolls the window to the top when its call or run changes because of a card click or a first open.
Alternative considered: keep one page and move the list above the comparison. Rejected: the owner asked for an inner screen with only the comparison.

**D2. Loading from the field checks the call before it leaves the main screen.**
"Load" parses the text, asks `GET /api/admin/llm-calls/:id/rerun-options` (small, already exists), and only then changes the address. 404 → "this call is not in this environment" under the field; the admin stays on the main screen. An inner-screen address opened directly with an unknown call shows the same text on the inner screen with the link back.
Why: without the check the error would appear on a nearly empty inner screen, one click away from the field the admin has to fix.

**D3. The field understands comparison links.**
A new pure function `compareTargetOfText(text)` in `callLink.ts` returns `{ callId, runId }`: when the text holds `#/compare/<id>` or `#/compare/<id>/<id>` it takes the ids from there; otherwise `callId` is `callIdOfText(text)` and `runId` is null. `callIdOfText` itself does not change (the `npm run call` rule).

**D4. Colors: amber for "not judged yet".**
`VerdictBadge` uses `badge-pending` (the existing amber badge) in place of `badge-neutral`; `VerdictDot` uses `var(--pending)`. A list card gets a 4px edge on its reading-start side (`border-inline-start`) in the state's color: `var(--success)`, `var(--error)`, `var(--pending)`. The summary's "not judged yet" line uses `var(--pending)`. One helper maps a judgment to its state name (`equal` / `different` / `none`) so every place uses the same class suffix.
Alternative considered: color the whole card background. Rejected: the reason text must stay readable, and an edge is enough to scan a long list.

**D5. Run numbers are computed, not stored.**
The number of a run is its place by `created_at` among the rows with the same `call_id`, `turn` and `model`; the total is the count of those rows. Runs are never deleted alone (only with their call), so a number never changes.
- List and the new read route: SQL window functions in a subquery over the whole table, before the paging and the `judged` filter: `ROW_NUMBER() OVER (PARTITION BY call_id, turn, model ORDER BY created_at, id)` and `COUNT(*) OVER (PARTITION BY call_id, turn, model)`. The table is small (one row per hand-started rerun).
- Inner screen: it already holds every run of the call, so a pure function `runNumbersOf(runs)` in `callLink.ts` gives `id → { number, total }`. A new run in the same visit is numbered without another request.
The UI shows "הרצה N מתוך M" only when the total is above 1.
Alternative considered: a `run_number` column set on insert. Rejected: it needs a migration and a backfill, and two runs started at the same moment could take the same number.

**D6. One read route: `GET /api/admin/llm-call-reruns/:runId`.**
Answers `{ run, call, original }`:
- `run`: the `toAdminRerun` shape plus `runNumber` and `runsOnModel`;
- `call`: `{ id, createdAt, clientName, model, turns }`;
- `original`: the items of the call's stored `response` whose turn is the run's turn (an item without a turn belongs to turn 1 — the rule of `callTurnsOf`), as a JSON string in the same list format as `run.response`. When the stored response is not a list of items, the whole response text.
The cut is a pure function `originalAnswerOfTurn(response, turn)` in `src/llm/callRerun.ts`, unit-tested. 404 for a bad or unknown id. `requireAdmin`. Registered after `/admin/llm-call-reruns/summary`, so `summary` is never read as an id.
The route gives no prompt: a session that needs what the model was asked reads `GET /api/admin/llm-calls/<callId>` as today.

**D7. `CLAUDE.md` gets a "Comparison links" section.**
Next to "Step links": a pasted `<site>/#/compare/<callId>/<runId>` names one saved rerun; read it through the user's Chrome with `fetch('/api/admin/llm-call-reruns/<runId>', { credentials: 'include' })` (never open the page itself), and write its judgment with `PUT /api/admin/llm-call-reruns/<runId>/judgment` and `{ verdict, reason }` only when the user asks for a judgment. No judging rules are written there; they belong to the judging change.

## Risks / Trade-offs

- [After "back" the list starts at its top and at its first page] → Accepted for now; the amber edge makes the waiting comparisons easy to find again. Keeping the place is a later change if it bothers.
- [The summary and the list are read again on every visit to the main screen] → Two small requests; it is also what makes a fresh judgment appear.
- [A run saved on the inner screen is not in a list that is not on screen] → The main screen reads the list when it opens, so nothing has to be patched by hand.
- [Window functions scan the whole reruns table for each list page] → The table grows by hand-started reruns only; the index on `(call_id, created_at)` helps the partition.
- [Amber is also the "running" text color on the inner screen] → The running text is a sentence in the right half, the verdict is a badge; they do not sit together.
