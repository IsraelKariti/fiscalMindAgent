## Context

`LlmCallModal` in `web/src/components/admin/AdminLlmCalls.tsx` shows the query with one `<CallPane tone="input" text={query} />`: a `<pre>` with `max-height: 45vh` and its own scrollbar. The same pane is used for the turn 1 query of a call of several turns (`turn.query.kind === 'prompt'`) and for each earlier message (`history`).

The query text is built on the server from fenced sections: `fence(token, name)` writes `--- NAME [token] ---` and `endFence` writes `--- END NAME [token] ---` (`src/agents/shared/promptSafety.ts`). The planner prompt (`src/agents/declarationOfCapital/prompt.ts`) writes about twenty such sections; the intake and injection-screen calls write a few. One token is used for the whole query, and it is the code in the first opening border. Some text sits outside the sections, for example "Decide the next action now." after the thread.

The stored call record holds the final text only; it does not hold a list of sections.

## Goals / Non-Goals

**Goals:**

- The admin sees which sections the query holds, in order, without scrolling.
- The admin opens only the section they need.
- Nothing the model received is hidden or changed: every character of the query is still reachable and copyable.

**Non-Goals:**

- No change to how prompts are built or stored.
- No section view for the system instruction (it is markdown with its own headings).
- No section view on the LLM stages page (`AdminLlmStages.tsx`) — it shows templates, not real queries.
- No search box and no remembered open/closed state between modals.

## Decisions

**Split in the browser, from the text.** A pure function `querySectionsOf(text)` in a new file `web/src/components/querySections.ts` returns an ordered list of blocks: `{ kind: 'section', name, body, raw }` or `{ kind: 'text', text }`. It needs no server change and works on every stored call, old ones included. The alternative — storing the section list with the call — needs a migration and would not cover old rows.

**Borders are trusted only with the query's own code.** The function reads the code from the first line that matches `--- NAME [code] ---`, then accepts only border lines with that exact code. This is the same rule the model is given, so a client message that imitates a border stays plain text inside its section.

**Top-level sections only.** While a section is open, the function looks only for that section's closing border. Any other border inside it is body text. A section whose closing border is missing makes the function return the whole text as one `text` block, so a broken query is never shown partly.

**Closed by default.** The user asked to see what the query holds and to move between sections; a list of closed headers gives that at once. One "open all / close all" button covers the case of reading everything.

**Native `<details>` per section.** The modal already uses `<details>` for the schema and the tools list. The open state is held in React (a set of open indexes) so the "open all" button can drive it. The section body is the existing `CallPane` (tone `input`), so text direction, font and the copy button behave as today.

**Header content.** The section name in monospace, left-to-right (names are English), and a muted line count. The code in brackets is not shown: it is the same on every section and adds nothing.

**One component for all three places.** A small `QueryPane` component takes the text and renders either the section list or, when `querySectionsOf` returns a single `text` block, the plain `CallPane`. It replaces `CallPane` in the one-turn query, the turn 1 query and the history messages. The "open all" button belongs to `QueryPane`, so each place has its own.

**The whole-query copy button stays with the title row** of `QueryPane`, beside "open all", because there is no single box to pin it to any more.

## Risks / Trade-offs

- A future prompt that changes the border format would fall back to one box → the fallback is the current behaviour, and the helper has a test fed from `fence()`/`endFence()` so a format change fails the test.
- The existing scenario "A call of one turn looks as before" in `planner-answer-tools` says "one query pane" → it stays true in meaning (one query area, no turn sections); the new requirement in `conversation-trace` states the section view. No delta for `planner-answer-tools`.
- A very long section (the thread) still scrolls inside its own box → same `45vh` limit as today, now per section.
