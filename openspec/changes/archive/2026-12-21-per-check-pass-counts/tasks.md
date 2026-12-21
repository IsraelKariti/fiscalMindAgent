## 1. Counts per check on the score cards

- [x] 1.1 `src/db/queries/llmCallAnswerChecks.ts`: let `modelCheckCounts` return the counts of every model when no model is given (design D1). `src/api/answerChecksAdmin.ts`: `/models` adds `checks` per model (list order, `decided > 0`, `passed = decided − failed`); `/model` adds `passed` per check. Verify with curl on local test rows: a check that does not apply to an answer is not counted; an admin mark "judge was wrong" moves one answer from failed to passed.
- [x] 1.2 `web/src/api.ts` and `web/src/i18n.tsx`: the new fields; the text "N of M answers passed" for a check (Hebrew), replacing the "failed N of M" text.
- [x] 1.3 `AdminCompare.tsx` and `styles.css`: the rows of the checks on each score card (name, count, green or red, a click opens the model's checks screen on that check); the checks screen of a model shows the passed count (design D2, D3).
- [x] 1.4 Browser check on local test rows: rows and colors on the cards, a model with nothing judged lists no check, a click on a row opens the open check, the checks screen wording. Delete the test rows and cookie files after.
- [x] 1.5 Update `docs/agents.md`; run `npx tsc -p web --noEmit`, `npm run typecheck` and `npm test`; commit per the Git workflow.
