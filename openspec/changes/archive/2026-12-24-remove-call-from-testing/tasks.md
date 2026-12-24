## 1. Remove a call from the test set

- [x] 1.1 `llmCallReruns.ts`: `deleteRunsOfCall`. `llmAdmin.ts` + `router.ts`: `DELETE /api/admin/llm-calls/:id/reruns` with the audit record (design D3). Tests in `tests/callRerunRoute.test.ts`. Verify with curl on local test rows: the runs and their results are gone, the original answer's result stays, the scores and the list change, non-admin 403, a call with no run answers 0.
- [x] 1.2 `web/src/api.ts`, `i18n.tsx`, `AdminCompare.tsx`, `styles.css`: the button and the in-app confirmation on the inner screen (design D4).
- [x] 1.3 Browser check on local test rows: the button shows only with a saved run; cancel deletes nothing; confirm returns to the main screen without the call; the call still opens by its link. Delete the test rows and cookie files after.
- [x] 1.4 Update `docs/agents.md`; run `npx tsc -p web --noEmit`, `npm run typecheck` and `npm test`; commit per the Git workflow.

## 2. Production

- [x] 2.1 After the user's deploy and the user's yes: remove the 7 calls of production whose original model is `claude-opus-5` through the route, and read the scores back (Haiku and Sonnet both 388 answers, no Opus card).
