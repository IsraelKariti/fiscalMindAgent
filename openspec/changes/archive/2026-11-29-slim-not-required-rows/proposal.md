## Why

The planner query lists every document of the client in the REQUIRED DOCUMENTS section. A document the client does not have (status `not_required`) is printed with its full description, and sometimes also with the "דרישות הסוג" paragraph of its type. The agent never asks for these documents, so it never uses this text.

In a real call (client with 18 documents, 8 of them `not_required`) this text was about 2,500 characters out of about 10,000 in the section. Two of the rows (study fund, life insurance) printed the same requirements twice: once as an old stored description and once as the "דרישות הסוג" paragraph.

## What Changes

- A `not_required` document is printed in the REQUIRED DOCUMENTS section with its id, its name and its status only.
- Its stored description is not printed.
- Its "דרישות הסוג" paragraph is not printed.
- The row itself stays in the list. The agent still needs the id to reopen the document when the client corrects themself, and the name to list the "do not have" items in the final summary.
- Documents in every other status are printed exactly as today.
- The planner instructions (`prompt.md`) say that a `not_required` row shows no description.

## Capabilities

### New Capabilities

- `planner-document-list`: what the planner query shows for each document in the REQUIRED DOCUMENTS section. This change defines only the rule for `not_required` documents and states that other statuses keep their current text.

### Modified Capabilities

None.

## Impact

- `src/agents/declarationOfCapital/prompt.ts` — `buildDocumentsSection`.
- `src/agents/declarationOfCapital/prompt.md` — one sentence in the paragraph that describes the list.
- `tests/` — a new test for the section.
- `evals/` — planner cases run before and after, to see that no case changes.
- No database change, no API change, no UI change.
- The system prompt stays the same except the one sentence, so prompt caching is not affected after the first call.
