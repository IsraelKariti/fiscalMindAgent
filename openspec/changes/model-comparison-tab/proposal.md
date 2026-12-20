## Why

Before moving the planner to another model, the admin wants to see how that model answers a real planner call. Today the only way is a full evals run (slow, about $15) or a hand-written script. The call log already keeps the request of every planner turn exactly as it was sent, so the same request can be sent again with another model and the two answers read side by side.

## What Changes

- A new admin tab "model comparison" (Hebrew UI: "השוואת מודלים"), routed at `#/compare` and `#/compare/<callId>`, placed right after the "LLM calls" tab.
- The admin pastes a planner call link (`<site>/#/llm-calls/<id>`) or a bare call id and loads the call.
- The left side shows the original call: its model, its answer (tool calls and text), its tokens and cost.
- The right side has a model picker and a "run" button. Run sends the stored request of the chosen turn again with only the model name changed, and shows the new answer, its tokens, cost and duration beside the original.
- A call of several turns is compared one turn at a time (a turn picker; the first turn by default).
- Every successful rerun is saved (its answer, model, tokens, cost, duration, who ran it and when), because the screen will be used often and old results must stay readable. With a call loaded, its saved runs are shown as a row of buttons (model and date) and a click shows one again. With no call loaded, the screen lists the calls that have saved runs, newest first.
- The rerun runs no tool, sends nothing to the client and writes nothing to the client's data. It is not added to the call log, so usage screens, the client's cost and the spend cap do not move. One audit event records who ran what and what it cost.
- First version limits: Anthropic calls only (the planner's provider in production), and the picker lists the Anthropic models of the app's model list.

## Capabilities

### New Capabilities
- `admin-model-comparison`: the admin "model comparison" tab — load a planner call by its link, rerun one of its turns on another model of the same provider, read the two answers side by side, and find the saved runs again later.

### Modified Capabilities

None. The call log, the call detail modal and the model settings keep their requirements.

## Impact

- Database: one new table `llm_call_reruns` (a new migration, number 110 today), one row per successful rerun, deleted with its call.
- Backend: a new pure module for the rerun request and its answer (`src/llm/callRerun.ts`); `src/llm/anthropic.ts` gains one exported function that sends a ready request body; a new query file `src/db/queries/llmCallReruns.ts`; four new admin routes in `src/api/llmAdmin.ts` (`GET /api/admin/llm-calls/:id/rerun-options`, `POST /api/admin/llm-calls/:id/rerun`, `GET /api/admin/llm-calls/:id/reruns`, `GET /api/admin/llm-call-reruns`) registered in `src/api/router.ts`; one new audit action `admin.llm_call_rerun`.
- Frontend: a new screen `web/src/components/admin/AdminCompare.tsx`; the route in `web/src/components/admin/routePaths.ts`; the tab in `web/src/components/AdminDashboard.tsx`; client functions in `web/src/api.ts`; Hebrew strings in `web/src/i18n.tsx`; styles in `web/src/styles.css`; the answer-item view, `CallPane` and `TokenTiles` of `AdminLlmCalls.tsx` are exported for reuse.
- No new dependency, no change to the planner, the tool loop, any prompt or the `llm_calls` table.
- Cost: every run is one paid call on the platform's own Anthropic key (`ANTHROPIC_API_KEY`), never on an accountant's dedicated key.
- Docs: `docs/agents.md` (admin observability list).
