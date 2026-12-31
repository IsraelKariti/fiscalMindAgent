## Context

See proposal.md — Why.

What the code holds today:

- The call modal is `LlmCallModal` in `web/src/components/admin/AdminLlmCalls.tsx`. Every part of it is a `ModalSection`: a `<details>` whose open state lives in React and starts closed. The last one is the "model answer" section (`t.adminLlmCallResponse`).
- The modal already receives `call.request.systemInstruction` and `call.response` (the raw text the model returned, before any code check). No other request is needed.
- The list of items is part of the system instruction of the call, not of the query. `classificationDocumentLines` (`src/agents/declarationOfCapital/promptValues/classificationDocumentLines.ts`) writes one line per item: `[id: <id>] <name> — <description> (…rules of the type…)`. The annual report agent builds its call with the same function.
- `call.response` is never rewritten by `validate_classification`: the check changes the saved analysis of the file, not the call row. So the modal already holds exactly "what happened in the call".
- Pure helpers of the modal live in `web/src/components/` (`callTurns.ts`, `querySections.ts`, `callLink.ts`) and are tested from `tests/` with `node:test`.

## Goals / Non-Goals

**Goals:**

- A person reads the matched item's name in the call modal without searching an id.
- The section tells the truth about the call: the item as the model received it.

**Non-Goals:**

- No view of the whole list of items (decided by the user).
- No mark of what the code did after the call (decided by the user).
- No change of the other sections, of the "copy details" text, of the model testing screens (`AdminCompare.tsx`) or of the step modal.
- No section for other stages that return an item id.

## Decisions

**1. The item is read from the call's own request, in the browser.**
A pure helper (new file `web/src/components/matchedItem.ts`) takes the stage, the system instruction and the answer text, and returns one of: no section, "no item named", "id not in the list" (with the id), or the item (id and line text). It finds the line that starts with `[id: <the id>]` and returns the rest of that line, trimmed.
Alternative: ask the server for the item's row by id. Rejected: it shows the item as it is today, not as the model saw it, and it needs a new guarded route.

**2. The line is shown whole, as sent. It is not cut into name, description and rules.**
The name is the first words of the line, so the eye finds it at once. A safe cut is not possible from the text: the name itself may hold " — " (for example "אישור יתרת קרן השתלמות — הראל"), and the rule groups in parentheses have no fixed marker.
Alternative: record the list as structured data with every new call, so the name can be shown alone. Rejected for now: it changes what a call records and helps new calls only. It can come later without changing this section's place or rules.

**3. One section, last in the pane, closed by default.**
It reuses `ModalSection`, so it behaves like its neighbours with no new open-state code. Its title is a plain Hebrew name of the thing ("הפריט שהמודל התאים"); the title does not carry the item's name, because the name cannot be cut out safely (decision 2).

**4. The opened section.**
- Item found: the id in a mono, left-to-right line with the existing `CopyButton`, then the line text in the existing `CallPane` (tone `input`), so Hebrew direction and wrapping match the other panes.
- `matched_document_id` null: one muted line.
- Id not in the request's list: the id line, then one muted line.

**5. When the section is not drawn at all.**
The stage is not `file_classification`; or `call.response` is empty; or it does not parse as one JSON object; or the object has no `matched_document_id` key. A missing system instruction with a non-null id falls under "id not in the list".

**6. No permission, no route, no fixture.**
The section adds no request and shows nothing the modal does not already show in its system instruction and answer sections. It needs no `Gate`, no row in the permission catalog and no sample fixture.

## Risks / Trade-offs

- [The line is long: the name is followed by the rules of the type] → The pane wraps and scrolls like the other panes; the name stays first. Decision 2 names the later improvement.
- [The line format `[id: …]` changes one day] → The helper's test builds its input with `classificationDocumentLines` itself, so a change of the format fails the test.
- [An old call whose request was recorded in another form] → It falls to the "id not in the list" line; nothing breaks.
