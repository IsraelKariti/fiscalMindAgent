## Why

The model comparison tab now puts everything on one page: the link field, the summary, the judgment, the two answers and, far below them, the list. With a call loaded the admin must scroll past two long answers to reach the list, and the page mixes "all comparisons" with "this comparison". The grey "not judged yet" mark also does not stand out, and two reruns of one call on the same model look the same except for their time.

## What Changes

- The tab gets two screens. The **main screen** (`#/compare`) shows the link field, the summary and the list of comparisons, and nothing of one call. The **inner screen** (`#/compare/<callId>/<runId>`, or `#/compare/<callId>` for a call with no run chosen) shows only one comparison: a way back to the list, the judgment, and the two answers side by side with the model picker and the run button.
- A click on a list card opens the inner screen of that comparison. The summary and the list are no longer shown on the inner screen, and the link field is only on the main screen.
- **Colors for the three judgment states**, the same everywhere: green "equal enough", red "not equal", amber "not judged yet". A list card also carries its state's color on its edge, so the comparisons that wait for a judgment are seen at once.
- **Reruns of one call on the same model are numbered** ("run 2 of 3"), in the list, on the saved-run buttons and on the inner screen, so several runs on one model are told apart.
- The link field also accepts a comparison link (`<site>/#/compare/<callId>/<runId>`) and opens that comparison.
- A comparison link can be given to a Claude Code session: one new admin route returns the comparison (both answers of the turn, the models, the judgment) by its run id, and `CLAUDE.md` gets a "Comparison links" section that says how to read such a link and how to write its judgment.

Not in this change: a button that runs one model several times in one click (the admin clicks "run" again; each run is saved and numbered), a filter or search on the list, next/previous buttons between comparisons, keeping the list's scroll place when going back, the judging rules themselves.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-model-comparison`: the tab is split into a main screen (link field, summary, list) and an inner screen of one comparison; the three judgment states get fixed colors; reruns of one call on one model are numbered; the link field accepts a comparison link; one admin route returns a comparison by its run id.

## Impact

- Frontend: `web/src/components/admin/AdminCompare.tsx` (split into the main screen and the inner screen), `web/src/components/callLink.ts`, `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/styles.css`. The addresses and `routePaths.ts` do not change.
- Backend: `src/db/queries/llmCallReruns.ts` (run numbers in the list, one comparison by run id), `src/api/llmAdmin.ts` and `src/api/router.ts` (one new read route). No migration.
- Tests: `tests/callLink.test.ts`, `tests/callRerun.test.ts`.
- Docs: `CLAUDE.md` ("Comparison links"), the model comparison paragraph of `docs/agents.md`.
- No change to a rerun, to how a judgment is written, to the call log, to costs or to anything a client sees.
