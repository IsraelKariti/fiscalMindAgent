## Context

See proposal.md for the motivation. The current state, read in the code:

- `web/src/components/Timeline.tsx` keeps five booleans, each in its own `localStorage` key (`fm.conversationTrace.calls`, `.plannerCalls`, `.steps`, `.costs`, `.byFile`). It turns the first three into the argument of `mergeTrace(messages, trace, { calls, steps, plannerCalls })` (`web/src/components/timelineRows.ts`), which already knows every combination the picker needs.
- Grouping runs only when `showByFile && (showCalls || showSteps)`: `holdAdapterSteps` → `groupByFile` → `groupByMessageAndRun`. Otherwise the flat list of `mergeTrace` is drawn.
- The toolbar exists only when `isAdmin && clientId && (can('see.llm_calls') || can('see.code_steps'))`. The accountant and the staff of an accountant never reach it, and the trace endpoint refuses their session.
- The three row checkboxes are wrapped in `<Gate permission="see.llm_calls">` / `<Gate permission="see.code_steps">`. In the sample of the app (person page) these gates are the parts of the two permissions; `web/src/sample/drawn/client.ts` lists both keys, and `npm run check:permission-sample` waits for a visible element under `[data-permission="<key>"]`. `web/src/sample/boot.tsx` starts the sample with the two old keys on.
- `web/src/components/Dropdown.tsx` is the app's styled dropdown (a button and a list of option buttons). Its list is drawn in `<body>`, and it takes plain `{ value, label }` options.

## Goals / Non-Goals

**Goals:**
- One picker with four options in place of three checkboxes; the costs checkbox apart and always shown; no grouped checkbox.
- No change of `mergeTrace`, of the grouping functions or of the server.
- The sample of the app keeps a part for `see.llm_calls` and for `see.code_steps`.

**Non-Goals:**
- No change of what an accountant or a staff member sees.
- No new permission, and no change of the two existing ones.
- No change of the admin conversations card (`AgentConversationsCard.tsx`), which has its own "show steps" checkbox.
- No removal of the flat-list branch for the case with no trace (messages only): it is the same code path as today.

## Decisions

### 1. The options are levels: each adds to the one before

"ללא" < "קריאות מתכנן" < "כל קריאות ה-LLM" < "שלבי קוד". The last option shows the calls and the code steps together.

