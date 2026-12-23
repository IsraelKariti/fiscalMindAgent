## Why

The LLM call modal shows the query (the prompt) in its own box only for a call of one turn. For a call of several turns the modal has no query box: the prompt sits inside the answer box ("קריאות הכלים בתשובה"), under turn 1. A planner call almost always has several turns, so the admin looks for the query after the system instruction, does not find it, and has to open the answer box to read what the model was asked. The answer box then mixes two things: what was sent and what came back.

## What Changes

- The modal shows the query box ("השאילתה (query)") for every call, of one turn or of several turns.
- The query box comes after the system instruction box, and after the box of the earlier messages when the request has earlier messages. This is the place it has today for a call of one turn.
- The query box of a call of several turns holds the prompt, shown the same way as today: section by section, with the "open all" button and the copy button of the whole query.
- Inside the answer box, turn 1 no longer shows the prompt. In its place it shows one short Hebrew line that says the query is in its own box above.
- Turn 2 and later do not change: each shows the tool results (or the corrective note) it received, and then its answer.
- A call of one turn does not change.
- The "copy details" text does not change.
- Not included: moving the tool results of turn 2 and later out of the answer box. They are the answers the code gave to the calls of the turn before, so they stay beside those calls.

One conflict found in the current spec, fixed in this change: the scenario "A call of several turns" of the requirement "Each titled part of the call detail modal opens and closes" says the answer box is open when the modal opens. The text of the same requirement says every box starts closed, and the modal does start with every box closed. The scenario is brought in line with the text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: the requirement "The trace shows tools and calls". The prompt of a call of several turns is shown in the query box, not as the query of turn 1.
- `conversation-trace`: the requirement "The call detail modal shows the query section by section" (the section view is used in the query box of every call) and the requirement "Each titled part of the call detail modal opens and closes" (a call of several turns has a query box; the place of the query box).

## Impact

- Web: `web/src/components/admin/AdminLlmCalls.tsx` (the condition that hides the query box of a call of several turns, and the turn 1 part of the answer box); `web/src/i18n.tsx` (one new Hebrew line).
- No change in `web/src/components/callTurns.ts` and its tests: the turns are built as today, only the drawing of turn 1 changes.
- No backend change, no database change, no migration, no new dependency, no change of a prompt or of a request. No paid AI tests are needed.
