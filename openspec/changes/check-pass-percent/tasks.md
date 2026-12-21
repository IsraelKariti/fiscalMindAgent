## 1. The check list and the route

- [x] 1.1 `src/llm/answerChecks.ts`: `explainHe` on `AnswerCheck` and on every entry of `ANSWER_CHECKS` (design D3). `src/api/answerChecksAdmin.ts`: the scores route sends `explain`. Test in `tests/answerChecks.test.ts`: every check has a non-empty explanation.

## 2. The score card

- [x] 2.1 `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/components/admin/AdminCompare.tsx`, `web/src/styles.css`: on each check row of the score card, the emoji of the kind (design D5), the percent after the count (design D1, D2), and the tooltip with the explanation (design D4).
- [x] 2.2 Browser check on local test rows: every row shows the emoji, the count and the percent on one line; a clean row says 100% in green; a failed row is red and never says 100%; hover and keyboard focus show the Hebrew explanation inside the page; the click still opens the checks screen; no page errors. Delete the test rows and cookie files after.
- [x] 2.3 Update `docs/agents.md`; run `npx tsc -p web --noEmit`, `npm run typecheck` and `npm test`; commit per the Git workflow.
