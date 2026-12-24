## Context

How the app judges a turn of the declaration of capital planner (`plan.ts`, `executeTurn`): the calls of one turn are parsed (`parseTurnCalls`), the list calls are grouped into units and judged (`judgeChecklistUnits`: a decision with the add calls of the same row in the same turn is one unit), accepted changes are written to the database, the snapshot is loaded again, and each call gets its result text. The next turn is judged against the new snapshot.

How the AI tests judge the same agent today (`evals/stages.ts`): `cannedExecutor` answers each call with a fixed text by tool name and never refuses. After the run, `judgeRun` judges the calls of all turns as if they were one turn, against the state of the start. A decision of turn 1 and an add call of turn 2 form one unit there and pass.

The annual report agent's tests are different since `annual-report-planner-tools`: `evals/annualRun.ts` holds the client in memory, runs each step through the live step runner and the live checks, and the judge plays the stored calls again (`replayAnnualRun`). A refusal the model put right is counted in `corrected_refusals`.

The instructions today:

- `set_required` description: "Settle an unresolved catalog row on the client's explicit words: required (then add_instance for each concrete item) or not_required. …"
- `add_instance` description: "One concrete item under a catalog row: a row resolved required in this same turn, or an already-resolved row. …" (already right).
- `prompt/action_1_clarify.md`: the `required` bullet says "and then call `add_required_document_to_client_list` once for each concrete item".

67 of the 99 planner cases belong to the declaration of capital agent. One of them sets `tool_results` (a file attach and a mark-collected outcome).

## Goals / Non-Goals

**Goals:**

- The model sends the decision and its items in one turn, because its instructions say so.
- An AI test of this agent fails or passes for the same reason the app would refuse or accept.
- The effect of an instruction change on wasted turns can be read from a test run.

**Non-Goals:**

- No change to the checks of the app or to the refusal texts.
- No database in the AI tests.
- No change to the annual report agent or its tests.

## Decisions

### 1. The wording

`set_required` description, first sentence: "Settle an unresolved catalog row on the client's explicit words: required or not_required. A required decision is sent IN THE SAME TURN as one add_instance call for each concrete item of the row; a required decision with no add_instance call in its turn is refused."

The declaration of capital agent receives this text with the long tool names (`capitalTools.ts` replaces them), so no second copy is written.

`action_1_clarify.md`, the `required` bullet: "in the same turn" in place of "and then", plus one short sentence that a decision sent alone is refused. The exact Hebrew is written while building, in the words the section already uses for a turn.

Alternative considered: only the refusal text (already done). It repairs a run after the mistake; it does not prevent the lost turn.

### 2. A run with the client in memory for this agent

New file `evals/capitalRun.ts`, the counterpart of `evals/annualRun.ts`. It holds the documents and files of the case and judges one turn at a time:

1. `parseTurnCalls` on the calls of the turn; a fault is a refusal with its text.
2. The same judge functions the app calls, in the app's order: `judgeChecklistUnits`, `judgeTies`, `judgeAskTeam`, `judgeDocumentFetch`, the terminal calls (`judgeMessage`, `judgeGoalComplete`, `judgeDecline`, `judgeWait`), with one run state kept across the turns (`RunJudgeState`).
3. Accepted list changes are applied to the documents in memory: a row decided required or not required, an item added (a new row with a made-up id, returned in the result as today), a row removed, a company set, a stated cost or vehicle marked. An accepted file attach marks the row by the file check outcome of the case (approved by default).
4. The intake state of the next turn is built from the documents in memory with the function the app uses (`buildIntakeState` of `plan.ts`, exported or moved to its own file; it is a pure function of rows).
5. Each call gets its result: `refused: <text>` for a refusal, else the text of `toolResultText` / `tieResultText`, as the app writes it.

The executor of a live test run and the judge of a stored run both use this one engine, so a run is judged the same way when it is made and when it is judged again.

Alternative considered: keep `cannedExecutor` and only split `judgeRun` by turn. Rejected: the model would still read "resolved required" after a call the app refuses, so the rest of the run would not be what the app produces.

Alternative considered: run the real `executeTurn` against a test database. Rejected: the AI tests need no database today, and the file checks would call models.

### 3. `tool_results` of a case

The one use today is the outcome of a file attach and of a mark-collected call (`dec_48`). The annual report cases already write that outcome in `file_checks` (`approved`, `rejected: <reason>`, `stalled: <reason>`, `not checked`), which drives the state of the row and not only a text. So `tool_results` is retired: `dec_48` moves to `file_checks`, and a case that still sets `tool_results` is refused when the cases are loaded. No case can hide a refusal behind a fixed text.

### 4. Corrected refusals

Same rule as the annual report tests (`isCorrected` of `annualRun.ts`): a refusal is corrected when a later call of the run is accepted for the same tool and target. A corrected refusal does not fail the gate check; `corrected_refusals` lists them in the case's details.

New optional field of `expects`: `max_corrected_refusals` (a number). The check fails above it. Set to 0 on `dec_03`, `dec_35` and `dec_66`, the cases that decide a row as required: they measure exactly the two-turn mistake.

