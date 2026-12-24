## Why

The model testing tab compares Sonnet with Haiku. After every saved planner call was sent to Haiku, 7 of the calls turned out to have an original answer by Opus (11 turns). They put a third model on the score cards and give Haiku 399 answers against 388 of Sonnet. Today a call cannot leave the test set: a saved run can only disappear with its whole call, and no route or button removes one.

## What Changes

- An admin can remove one call from the test set. Removing deletes every saved run of that call, on every turn and every model, with the check results of those runs.
- The call itself is not touched: it stays in the LLM calls list, and it can be loaded and sent again later.
- The check results of the call's original answers are kept. They count for nothing while the call has no saved run, and they count again if the call is rerun.
- The inner screen of a call that has a saved run shows a "remove from testing" button. It opens an in-app confirmation that says how many saved runs will be deleted and that this cannot be undone.
- The removal is recorded in the audit trail.
- New admin route: `DELETE /api/admin/llm-calls/:id/reruns`.
- After the deploy, the 7 Opus calls of production are removed with this route (11 Haiku runs), so both models have the same 388 turns.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-model-comparison`: an admin can remove a call from the test set.

## Impact

- `src/db/queries/llmCallReruns.ts` (delete the runs of a call), `src/api/llmAdmin.ts`, `src/api/router.ts`, `tests/callRerunRoute.test.ts`.
- `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/components/admin/AdminCompare.tsx`, `web/src/styles.css`.
- `docs/agents.md`.
- No database change: `llm_call_answer_checks.run_id` already deletes with its run.
