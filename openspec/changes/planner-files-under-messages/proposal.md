## Why

The FILES section of the planner query sits after the earlier messages, so all of it is written to the prompt cache again on every planner call. But most of it does not change: measured on 166 warm-cache production planner calls (30 November – 4 December 2026), FILES averages 6,842 characters and 91% of it (6,245 characters) is identical to the previous call of the same client. In 104 calls nothing changed, in 58 a file was added at the end, and in 4 the lines of an old file changed.

Files arrive in the same order as messages. Listed under their message, the files of earlier messages become part of the cached start of the query and are read at the cache price. The estimated saving is about 1 cent per planner call.

## What Changes

- Each file is listed directly under the message it came with, in both message sections (earlier messages and new client messages). The file lines are the same as today: file id, name, pages, type, size, content analysis, and the "not available" line for a file that could not be stored.
- **BREAKING** (query layout): the separate FILES section is removed from the planner query.
- The earlier messages are no longer "text only". When the lines of an old file change (its analysis finishes late, a PDF is split, a match is set or dropped, it is quarantined), the query shows the current lines, and the messages from that one on are written to the cache once more. This is a cost only, never a content rule.
- The one paragraph of the system instructions that describes the FILES section is updated: a message shows its text and, under it, its files. The owner approved this change of the instructions.
- The call modal shows the files of a message as inner cards inside the message card. Calls recorded before the change keep their FILES section and its cards.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: files are listed under their message instead of in their own section; the input order, the "byte-identical start" and the Anthropic cache-hit requirements change to cover the file lines.
- `conversation-trace`: a message card of the query shows its files as inner cards.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: the thread builders print the files of a message; `buildFilesSection` and the FILES section go away.
- `src/agents/declarationOfCapital/prompt.md`: one paragraph (the description of the message thread and its files).
- `web/src/components/querySections.ts`: inner file cards inside a message card; the FILES rule stays for older calls.
- `src/gemini/llmStages.ts`: the planner query layout text.
- Tests that build the FILES section: `plannerMessageCaching`, `querySectionItems`, `fileHoldings`, `lostFilesTranscript`, `selfEvidentFiles`, `splitFileTranscript`.
- `docs/agents.md`, `docs/pipeline.md`.
- Planner evals: the query layout and the instructions change, so the planner evals must be re-run on the configured model.
- First planner call of every client after the deploy: the system instructions and the earlier messages are written to the cache once more.
- Depends on `planner-static-type-requirements`: its delta of `planner-prompt-caching` must be archived first, because this change modifies the same requirements on top of it.
