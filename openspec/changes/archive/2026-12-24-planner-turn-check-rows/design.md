## Context

`executeTurn` (plan.ts) runs `parseTurnCalls` first: it gives the accepted calls and the faults. It then runs the calls and, at the end, writes one `validate_message` row (`recordGateRow`) with the checks `tool_calls`, one `business_rules` per call, `message_judge` when the judge ran, and `ending` on the last turn. `executeStandaloneTurn` (the annual report agent) gets the faults and the results together from `runStandaloneStep`, writes the refused steps, then the `validate_message` row, then (in `finally`) the steps of the accepted calls. `planFollowUp` writes one more `validate_message` row with a failed `ending` check when a run ends with no ending tool.

The trace reads the rows in time order. `withTurnLines` (stepBlocks.ts) puts the turn line before the first row that recorded that turn. `isFailedTraceRow` (fileBlocks.ts) calls a step failed when `detail.result === false` or its severity is warning or critical; a refused tool step has neither.

The main spec says the calls run "as soon as the turn's `validate_message` row is written". The code has written that row at the end of the turn since the checks moved into the calls, so the spec text is out of date; this change corrects it.

## Goals / Non-Goals

**Goals:**
- The trace of a turn reads in time order: the check of the calls, then each call with its own result, then the row of what is left.
- No row that only repeats another row.

**Non-Goals:**
- No change to the stored shape of `validate_message`, to its `checks` list or to its result. Tests, the step details and the code checks tab keep reading it as today.
- No new name for `validate_message` (see proposal).
- No change to what the model is told or to any rule.

## Decisions

### 1. A real step, not a row made up by the screen
The new row is an audit step written by the server at the time the check finishes (`recordToolCallsRow(run, turn, faults, rawCalls)`, next to `recordGateRow`). Alternative considered: let the trace cut the `tool_calls` entry out of the stored `validate_message` row and draw it as a row at the top. Rejected: the drawn row would have no step of its own (no link, no details, no time), and the repo rule is one named function and one step per junction.

In `executeTurn` it is written right after `parseTurnCalls`, before the fault steps and before any call runs. In `executeStandaloneTurn` it is written right after `runStandaloneStep` returns, before the refused steps; the tool steps of that agent are written after the step is decided, so the row is still before them in time order.

The caller waits until the row is stored (`recordAuditInOrder` in `src/audit/audit.ts`, which like `recordAudit` never throws). Audit rows are otherwise written without waiting, and the database stamps the time: the database test showed that two rows written in the same instant can be stamped in either order (the `validate_message` row of a turn with no accepted call came first). The wait is one insert per turn.

### 2. `validate_message` keeps its `tool_calls` check
The check is then stored twice for new turns. Alternative considered: move the check out of `validate_message`. Rejected: a turn whose only call names an unknown tool would leave a `validate_message` row with an empty list, the result of the row would no longer mean "the whole turn passed", and four spec requirements and several tests describe the list as it is. The row is the full list of the turn; the trace decides when to show it.

### 3. The display rule is one pure function
`showsTurnSummary(step, turnRows)` in `web/src/components/timelineRows.ts`: false for a `validate_message` step when every check of its list is already shown — `tool_calls` (passed, or the turn has a `validate_tool_calls` row) or `business_rules` (the turn has a tool-call row). The turn rows are the steps with the same run id and the same turn number. The function is applied where the trace rows are built, before grouping, so the workspace trace and the admin viewer agree and a block's failure mark is computed from the rows that are shown. `summaryKeys(step)` gives the keys the row shows after its result (every key except `tool_calls` and `business_rules`, no repeats).

A step with no run id or no turn number (very old rows) is always shown.

The same file gives each step the instant it sorts at (`placedSteps`). The annual report agent writes the steps of a turn when the turn is over, after the call of the message judge has started, so time order alone would put the judge call before the check of the calls. The `validate_tool_calls` row therefore sorts no later than the first other row of its turn (steps, and calls that recorded their turn), and a shown `validate_message` row no earlier than the last one.

### 4. A refused call is a failed row
`isFailedTraceRow` also returns true for a tool-call step with `detail.refused === true`. This is a display rule, so it also covers the refused steps already stored. Without it, hiding a `validate_message` row with result false would remove the only failed row of the turn and the run block would lose its mark.

### 5. Order in the annual report turn
`validate_message` is written after the held steps are written (the `finally` of `executeStandaloneTurn`), not before. The row's content does not change.

## Risks / Trade-offs

- [A shown `validate_message` row can say "result: false" next to the key `ending` that passed, when another call of the same turn was refused] → The result is the result of the whole turn, and the step details list every check. Accepted.
- [Turns recorded before this change have no `validate_tool_calls` row] → The rule still hides their `validate_message` row when `tool_calls` passed and the rest is `business_rules`; a failed `tool_calls` of an old turn keeps the row.
- [One more audit row per planner turn] → Small rows, the same size as a tool step.
