## Why

In the answer box of the LLM call modal, a tool call shows a small name pill and, under it, a large box with the parameters. The owner reads the box as loose JSON: it is not clear that `set_required` is the tool these parameters were sent to. Two more texts in the same place repeat what the screen already says: the pill "turn 1 of 4" beside every call (the heading of the turn says it), and in turn 1 the label "what the model received in this turn" with the sentence "the query is shown in its own section, above".

## What Changes

- A tool call of the answer becomes one box. Its top line is the tool name. The box is closed when the modal opens, so the answer reads as a short list of tool names.
- A click on the tool name opens the box and shows the parameters, and the result of the call where the result is shown under its call. A second click closes it.
- The top line carries one copy button. It copies the tool name and the parameters, open or closed.
- The pill "turn N of M" beside a call is removed. The heading of every turn and the title of the answer box still say the turn and the number of turns.
- Turn 1 shows no query part: the label "what the model received in this turn" and the sentence that points to the query box are removed. Turn 2 and later keep their query part.
- Text the model wrote in a turn stays as it is today, with no box to open.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: the requirement "The trace shows tools and calls" — a call is a closed box named by its tool; no turn mark on a call; turn 1 has no query part.
- `conversation-trace`: the requirement "Each titled part of the call detail modal opens and closes" — its sentence about turn 1 and about the content of the answer box follows the two points above.

## Impact

- `web/src/components/admin/CallAnswer.tsx` (`AnswerItemView`), `web/src/components/admin/AdminLlmCalls.tsx` (the turn sections), `web/src/i18n.tsx` (two texts removed, two added), `web/src/styles.css`.
- The model testing screen (`AdminCompare.tsx`) uses the same component and does not change.
- No server code, no database, no model call.
