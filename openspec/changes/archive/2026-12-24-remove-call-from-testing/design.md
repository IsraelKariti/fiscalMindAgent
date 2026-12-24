## Context

The test set is derived: `ANSWERS` in `llmCallAnswerChecks.ts` is the answer of every row of `llm_call_reruns` plus the original answer of every turn that has such a row. So a call leaves the test set exactly when it has no row in `llm_call_reruns`. `llm_call_answer_checks.run_id` is `ON DELETE CASCADE`; the results of original answers are keyed by `(call_id, turn)` with `run_id IS NULL`. Run numbers are computed per call, turn and model (`NUMBERED_RUNS`), and the spec says a number never changes.

## Goals / Non-Goals

**Goals:** one way to take a call out of the test set; the scores of production hold Sonnet and Haiku on the same turns.

**Non-Goals:** deleting one run alone; a rule that hides a model; a bulk screen; removing by model.

## Decisions

**D1. Remove the whole call's runs, never one run.** `deleteRunsOfCall(callId)` = `DELETE FROM llm_call_reruns WHERE call_id = $1 RETURNING id`. Run numbers stay stable, because no run of a call survives its siblings. Alternative: a rule "leave out calls whose original model is X" — rejected: it hard-codes today's question into the test set, and the rows would still be there.

**D2. Keep the results of original answers.** They are not read while the call has no run (`ANSWERS` starts from the runs), and judging one answer costs about 75,000 tokens of a session, so a later rerun gets them back for free.

**D3. Route and audit.** `DELETE /api/admin/llm-calls/:id/reruns` (`requireAdmin`) → `{ deleted: n }`; 404 for an id that is not a uuid. When `n > 0` it records `admin.llm_call_test_removed` with the call id and `n`.

**D4. The button.** In the head of the inner screen (`CompareDetail`), shown when the call has a saved run. It opens the app's own modal (the pattern the other admin screens use; never `window.confirm`), with the number of saved runs. Confirm → the route → `#/compare`.

**D5. Production.** After the user deploys, the 7 calls whose model is `claude-opus-5` are removed through the route from the user's signed-in Chrome, after the user's yes to that deletion.
