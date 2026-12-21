## Why

The model comparison tab asks one question per rerun: "is the new answer equal enough to the original?". That question has no reliable answer, because the planner is free to choose a direction: two good answers can ask for different documents, and then they are "not equal" although neither is wrong. A real case: `claude-sonnet-5-5` asked for the vehicle licences, `claude-haiku-5-5` asked for the papers of a flat. Both are allowed. The real faults of the second answer were two others: it pointed to "the links in the previous message" (they were sent 30 messages earlier) and it called the flat "urgent" (nothing in the input says so).

The admin wants to decide on hundreds of answers whether a cheaper model can replace the planner's model. For that, each answer has to be graded alone against rules that hold for every direction, and each model has to get a score over all its graded answers. A mark that sets two answers against each other ("not equal") confuses, so the tab stops giving one. The judging must cost no API money, so the judge is a Claude Code session.

## What Changes

- A fixed list of rule checks. Each check is a yes or no question about one answer, with a third result "does not apply". The list has a version number.
- Two kinds of checks. A code check is computed by the app from the stored request and the answer (for example: every id in the answer is an id of the input). A judge check is answered by a Claude Code session that reads the stored request and one answer (for example: the message states nothing that the input does not hold).
- The app sends nothing to a model for the checks. There is no paid call, no judge model setting and no cost of a check.
- Admin routes give a judging session what it needs: the answers that wait, what the model was asked on a turn, one answer with the questions, and a route that takes the results. The answer route does not name the model that wrote the answer and gives no other answer.
- When a session writes the results of an answer, the app checks them (every question answered, a quoted text that really is in the answer or in the request), adds the code checks, and saves all of it as one result.
- The test set is every answer of a saved rerun, and the original answer of every turn that has a saved rerun. The same checks apply to all of them.
- **Every answer has a grade of its own**: passed (no check failed), failed (with the checks it failed), or waits for a check. The grade never depends on another answer.
- **Every model has a score**: how many of its graded answers passed every check, out of all its graded answers. An answer belongs to the model that gave it, whether it is an original answer or a rerun.
- **BREAKING** The judgment "equal enough / not equal" is removed: from the screens, from the routes and from the instructions of a Claude Code session. The verdicts that were written stay in the database and are not shown.
- The tab is renamed from "model comparison" to "model testing" (Hebrew: "בדיקת מודלים"). Its addresses stay `#/compare…`.
- The main screen shows one score card per model (not per pair of models), and a list with one card per answer: one model, its grade, and the checks it failed.
- A checks screen per model shows one card per check with how many of the model's answers failed it, opens the answers that failed it, says how many answers wait for a judge, and has a control that copies the request to paste into a Claude Code session.
- The inner screen of a call still shows the original answer and the rerun side by side, because a rerun is made there. Each half shows its own grade and its own check results. Nothing on it sets the two answers against each other.
- The admin can mark a judge check's result as right or wrong. The app shows, per check, how often the judge and the admin agree, and a result the admin marked wrong counts as the admin decided.
- A project skill and a section of `CLAUDE.md` tell a Claude Code session how to judge: one answer per fresh context, against the instructions of that request, and a different direction is not a fault.

Out of scope: starting many reruns at once (a rerun is still started one by one on the inner screen), and grading a call that has no rerun.

## Capabilities

### New Capabilities
- `model-comparison-checks`: the fixed list of rule checks, how the app computes a code check, how a Claude Code session answers the judge checks and writes them, how the results are saved and reviewed by the admin, the grade of an answer, the score of a model, and the screens that show them.

### Modified Capabilities
- `admin-model-comparison`: the judgment and everything that shows it are removed; the tab is renamed; the main screen lists answers with their grades instead of comparisons with a verdict; the saved-run buttons carry the grade; the tab gets a third screen (the checks screen of a model); the route that reads a run returns no judgment.

## Impact

- Database: one new table for the check results of an answer (migration 112, already written). No further migration: the four judgment columns of `llm_call_reruns` stay, unused.
- Backend: the checks module and its admin routes. In this revision: new routes for the scores of the models, the list of answers with their grades, the checks of one model and its failed answers; the waiting route filters by one model; the routes of a pair of models, the judgment route, the list of saved runs and the judgment summary are removed, with `executeJudgment` and its tests.
- Model calls: none. The app's spend does not change.
- Frontend: `AdminCompare.tsx` (score cards, answers list, inner screen halves, checks screen of a model), the tab's addresses in `routePaths.ts`, `api.ts`, `i18n.tsx`, `styles.css`.
- Claude Code: the project skill `judge-comparisons` and the "Checks links" section of `CLAUDE.md` name a model instead of a pair; the "write a judgment" instruction of "Comparison links" is removed.
- Docs: `docs/agents.md` (model comparison paragraph).
- Audit: one event per written result. The older judgment events stay in the trail.
