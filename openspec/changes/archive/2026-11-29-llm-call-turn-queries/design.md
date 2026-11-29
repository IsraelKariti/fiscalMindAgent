## Context

See proposal.md for the motivation.

What the record holds today (checked on production call `a5797811`, Anthropic, three turns):

- `request.contents`: the first prompt only (a string).
- `request.continuation`: `{ terminalTools, maxTurns }`.
- `response`: a JSON list of items, each `{ turn, name, args, result }` for a call or `{ turn, text }` for text.

What the model receives in turn N > 1 (`runToolLoop` in `src/gemini/toolLoop.ts`): the earlier transcript plus one new item. The new item is the results of the calls of turn N-1, or the corrective note when turn N-1 made no call. Both adapters add nothing else per turn. So the new content of every turn can be rebuilt from the stored response, except the corrective note, which is not stored.

The modal (`CallDetailModal` in `web/src/components/admin/AdminLlmCalls.tsx`) shows one Query pane from `request.contents`, then a flat list of calls with the result under each call.

## Goals / Non-Goals

**Goals:**

- Show, for every turn, the new content that turn received and what it answered.
- Work for records already in the database, production included.

**Non-Goals:**

- Storing each turn's full provider request (the cumulative wire body). The prompt and tools repeat in every turn; storing them N times multiplies the row size for no new information.
- Changing the loop, the adapters, or the `#/llm-stages` page.
- Changing the flat trace rows of the conversation timeline.

## Decisions

**1. Build the turns in the web from the stored response.** A pure function `callTurnsOf(query, answerItems, continuation)` in a new file `web/src/components/callTurns.ts` returns one entry per turn: `{ turn, query, answer, unsentResults }`. `query` is `{ kind: 'prompt', text }` for turn 1, `{ kind: 'results', results: [{ name, text }] }` after a turn with calls, `{ kind: 'note', text | null }` after a turn without calls. Alternative: record a per-turn query list on the server. Rejected: it duplicates data the response already holds and leaves every existing row without the view.

**2. Store the corrective note in `request.continuation.correctiveNote`.** `runLlmCall` already knows the note (`spec.correctiveNote ?? DEFAULT_CORRECTIVE_NOTE`) when it builds the continuation. It is the only per-turn input the record lacks. `ToolContinuation.correctiveNote` is optional so old rows and the `#/llm-stages` stage list stay valid. The web's `continuationOf` reads it when present.

**3. Layout.** When the call has more than one turn, the Query pane and the flat call list are replaced by turn sections, in order: a turn header ("Turn N of M"), "Query" with its panes, "Answer" with the calls and text of that turn. The system instruction, then the tools / schema `details` block, come before the first turn. A result moves from under its call to the query of the next turn; it is not shown twice. A short muted line under the header of turn 2 and later says the model also received everything above. Results of the last turn stay under their calls with the label "result (not sent back to the model)". The per-turn token tiles and raw usage stay where they are.

**4. One turn = no change.** `turnCount <= 1` (form answers, single-turn tool answers, old rows without `turn`) keeps today's markup, so nothing shifts for the common case.

**5. Copy details.** `callDetailsText` serialises the whole call, so the stored note arrives with no code change. No derived per-turn list is added to the copied text: the response items already carry turn, args and result.

## Risks / Trade-offs

- [A response item without `turn` in a multi-turn row] → treated as turn 1, as the modal does today.
- [A run that ended at the turn cap or after a second text-only turn] → the last turn has no following query; its results (if any) show under the calls as not sent back. For the cap this label is slightly loose (the results were recorded but no turn followed), which is the same fact.
- [The rebuilt query is the new content, not the full wire body] → stated in the modal by the "also received everything above" line.
- [Old rows after a text-only turn] → the fixed "text not recorded" line; the note text of the planner is in `endingCorrectionNote()` if someone needs it.
