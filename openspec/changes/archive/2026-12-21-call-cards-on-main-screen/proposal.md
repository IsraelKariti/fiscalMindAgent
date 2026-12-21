## Why

The list on the main screen of the model testing tab has one card per answer. One call that was rerun on another model therefore shows as two or more cards, far from each other in the list, and each card shows only a client name and dates. The admin cannot see at a glance which call a card is about, or that two cards are the same call.

## What Changes

- The list has one card per planner call, not one per answer. A call appears once, however many models answered it.
- A card shows the client's name, the date of the call, and the first words of the call's original answer (the start of the message it sends to the client), so the admin knows which call it is.
- Inside the card there is one line per answer of the call: the original answer, then each saved rerun. A line shows the model, an "original answer" or "rerun" mark, the turn and the run number when needed, the grade in its color, and for a failed answer the checks it failed.
- A card carries no single grade for the call: each answer keeps its own grade on its own line.
- A click on the top of a card opens the call on its newest run. A click on a line opens that answer.
- Calls are ordered by their newest saved run, newest first, 50 per page with "load more".
- **BREAKING** (admin route): `GET /api/admin/llm-call-checks/answers` is replaced by `GET /api/admin/llm-call-checks/calls`. No session instruction uses the old route.
- The score cards of the models, the inner screen and the checks screen of a model do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-model-comparison`: the list of the main screen is a list of calls, each with the grades of its answers, in place of a list of answers.
- `model-comparison-checks`: the list route returns calls with their answers.

## Impact

- `src/llm/answerChecks.ts` (the first words of an answer, a pure function with tests), `src/db/queries/llmCallAnswerChecks.ts` (a page of calls and their answers), `src/api/answerChecksAdmin.ts`, `src/api/router.ts`.
- `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/components/admin/AdminCompare.tsx`, `web/src/styles.css`.
- `docs/agents.md`.
- No database change. Grades and scores do not change.
- The open change `per-check-pass-counts` touches the same requirement of `model-comparison-checks`; the delta here is written on top of it, so it is archived first.
