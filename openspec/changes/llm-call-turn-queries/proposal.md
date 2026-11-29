## Why

A planner run is one LLM call record made of several model turns. The call page (`#/llm-calls/<id>`) shows one "Query" pane: the first prompt only. Production call `a5797811` had three turns (`state_vehicle` refused, `state_vehicle` stated, `send_whatsapp_text`), and the page does not show what the model was sent before turn 2 and before turn 3. An admin who debugs a run cannot see, in order, what each turn received and what it answered.

## What Changes

- The call modal shows a call of several turns turn by turn: for each turn, the query that turn received, then the answer that turn gave.
  - Turn 1 query: the prompt (as today).
  - Turn N query (N > 1): what was sent back after turn N-1: the result text of each call of turn N-1, each labelled with its tool name, or the corrective note when turn N-1 made no call.
  - Turn N answer: the calls and the text of that turn (as today, grouped under their turn).
- The results of the last turn (no later turn received them) stay under their calls, marked as not sent back to the model.
- The call record stores the corrective note of the run next to the loop rule, so the query after a text-only turn is exact. Older records show a fixed line saying the note text was not recorded.
- A call of one turn looks exactly as today.
- The system instruction and the tools / schema block are shown once, above the turns (they are the same for every turn).
- "Copy details" keeps copying the whole record; it now includes the corrective note because it is part of the stored request.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: the requirement "The trace shows tools and calls" changes: the request also stores the corrective note, and the call modal shows the query and the answer of every turn.

## Impact

- `src/gemini/requestLog.ts`, `src/gemini/llmCall.ts`: `request.continuation` gains the corrective note. No migration (`llm_calls.request` is JSON).
- `web/src/components/admin/AdminLlmCalls.tsx`: the turn-by-turn layout; a new pure helper (with a unit test) that builds the turns from the stored request and response.
- `web/src/api.ts` types, i18n strings (Hebrew and English), CSS for the turn sections.
- No change to the planner, the loop, the providers, or what the model receives.
