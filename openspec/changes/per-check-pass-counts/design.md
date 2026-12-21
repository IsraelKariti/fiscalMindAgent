## Context

`GET /api/admin/llm-call-checks/models` returns per model `{ model, answers, judged, passed, waiting }` (`modelScores`). The counts per check exist for one model at a time (`modelCheckCounts(version, model)` → `failed`, `decided`, `reviewed`, `agreed`), feed `GET …/model?model=`, and are shown on the checks screen as "failed N of M". The score card (`ModelScores` in `AdminCompare.tsx`) shows the total line, the waiting line and a link.

## Goals / Non-Goals

**Goals:** per model and check, "passed N of M" on the score card; one wording on both screens; a row leads to the failed answers.

**Non-Goals:** no new screen, no chart, no change to how a check is decided or how an answer is graded, no table that sets two models side by side.

## Decisions

**D1. One query for all models.** `modelCheckCounts` gets an optional model: with none it groups by model and key over the same `ANSWERS` test set and `EFFECTIVE` result (the admin's marks counted). `GET …/models` adds `checks: [{ key, kind, name, passed, decided }]` to each model, in the order of `ANSWER_CHECKS`, only checks with `decided > 0`. `passed = decided − failed`. Alternative: the screen calls `…/model` once per card — rejected, one request per model on the main screen.

**D2. "Passed N of M" everywhere.** `GET …/model` adds `passed` to each check (keeps `failed`, which picks the card's color and edge). The checks screen text changes from "failed N of M answers" to "N of M answers passed". The failed-answers list inside a check card is unchanged.

**D3. The rows on the card.** Under the total and waiting lines, a list of rows (`CheckRows`): name at the start, the count at the end, green or red by `passed === decided`. Each row is a button that opens `#/compare/checks/<model>/<key>` through the same `onOpenChecks` the card's link uses. Twelve short rows per card; the cards stay side by side and wrap.

## Risks / Trade-offs

- With one judged answer every row reads "1 of 1" or "0 of 1" → true but thin; the figure becomes useful as answers are judged.
- A taller card pushes the answers list down → accepted; the checks are what the admin asked to see first.
