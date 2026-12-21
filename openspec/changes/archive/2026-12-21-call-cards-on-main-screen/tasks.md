## 1. One card per call

- [x] 1.1 `src/llm/answerChecks.ts`: add `answerPreviewOf` (design D2) with tests in `tests/answerChecks.test.ts`: a sent message, a text item, only a tool call, an empty answer, a long text is cut, white space is collapsed.
- [x] 1.2 `src/db/queries/llmCallAnswerChecks.ts`: add `gradedCalls` (design D1) and remove `gradedAnswers`. `src/api/answerChecksAdmin.ts` and `src/api/router.ts`: add `GET /api/admin/llm-call-checks/calls`, remove `…/answers`. Verify with curl on local test rows: a call rerun on two models comes back once with three answers; the order of calls and of answers; `nextOffset`; non-admin 403; the old address 404.
- [x] 1.3 `web/src/api.ts` and `web/src/i18n.tsx`: the call entry and its answers; remove the answer-list call and type.
- [x] 1.4 `AdminCompare.tsx` and `styles.css`: `CallList` with one card per call (design D3); remove `AnswerList`.
- [x] 1.5 Browser check on local test rows: one card per call, the preview, the lines and their grades, a click on the top and on a line, "load more" left out for a short list. Delete the test rows and cookie files after.
- [x] 1.6 Update `docs/agents.md`; run `npx tsc -p web --noEmit`, `npm run typecheck` and `npm test`; commit per the Git workflow.
