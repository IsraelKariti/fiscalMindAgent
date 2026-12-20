## Why

The model comparison tab saves every rerun, but it has no place to record whether the new answer is as good as the original. To decide on a model change the admin must open each saved run and read both answers again, and there is no total. The list of saved runs is also hidden as soon as a call is loaded, so the admin does not see what was already compared.

## What Changes

- A saved run can carry one **judgment**: a verdict ("equal enough" or "not equal"), a short reason, and when it was written. A new judgment of the same run replaces the old one.
- The app does not compute a judgment. A Claude Code session writes it later through a new admin route. This change builds the place for the result and the way to write it, not the judging itself.
- The list of saved comparisons becomes **one card per saved run** (one test) and shows the judgment on each card. It stays on the screen when a call is loaded, under the two answers. **BREAKING** for the list route `GET /api/admin/llm-call-reruns`: it returns runs instead of calls (only this screen reads it).
- A **summary** under the link field: for each pair of original model and rerun model, how many of the judged tests are equal enough, and how many tests are not judged yet.
- With a call loaded, the judgment of the shown run is shown above the two answers, and each saved-run button carries its verdict mark.
- A saved run gets its own address `#/compare/<callId>/<runId>`, so a card of the list opens exactly that test.
- Each written judgment adds one event to the audit trail.

Not in this change: the judging session itself and its rules for "equal enough", a button for the admin to set a judgment by hand, a filter on the list, deleting a judgment.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-model-comparison`: a saved run can carry a judgment written through an admin route; the list shows one card per saved run with its judgment and stays visible with a call loaded; a summary counts the judgments per model pair; a saved run has its own address; the shown run's judgment is shown with the comparison.

## Impact

- Database: a new migration (111) adds the judgment columns to `llm_call_reruns`. Production needs it.
- Backend: `src/db/queries/llmCallReruns.ts` (judgment write, list by run, summary), `src/api/llmAdmin.ts` and `src/api/router.ts` (one new write route, one new summary route, the list route changed), the audit event `admin.llm_call_rerun_judged`.
- Frontend: `web/src/components/admin/AdminCompare.tsx`, `web/src/components/admin/routePaths.ts`, `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/styles.css`.
- Tests: `tests/callRerunRoute.test.ts`, `tests/adminRoute.test.ts`, `tests/callLink.test.ts`.
- Docs: the model comparison paragraph of `docs/agents.md`.
- No change to a rerun itself, to the call log, to costs or to anything a client sees.
