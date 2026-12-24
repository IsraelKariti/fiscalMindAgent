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

The one use today is the outcome of a file attach and of a mark-collected call. It stays, with that meaning only: the outcome of a file check. A `tool_results` entry for any other tool is refused when the cases are loaded, so no case can hide a refusal behind a fixed text.

### 4. Corrected refusals

Same rule as the annual report tests (`isCorrected` of `annualRun.ts`): a refusal is corrected when a later call of the run is accepted for the same tool and target. A corrected refusal does not fail the gate check; `corrected_refusals` lists them in the case's details.

New optional field of `expects`: `max_corrected_refusals` (a number). The check fails above it. Set to 0 on `dec_03`, `dec_35` and `dec_66`, the cases that decide a row as required: they measure exactly the two-turn mistake.

The run summary line of a model gains the total of corrected refusals of its cases, so two runs can be compared on wasted turns.

### 5. What happens to the stored runs

The stored runs are judged again with the new engine, for free, before any paid run. Expected: `dec_03` and `dec_66` turn from pass to fail (their runs held the decision alone). The new counts are the starting point that the paid run after the wording change is compared with.

## Risks / Trade-offs

- [The in-memory apply step differs from the database apply step] → it reuses the app's judge functions and result texts, and only writes rows in memory; unit tests play fixed call lists through it and compare with what the app's rules say (the production case of two turns, a second item in a later turn, a removed row, a refused attach).
- [Cases that passed start to fail] → that is the purpose; each such case is read once to confirm the app would refuse the same run.
- [`max_corrected_refusals: 0` makes three cases sensitive to the model's variation] → accepted; they are the measure of this change. The other cases keep passing with a corrected refusal.
- [The wording change moves other behaviour of the planner] → the paid run covers all 67 cases of the agent, after the owner says yes.

## Migration Plan

No data change. The sandbox gets the wording on push; production on the owner's deploy. The system prompt cache of the declaration of capital planner is written again on the first call after the deploy.

## Open Questions

None.
