## Why

The model comparison tab asks one question per rerun: "is the new answer equal enough to the original?". That question has no reliable answer, because the planner is free to choose a direction: two good answers can ask for different documents, and then they are "not equal" although neither is wrong. A real case: `claude-sonnet-5-5` asked for the vehicle licences, `claude-haiku-5-5` asked for the papers of a flat. Both are allowed. The real faults of the second answer were two others: it pointed to "the links in the previous message" (they were sent 30 messages earlier) and it called the flat "urgent" (nothing in the input says so).

The admin wants to decide on hundreds of reruns whether a cheaper model can replace the planner's model. For that, each answer has to be judged alone against rules that hold for every direction, and the same rules have to be applied to both models. The judging must cost no API money, so the judge is a Claude Code session, as it already is for the "equal enough" judgment.

## What Changes

- A fixed list of rule checks. Each check is a yes or no question about one answer, with a third result "does not apply". The list has a version number.
- Two kinds of checks. A code check is computed by the app from the stored request and the answer (for example: every id in the answer is an id of the input). A judge check is answered by a Claude Code session that reads the stored request and one answer (for example: the message states nothing that the input does not hold).
- The app sends nothing to a model for the checks. There is no paid call, no judge model setting and no cost of a check.
- Admin routes give a judging session what it needs: the answers that wait, what the model was asked on a turn, one answer with the questions, and a route that takes the results. The answer route does not name the model that wrote the answer and gives no other answer.
- When a session writes the results of an answer, the app checks them (every question answered, a quoted text that really is in the answer or in the request), adds the code checks, and saves all of it as one result.
- The same checks apply to the rerun's answer and to the original answer of the same turn. The original answer of a turn is judged once and serves all the reruns of that turn.
- A project skill and a section of `CLAUDE.md` tell a Claude Code session how to judge: one answer per fresh context, against the instructions of that request, and a different direction is not a fault.
- The main screen's summary card of a model pair gains one line: in how many answers each model failed at least one check. A link opens a new checks screen of the pair.
- The checks screen of a pair shows one card per check with the failure rate of each model, opens the answers that failed it, says how many answers wait for a judge, and has a control that copies the request to paste into a Claude Code session.
- The inner screen of a comparison shows the check results of the two answers, with the judge's note and the text it quoted for each failure.
- The admin can mark a judge check's result as right or wrong. The app shows, per check, how often the judge and the admin agree, and a result the admin marked wrong counts as the admin decided.
- The existing judgment ("equal enough" / "not equal") stays as it is. The checks never write one.

Out of scope: starting many reruns at once. A rerun is still started one by one on the inner screen. A batch of reruns is a separate change.

## Capabilities

### New Capabilities
- `model-comparison-checks`: the fixed list of rule checks, how the app computes a code check, how a Claude Code session answers the judge checks and writes them, how the results are saved and reviewed by the admin, the failure rates per model, and the screens that show them.

### Modified Capabilities
- `admin-model-comparison`: the tab gets a third screen (the checks screen of a model pair), the inner screen shows the check results of the shown comparison, and the summary card of a pair shows the checks line with the link to the checks screen.

## Impact

- Database: one new table for the check results of an answer (migration 112). Production needs the migration.
- Backend: a new module for the checks (the list, the code checks, the readable text of a request, the test of written results, the rates) and new admin routes (the waiting answers, the request of a turn, one answer with its questions, writing the results, the rates of a pair, the answers that failed a check, the admin's review), and more fields in two existing routes (the summary, and the comparison read by its run id).
- Model calls: none. The app's spend does not change.
- Frontend: `AdminCompare.tsx` (summary card, inner screen, the new checks screen), the tab's addresses in `routePaths.ts`, `api.ts`, `i18n.tsx`, `styles.css`.
- Claude Code: a new project skill for judging, and a "Checks links" section in `CLAUDE.md`. The judging uses the user's Claude Code session and the admin's signed-in Chrome, as the judgment does today.
- Docs: `docs/agents.md` (model comparison paragraph).
- Audit: one event per written result.
