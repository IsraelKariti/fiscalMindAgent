## Context

See proposal.md for the reason. Today `CallDetailModal` in `web/src/components/admin/AdminLlmCalls.tsx` renders five parts under a plain `<h3>` (raw usage, system instruction, earlier messages, query, answer) and two parts as a bare `<details>` with a muted `<summary>` (answer schema, offered tools). `QueryPane` in the same file already has the wanted look: `<details className="llm-query-section">` with a flex `<summary>`, a `◀` arrow drawn by `summary::before`, and a copy slot at the end of the row whose click does not toggle the box.

## Goals / Non-Goals

**Goals:**

- One shared box component for all seven parts, so they look and behave the same.
- The same visual language as the query sections.

**Non-Goals:**

- No "open all / close all" button for the modal's parts.
- No remembered open state between calls or between page loads.
- No change to the content of any part, to `callDetailsText`, or to the step modal.

## Decisions

**One `ModalSection` component in `AdminLlmCalls.tsx`.** Props: `title` (node), `defaultOpen`, optional `action` (node at the end of the title row), `children`. It holds its own `open` state with `useState(defaultOpen)` and cancels the native toggle, like `QueryPane` does. A static `open` attribute on a native `<details>` in React is the alternative; it was rejected because React and the browser then both own the attribute, and the query sections already use the state-driven pattern.

**The body renders only while open** (`{open && children}`), as the query sections do. The system instruction markdown and the raw usage JSON are then not built for a closed box.

**Reset per call through the React key.** The modal content is keyed by the call, so the boxes mount again with their starting state when another call opens. If the content is not keyed today, each `ModalSection` gets `key={call.id + name}`.

**Styling: a new class `llm-modal-section` that shares the rules of `.llm-query-section`** (the selectors are joined in `styles.css`, not copied). The title text keeps the size and weight of today's `<h3>`, so the modal's parts stay visually above the query sections nested inside the query box. The inner panes drop their own side margin inside a box, as they do inside a query section.

**Schema and tools move into `ModalSection`** with `defaultOpen={false}`, which is their state today. Their nested "as declared in the code" `<details>` stay as they are.

**Starting state.** Closed: raw usage, system instruction, earlier messages, schema, tools. Open: query, answer. The user asked for "expandable like the query sections", which start closed; the query and the answer are left open as an assumption, because they are the reason the modal is opened. Changing this later is one prop per part.

**System instruction copy button moves to the title row** (the `action` slot), so it works while the box is closed. The raw usage report keeps the copy button of each of its blocks inside the box, because a call of several turns has several blocks.

## Risks / Trade-offs

- [The answer title holds a turn count beside the text] → `title` is a node, so the existing markup moves into it unchanged.
- [A nested box in a box: query sections inside the query box] → the outer box uses the larger title, and the inner margins are checked in the browser in the last task.
- [The two-pane layout (call with a document) is narrower] → the box has no fixed width; checked on a file call in the last task.
