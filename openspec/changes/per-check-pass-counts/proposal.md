## Why

A model's score card on the main screen of the model testing tab says only how many of its answers passed EVERY check ("0 of 1, 0%"). One failed check turns the whole answer red, so the card does not say where a model is weak and where it is fine. The counts per check exist, but only one screen deeper and worded as failures.

## What Changes

- Each score card on the main screen also lists the checks, one row per check in the order of the list: the check's name and how many of the model's answers passed it, out of the answers it was decided for ("9 of 10"). A row is green when every answer passed and red when at least one failed.
- A click on a check's row opens the checks screen of that model with that check open, where the failed answers are.
- A check that was decided for no answer of the model is left out of the card. Answers where a check does not apply, or was not decided, are not counted in that check, as today.
- The count per check reads "passed N of M" everywhere. The checks screen of a model, which today says "failed N of M", changes to the same wording, so the two screens say the same thing.
- The route of the scores returns the counts per check of every model.
- The total line ("N of M answers passed every check") stays as it is.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-comparison-checks`: the score of a model counts passes per check; the score card lists the checks; the checks screen of a model words its counts as passes; the scores route returns the counts per check.

## Impact

- `src/db/queries/llmCallAnswerChecks.ts` (counts per check for all models in one query), `src/api/answerChecksAdmin.ts` (`/models` gains `checks`, `/model` gains `passed`).
- `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/components/admin/AdminCompare.tsx`, `web/src/styles.css`.
- `docs/agents.md`.
- No database change. Grades, the total score and the saved results do not change.
