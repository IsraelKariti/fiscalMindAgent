## Context

One component draws an item of a tool-call answer: `AnswerItemView` in `web/src/components/admin/CallAnswer.tsx`. It is used by the call modal (`AdminLlmCalls.tsx`, in the turn sections and in the one-turn layout) and by the model testing screen (`AdminCompare.tsx`). The modal's turn sections write the label of the query part and, for turn 1, the fixed sentence (`adminLlmCallTurnQueryAbove`).

## Goals / Non-Goals

**Goals:**
- In the call modal, a tool call is one closed box named by its tool, in every layout (several turns and one turn).
- No turn pill on a call in the modal; no query part in turn 1.

**Non-Goals:**
- The model testing screen stays as it is: its calls are open and keep their turn pill. That screen exists to read two answers side by side, so hiding the parameters there would add a click to every comparison.
- No change to what a call record stores, to "copy details", or to the query part of turn 2 and later.

## Decisions

### 1. One prop on the shared component
`AnswerItemView` gets a prop `fold` (default false). The modal passes `fold`; the model testing screen passes nothing and renders exactly as today. Alternative considered: a second component for the modal. Rejected: the parameter pane, the names beside ids and the result block would be written twice.

### 2. The box
With `fold`, a call renders as a card with a top line and a body. The top line is a button with the open/closed arrow and the tool name in the code font, and next to it the copy button (its own button, so a click on it does not toggle the box). The body is the parameter pane as today, without its own copy button, and under it the result block when the layout shows one. The state (open or closed) is local to the box and starts closed; a new call opened in the modal starts closed again, because the modal already keys its content by call id.

The copied text is the tool name on the first line and the parameters as shown (JSON with the names beside the ids) after it.

### 3. Text items
An item that is text the model wrote keeps the pane it has today, with its small "text" label and no turn pill in the modal.

### 4. Turn 1
In the turn sections of the modal, the label of the query part and the paragraph under it are rendered only when the query of the turn is not the prompt. The text `adminLlmCallTurnQueryAbove` is deleted from `i18n.tsx`.

## Risks / Trade-offs

- [A refusal is now one click further away: the parameters that were refused are hidden until the call is opened] → The refusal text itself is the query of the next turn and stays visible. The trace row of the call in the conversation already shows the refusal too.
- [The result of the last turn's calls sits inside the closed box] → Accepted: it belongs to its call. The answer reads as a list of tool names first, as asked.