The run summary line of a model gains the total of corrected refusals of its cases, so two runs can be compared on wasted turns.

### 5. What happens to the stored runs

The stored runs are judged again with the new engine, for free, before any paid run. Expected: `dec_03` and `dec_66` turn from pass to fail (their runs held the decision alone). The new counts are the starting point that the paid run after the wording change is compared with.

### 6. Found while building

**Two faults of the app.** The engine was first checked against the real turn runner on the local database (a paused test client, no model). The app did not behave as its own spec says ("the result names the rows created with their ids", "an accepted call is executed before the next turn"):

- `settleChecklistChanges` read the rows again after a list change, but not the list state the checks read (`run.intake`). Only a file attach rebuilt it. So after "decision + one item" in turn 1, a second item in turn 2 was refused: "is not marked required yet". Fixed: the list state is built again with the rows.
- The step of an add call was written only inside the file attach step. A turn with no file wrote no step, and the model got "done" with no row id. A turn with a file wrote the step, but the verdict line replaced the result and dropped the id. Fixed: `runTies` writes the add steps when there is no file, the result line before a verdict is the result of the call itself, and a refused add call keeps its refusal.

Both are covered by a database test (`tests/turnCheckRowsDb.test.ts`). `buildIntakeState` moved to `intakeState.ts`; the test tool had a copy of it and now calls the same function.

**What does not run in the tests.** The message judge (a model) and the database. The in-memory run writes rows under the status rules of the database writes (which statuses a write accepts).

**A refused file attach counts as a refusal.** The company check and the paper check of the app now run in the tests. An attach they refuse is answered `refused: <code> — <sentence>`, is a refusal of the run, and is not in `matched_files`.

**The stored runs, judged again (free).** Claude Haiku 5.5, 98 cases each:

| stored run | passed before | passed now |
| --- | --- | --- |
| `planner-haiku-5-5-long-names` | 85 | 81 |
| `planner-haiku-5-5-refusal-notes` | 80 | 76 |

The same four cases changed in both, all from pass to fail, and in each the app would refuse the same calls:

- `dec_03`: the decision in turn 1, its items in turn 2. Both refused.
- `dec_26`, `dec_32`, `dec_34`: the vehicle item is added in one turn and its details are recorded in the next turn by the item's name. The check refuses: a name only works in the turn of its add call; a later turn must use the document id the add result returned.

A stored run cannot show a correction: its model was answered with the old fixed texts. So these numbers are a lower bound. A live run gives the model the real refusal, and it may put the call right.

### 7. The paid run (2026-12-24, Claude Haiku 5.5, 99 cases, $0.35)

Stored in `evals/results/planner-haiku-5-5-one-turn.json`.

- **The wording works.** No declaration of capital case sent a `required` decision without its items in the same turn. `dec_03` and `dec_66` pass at the first try, with no refusal.
- **82 of 99 pass.** The run before (`refusal-notes`), judged the same way, passed 76 of 98.
- **13 refusals were put right**, in 7 cases: lost turns that the old judging could not see. `dec_17` alone lost 6 (one file that proves its item was given two items).
- The cases that passed before and fail now (`dec_08`, `dec_13`, `dec_44`, `dec_53`, `ar_07`, `ar_08`) fail on checks this change does not touch (wording of the message, number of questions, the ending).

The run found two more faults, both fixed and covered by tests:

- **The app, a file that proves its item** (`dec_35`). Code names such an item after the company of the file, not after the name the model sent. The add call was then matched to its row by name, found nothing, and was answered "no change: the row was not created", though the row was made and the file attached. The model added the item again and lost three turns. Fixed in `recordAddInstanceSteps`: a call with no row of its name takes the next row made under its anchor. `dec_35` still fails in the stored run, because its model read the wrong answer; only a new run of the case can show the fix.
- **The judging of the tests** (`dec_26`, `dec_32`). Vehicle details recorded one turn after the item was added, by the id of its row, were counted as details of an old row, so `new_instance_stated_vehicles` failed. Now a cost or vehicle details recorded on a row this run created count with that item. The stored run was judged again (free): 80 became 82.

Still open, not part of this change: the vehicle flow. The model adds the vehicle item in one turn and records its details in the next turn by the item's name; the app refuses (a name works only in the turn of its add call). In this run the model put it right in two of three cases (`dec_34` failed).

## Risks / Trade-offs

- [The in-memory apply step differs from the database apply step] → it reuses the app's judge functions and result texts, and only writes rows in memory; unit tests play fixed call lists through it and compare with what the app's rules say (the production case of two turns, a second item in a later turn, a removed row, a refused attach).
- [Cases that passed start to fail] → that is the purpose; each such case is read once to confirm the app would refuse the same run.
- [`max_corrected_refusals: 0` makes three cases sensitive to the model's variation] → accepted; they are the measure of this change. The other cases keep passing with a corrected refusal.
- [The wording change moves other behaviour of the planner] → the paid run covers all 67 cases of the agent, after the owner says yes.

## Migration Plan

No data change. The sandbox gets the wording on push; production on the owner's deploy. The system prompt cache of the declaration of capital planner is written again on the first call after the deploy.

## Open Questions

None.
