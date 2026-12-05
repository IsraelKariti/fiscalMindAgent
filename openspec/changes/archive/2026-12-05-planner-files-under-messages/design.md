## Context

See proposal.md for the motivation and the measurements.

Today (`src/agents/declarationOfCapital/prompt.ts`):
- `renderThreadMessage` prints a message as text only. Its comment says files are never printed there because their analysis changes after delivery.
- `buildOldConversationParts` returns one text part per earlier message; `buildPrompt` puts the cache mark on the last of them (`inputBlocks.cacheBoundary`).
- `buildFilesSection` prints, per message that has files, a group `Message #N [message id: …]:` with `Attachments received and stored:` and one `  - [file id: …] …` line plus an indented `content analysis …` line per file, and a second block for files that could not be stored. The section sits in the per-run `tail` part.
- A file with no `email_id` is not printed at all.

Files were moved out of the messages by `planner-prompt-caching` so that the earlier messages stay byte-identical. The production data now shows the price of that choice: the whole section is rewritten on every call, while an old file's lines changed in only 4 of 166 calls.

The system instructions (`prompt.md`, line 26) say: a message shows only its text; the files are in the FILES section grouped by message number; with no FILES section, no file was received.

## Goals / Non-Goals

**Goals:**
- The files of earlier messages are inside the cached start of the input.
- The model always sees the current lines of every file.
- The file lines themselves do not change.

**Non-Goals:**
- No frozen copy of a file's lines. Showing an old analysis to keep the cache would hide a late match, a split or a quarantine from the model.
- No change to which files are shown (a file with no message is still not printed).
- No change to cache marks, `wireRequest.ts` or the adapters.
- No change to REQUIRED DOCUMENTS or the other per-run sections.

## Decisions

**1. Files are printed live, under their message, in the same text part.**
A message part becomes: the message as `renderThreadMessage` prints it, then, when the message has files, a line break and the attachment blocks. The blocks are the ones `buildFilesSection` builds today, without the `Message #N [message id: …]:` heading (the message header above them already carries the number and the id).
One part per message is kept, so the block count and `cacheBoundary` do not change, and the 20-block look-back of a cache mark behaves as today.
Alternative considered: a frozen snapshot of the file lines, stored when the message is first answered. Fully stable, but the model would read stale analysis. Rejected (see Non-Goals).
Alternative considered: keep FILES as a section and move it before the earlier messages. Every new file would then rewrite the whole thread to the cache (58 of 166 calls). The replay of the production calls showed this costs more than today.

**2. One named function per step.**
- `filesByMessage(history, files, lostFiles, selfEvidentFiles)`: the attachment text of each message, by message id (the grouping and line building that `buildFilesSection` does now).
- `renderThreadMessage(email, number, attachments)`: text, then the attachments when there are any.
- `buildOldConversationParts` and `buildNewMessagesSection` take the map and pass each message its text.
- `buildFilesSection` and `FILES_SECTION` are deleted.

**3. The same rule in both message sections.**
A file of a new client message is printed under that message in the new-messages section. The model learns one rule: a message's files are under it.

**4. The instructions paragraph.**
In `prompt.md` line 26, the three sentences about files are replaced: a message shows its text and, under it, the files that came with it ("Attachments received and stored"), each with file_id, filename, type, size and "content analysis"; a file the platform could not store appears under the same message as not available and must be asked for again; a message with no attachment lines came with no file. Nothing else in the instructions changes. The paragraph is in the fixed part of the instructions, so every client's instructions change once, together.

**5. A changed file line costs one rewrite.**
When a file line of an earlier message changes, the prefix of the input changes at that message. The provider reads the cache up to the last unchanged mark it finds and writes the rest again; the next call is stable again. Nothing in the code needs to know about it.

**6. The call modal.**
`ITEM_RULES` for `MESSAGE THREAD` gets inner items: a file line (`  - `) starts an inner card only after an attachments heading line of the same message, so an indented dash in the client's own text is never a card. The `FILES` rule stays, for calls recorded before the change.

## Risks / Trade-offs

- [A file whose lines change often would rewrite the thread on every call] → measured at 4 of 166 calls. A file of a new message is analysed, verified and tied during the turn that reads it, before that message becomes an earlier message. After release, check the cache-write tokens of long conversations for a week.
- [The earlier messages get longer for the model to read] → the same text was in the query before, lower down. Planner evals must show no drop.
- [The instructions change] → one paragraph; planner evals re-run on the configured model before release.
- [Two open changes modify the same spec requirements] → archive `planner-static-type-requirements` first; this change's delta is written on top of it.
- [Other open change `planner-section-change-dashboard` records one fingerprint per section] → the FILES row disappears from its page for new calls and the message sections grow; no code conflict.

## Migration Plan

Code only. Deploy; rollback is a revert. Recorded calls are not touched.

## Open Questions

None.