Why: a dropdown holds one choice. The view the admin uses most is "everything" (all five boxes ticked in the request's picture). If "שלבי קוד" meant the code steps alone, no option would show the calls and the steps together.

Alternative considered: four exclusive views, where "שלבי קוד" shows code step rows only. Rejected for the reason above. If the owner wants it, only the mapping of decision 2 changes (`steps` → `{ calls: false, steps: true }`).

### 2. One stored value, mapped to the existing `mergeTrace` argument

A new pure module `web/src/components/traceView.ts` holds:

- `type TraceView = 'none' | 'planner' | 'calls' | 'steps'`.
- `offeredViews(canCalls, canSteps): TraceView[]`: `none` always; `planner` and `calls` with `canCalls`; `steps` with `canSteps`.
- `readTraceView(storage)`: the value of the new key `fm.conversationTrace.view`; when the key is absent, the value from the three old keys (`steps` on → `steps`, else `calls` on → `calls`, else `plannerCalls` on → `planner`, else `none`).
- `shownView(stored, offered)`: the stored value when it is offered, else `none`.
- `traceToggles(view, canCalls, canSteps): TraceToggles`: `none` → all false; `planner` → `{ plannerCalls: true }`; `calls` → `{ calls: true }`; `steps` → `{ calls: canCalls, steps: canSteps }`.

`Timeline` keeps one state (`view`) and derives `showCalls`, `showPlannerCalls`, `showSteps` from `traceToggles`, so the rest of the component (the trace request, `traceRowsDue`, the adapter control) reads the same three names as today.

Why a module: the rules (levels, permissions, the first-time value) are testable with no browser, like `timelineRows.ts`.

Alternative considered: keep the three old keys and write all three on every choice. Rejected: three keys for one choice can disagree.

The old keys `calls`, `plannerCalls`, `steps` and `byFile` are read at most once (first time) and never written again. They are not deleted from the browser: the first-time rule needs none of them once the new key exists.

### 3. Grouping is unconditional

`grouped` becomes `traceOn && trace !== null`. The `byFile` state, its key, its checkbox and its two texts go. With `planner` chosen the rows pass through the same three grouping functions; a `Planner` call with a recorded run lands in its run block. `runOutcome` already reads the `conclude` step while the code steps are hidden (`tests/stepBlocks.test.ts`, "the outcome of a run is read from its conclude step, also while the code steps are hidden"), so the top line of the block works with no step row.

Alternative considered: keep the planner-only view flat, as the current spec says. Rejected: the owner asked that the steps always show in blocks, and one rule is simpler than two.

### 4. The picker is a small component built on `Dropdown`, with an open form for the sample

`web/src/components/TraceViewPicker.tsx`:

- In the app: `<Dropdown value={view} options={offered options} onChange={...} title={...} />` with a compact trigger class for the toolbar. Options the viewer may not use are not in the list, so no gate is needed around the dropdown beyond the existing `traceAvailable` condition.
- In the sample (`useSample()` is set): the four options as a row of buttons. "קריאות מתכנן" and "כל קריאות ה-LLM" are each inside `<Gate permission="see.llm_calls">`, "שלבי קוד" inside `<Gate permission="see.code_steps">`. The chosen option is fixed to `steps`.

Why the open form: a `Gate` marks an element that is on the page. The list of `Dropdown` is closed until pressed and is drawn in `<body>`, so the sample check would find no part for the two keys, and the admin could not press an option to pick its permission. The sample already differs here on purpose: it cannot tick the checkboxes either (comment in `boot.tsx`).

Alternative considered: a native `<select>`. Rejected: an `<option>` cannot carry a gate, and the app uses `Dropdown` for the dark theme.

Alternative considered: drop the two keys from the drawn list, so they become cards of "הרשאות אחרות". Rejected: it removes two working parts of the sample.

`web/src/sample/boot.tsx` sets `fm.conversationTrace.view` to `steps` in place of the two old keys, so the sample conversation shows every row.

### 5. The costs checkbox is shown with the picker for a viewer who holds `see.llm_calls`

Condition: `traceAvailable && canCalls`, whatever the chosen option. Its key (`fm.conversationTrace.costs`), default (on) and id (`conversation-trace-costs`) stay. A viewer with `see.code_steps` alone never sees a call row, so he gets no costs checkbox.

### 6. Texts

New keys in `web/src/i18n.tsx`: the four option labels ("ללא", "קריאות מתכנן", "כל קריאות ה-LLM", "שלבי קוד"), the hover text of the picker (admin only; says that each option adds to the one before). Removed keys: `conversationTraceCalls` (label of the old checkbox), `conversationTracePlannerCallsTitle`, `conversationTraceByFile`, `conversationTraceByFileTitle`. `conversationTraceTitle` is reused or folded into the new hover text. The picker gets the id `conversation-trace-view`.

## Risks / Trade-offs

- [The flat list is gone, so a grouping bug can no longer be worked around by a checkbox] → the grouping functions are unit-tested (`tests/fileBlocks.test.ts`, `tests/stepBlocks.test.ts`); a new test covers the planner-only input.
- [A run block around one `Planner` row is taller than the row alone] → accepted: the block's top line adds the outcome of the run, and a click closes it.
- [The sample draws the picker differently from the app] → the texts and the order are the same; the spec of `permission-sample-app` states the difference.
- [The costs checkbox shows with "ללא", where it changes nothing on screen] → asked for by the owner; its position is still remembered for the next choice.

## Migration Plan

Web only. Deploy with the usual flow; no migration and no server change. Rollback is a revert of the commit: the old keys are still in the browser, untouched.
