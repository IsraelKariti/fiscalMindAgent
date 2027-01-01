## Context

See proposal.md — Why. The section was added by the change `llm-call-matched-item` (archived 2026-12-31).

What the code holds today:

- `matchedItemOf` (`web/src/components/matchedItem.ts`) is a pure helper. It takes the stage, the system instruction and the answer text of a call, finds the line `[id: <id>] …` of the matched item, and returns `none`, `unknown` (with the id) or `item` (id and the text of the line without the marker).
- `LlmCallModal` (`web/src/components/admin/AdminLlmCalls.tsx`) draws the section last in the details pane: the id with a `CopyButton`, then the whole line in a `CallPane`.
- The line is written by `classificationDocumentLines`: `[id: <id>] <name>`, then ` — <description>` when the item has one, then the rule groups in parentheses. So the line always starts with the name the item had at the time of the call.
- `GET /api/admin/llm-calls/:id` already returns `names.documents`: id → name of every row of `client_documents` of the call's client (`callNames` in `src/api/llmAdmin.ts`, built for the "names beside ids" of tool-call answers). The query has no status filter, so a retired item is in it. The modal already passes `call.names` to the answer view.
- The modal already has a small closed toggle inside a section: `<details className="llm-declared">` with a muted `<summary>` (the "declared" tools and schema).

## Goals / Non-Goals

**Goals:**

- The opened section reads as two short lines: the id and the name.
- The truth about the call stays one press away: the whole line, as sent.
- A person is not misled when the name changed after the call.

**Non-Goals:**

- No server change. No new route, query, permission or migration.
- No change of the section's title, place or closed state, and no name in the title row.
- No name for the "id not in the list" case.
- No change of the "copy details" text, of the model testing screens or of the step modal.
- No record of the item list as structured data with the call (decision 2 of the earlier change named it as a later option; this change does not need it).

## Decisions

**1. The name comes from `call.names.documents[id]`, which the reply already carries.**
The modal passes that map to the helper. Nothing is added to the server.
Alternative: a new field `matchedItemName` on the reply, looked up by id and client. Rejected: the same data is already in the reply, under the same guard.
Alternative: cut the name out of the sent line. Rejected again, as in the earlier change: a name may hold " — ".

**2. The helper compares the name with the start of the sent line, and the section says when they differ.**
The sent line starts with the name of the time of the call. The helper returns, with the item, `name` (today's name or null) and `nameAsSent` (true when the line starts with that name). When `nameAsSent` is false the section adds one muted line: this is the name today, it was different in the call. This costs one string compare and keeps the section honest. The compare is a prefix check only: it does not try to find where the sent name ends.
Alternative: show today's name with no note. Rejected: the screen is used to read what happened in a call; a renamed item (for example after a company clarification adds " — הראל") would show a name the model never saw, with no sign of it.

**3. The whole line sits in a closed `<details>` inside the section.**
It reuses the `llm-declared` pattern, so it needs no open-state code and looks like the other inner toggles of the modal. Its title is the existing text "הפריט כפי שנשלח למודל" (`adminLlmCallMatchedItemLine`), reworded to say "the whole line". Inside is the same `CallPane` as today.

**4. No name known → today's view.**
`names` is absent on a call with no client and for an id whose row was deleted. The section then shows the whole line in view with its label, exactly as today, with no toggle. The section never shows an empty name line.

**5. The helper stays pure and keeps its three kinds.**
`matchedItemOf` gets a fourth, optional parameter (the id → name map). The `item` kind gains `name: string | null` and `nameAsSent: boolean`. `none` and `unknown` do not change. An empty or blank name counts as not known.

## Risks / Trade-offs

- [Today's name differs from the name in the call] → The note of decision 2, and the whole line in the toggle.
- [The prefix check can miss a rename: today's name is a shorter start of the old name, followed by more text] → Rare (renames add text, they do not remove it). The whole line in the toggle still shows the sent name.
- [`names.documents` loads every item of the client for one name] → It is loaded already for every call modal; this change adds no query.
- [The line format of `classificationDocumentLines` changes one day] → The helper's test builds its input with that function, so a change of the format fails the test.
