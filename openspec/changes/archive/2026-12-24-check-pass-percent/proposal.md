## Why

A score card of the model testing tab lists every check with "N of M" answers that passed it. Three things are hard to read on it. The two models have a different M for most checks (for example 236 of 259 against 260 of 293), so the rows of the two cards cannot be compared at a glance. A check's short name does not say what it checks or why its M is smaller than the number of answers. And nothing shows which checks code computes and which a judge answers.

## What Changes

- Every check row of a model's score card on the main screen also shows the percent of answers that passed: "236 of 259 (91%)". The percent is rounded to a whole number; a row with at least one failed answer never says 100%, it says 99%.
- Every check row begins with a small picture of its kind: a gear for a check that code computes, a robot for a check that a judge (an LLM) answers.
- Pointing at a check row, or reaching it with the keyboard, shows a short explanation of the check in simple Hebrew: what it looks at and when it does not apply. Every check of the list gets such an explanation.
- The counts, the colors, the click on a row and the checks screen stay as they are. The list version does not change: no question and no rule of a check changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-comparison-checks`: a check row of a score card shows the percent, the kind of the check and an explanation.

## Impact

- `src/llm/answerChecks.ts` (an explanation per check), `src/api/answerChecksAdmin.ts` (the scores route sends it), `tests/answerChecks.test.ts`.
- `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/components/admin/AdminCompare.tsx`, `web/src/styles.css`.
- `docs/agents.md`. No database change.
