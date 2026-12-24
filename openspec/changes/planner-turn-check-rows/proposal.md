## Why

In the trace of a planner run, the row `validate_message` comes after the tool rows of its turn and often only repeats them. Example from production: turn 1 called `set_required`, the code refused the call, and the next row said `validate_message — result: false`. The owner read it as a second check that ran after the refusal and asked what it checks and why it runs late. It is not a second check: it is the list of the checks of the turn, written at the end. The one check that really runs before the tools, `tool_calls` (the tool exists, it is allowed now, the parameters fit its form), has no row of its own and is seen only inside that list.

## What Changes

- A new code step, `validate_tool_calls`, one per model turn of a planner run, for both agent types. It is written when the check of the calls has finished, before the steps of the calls. In the trace it is the first row of its turn.
- The `validate_message` row stays stored for every turn with its full list. The trace shows it only when it holds a check that no other row of the turn shows: for example `ending` or `message_judge`. A row that holds only `tool_calls` and `business_rules` is not shown, because the `validate_tool_calls` row and the tool rows already say it.
- A `validate_message` row that is shown is the last row of its turn and says, after its result, which checks keep it there (`ending`, `message_judge`).
- A tool call that the code refused counts as a failed row, so the run block still shows "a step failed" when the `validate_message` row is not shown. (The red "refused" mark of such a row is already built; this change writes it into the spec.)
- The annual report agent writes its `validate_message` row after the steps of the calls of the turn, as the other agent type does. Today it writes it before the steps of the accepted calls.

Not changed: the name `validate_message`. After this change the row is shown only on a turn that wrote a message or ended the run, which is what the name says. Every file, link and document uses this name, so a second name for display would make the trace disagree with them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `code-gates`: a new requirement, "Checks reported by validate_tool_calls".
- `conversation-trace`: three new requirements (the first row of a turn, when the `validate_message` row is shown, a refused call is a failed row) and two changed ones ("Every accepted tool call is executed and recorded as its own step", "The code steps of a planner run record the run") that now name the new row.

## Impact

- Server: `src/agents/declarationOfCapital/plan.ts` (`executeTurn`, `executeStandaloneTurn`, a new `recordToolCallsRow`), `src/audit/audit.ts` (the new action).
- Web: the shared row builder of the trace (`web/src/components/timelineRows.ts`), `fileBlocks.ts` (`isFailedTraceRow`), `Timeline.tsx` and `admin/AgentConversationsCard.tsx` (the keys after the result), `i18n.tsx` (the title of the new step).
- Docs: `docs/pipeline.md`, `docs/agents.md`, the planner entry of `src/llm/llmStages.ts`.
- No migration, no model call, no change to what the model receives. Old conversations keep their rows; only the display rule applies to them.
