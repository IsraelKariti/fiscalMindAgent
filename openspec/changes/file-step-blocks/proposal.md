## Why

In the admin view of a client's conversation, the LLM calls and code steps of every file are shown in one flat list, in time order. When a client sends several files, or one file is split into parts, the rows of the different files mix together. A person cannot see which rows belong to which file, or follow what happened to one file from start to end.

## What Changes

- The conversation timeline gets **file blocks**. A file block is one bordered card that holds every trace row (LLM call or code step) of one received file, in time order. The rows of a file leave the main list and sit inside the file's block.
- A file that was split gets a block for the original file, and inside it one block for each part that was cut out of it. Each part's block holds the rows of that part only.
- The top of a block names the file (the same label as the file's chip), shows a warning mark when a row inside it failed, and has a control that opens the file. A click on the top of the block closes and opens it.
- A new toolbar toggle, "לפי קובץ" (by file), turns the blocks on and off. It starts on. With it off, the timeline is the flat time-ordered list of today.
- Rows that are not about one file (planner calls, message steps, `document.collected`, the screen of a text message) stay in the main list, as today.
- Two kinds of rows have no recorded link to their file today. They start to record it, so that they can sit in the file's block:
  - the `injection_detection_llm` call that reads a file;
  - the adapter steps of a call that reads a file (`translate_request`, `restore_answer`, `fallback_model`, `api_key_switch`).
- Because the file screen call is now tied to its file, the document cost tab counts its cost as file-reading cost. Before, it was counted as conversation cost.
- Everything stays admin-only. The blocks are made only of trace rows, and the trace is shown only to an admin. An accountant sees no change.

## Capabilities

### New Capabilities
- `conversation-file-blocks`: how the admin trace of the conversation timeline groups the rows of each received file into a block, how split parts nest, the block's top line, the "by file" toggle, and how a jump to a file opens a closed block.

### Modified Capabilities
- `conversation-trace`: the file screen call (`injection_detection_llm` on a file) records the file it read, like the other per-file calls; the adapter steps of a per-file call record that file as their target.
- `document-cost-analytics`: the file-reading cost of a client now includes the file screen calls.

## Impact

- **Web**: `web/src/components/Timeline.tsx` (toggle, block component, open/close state, jump), a new pure module that builds the blocks from the trace rows, `web/src/components/stepLink.ts` (the "file of a step" rule), `web/src/styles.css`, `web/src/i18n.tsx`.
- **Server**: `src/agents/shared/injectionScreen.ts` (the file screen call logs the file id), `src/llm/generate.ts` and `src/llm/llmCall.ts` (the adapter steps carry the file as target), `src/llm/wireRequest.ts` (one helper for that target).
- **No migration**. `llm_calls.client_file_id` and the audit target columns already exist. No API shape changes: the conversation endpoint already sends the fields the blocks need.
- **Old rows**: rows recorded before this change keep what they recorded. An old file screen call and old adapter steps have no file link, so they stay in the main list.
- **Tests**: a new unit test file for the block builder (added to the `test` script in `package.json`), and new cases in `tests/wireRequest.test.ts` and `tests/stepLink.test.ts`.
- **Docs**: `docs/agents.md`, where the trace toggles are described.
