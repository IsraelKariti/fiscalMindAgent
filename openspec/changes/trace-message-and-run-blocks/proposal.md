## Why

In the admin view of a client's conversation, the rows that are not about a file (LLM calls, code checks, tool calls, adapter steps, state changes) are shown in one flat list, in time order. When a client sends several messages one after the other, the check rows of the messages mix together, and the rows of a planner run are not marked as one run. A person cannot see which row belongs to which message or to which run. The file blocks already solved this for the rows of a file; the other rows need the same.

## What Changes

- The conversation timeline gets **message blocks**. A message block is one bordered card, directly under the bubble of a client message, that holds the check rows of that message: `injection_detection_regex`, the `injection_detection_llm` call, `validate_injection_scan`, and `injection.cycle_suppressed` when the message was withheld.
- The timeline gets **run blocks**. A run block is one bordered card that holds every row of one planner run: the `planner` call, the `validate_message` row of each turn, every tool-call step, the state changes code wrote during the run (for example `document.collected`), the `conclude` step, and a draft the run wrote that was later thrown away. Inside the block, a small line names each turn.
- **Adapter steps move under their LLM call.** The steps `translate_request`, `restore_answer`, `fallback_model` and `api_key_switch` are no longer rows of the list. The row of the call shows a small control with their count; a click shows them under the call. This holds in every place a call row shows: the main list, a file block, a message block and a run block.
- The top of a message block and of a run block works like the top of a file block: a label, the time, a warning mark when a row inside failed, and a click that closes and opens the block. The top of a run block also says how the run ended.
- A tool-call step of a planner run (for example `tie_file`) now sits in the block of its run, also when it names a file. The rows of the file reading itself (the calls that read the file, their checks, the verification) stay in the file's block.
- The toolbar toggle "לפי קובץ" becomes one toggle for all blocks, with the label "מקובץ". On: file blocks, message blocks, run blocks and adapter steps under their call. Off: the flat time-ordered list, as before file blocks existed.
- A row joins a block only by an id it recorded, never by its time. Three links are missing today, so the server starts to record them:
  - the `injection_detection_llm` call of a client message records that message;
  - every code step written while a planner run executes records the run;
  - every adapter step records the LLM call it belongs to.
- Rows recorded before this change keep what they recorded. In an old conversation the `injection_detection_regex` and `validate_injection_scan` rows of a message still join its block (they already recorded the message); every other old row stays in the main list.
- Everything stays admin-only. An accountant sees no change.

Not in this change: blocks for the website download steps (`document_fetch.*`), for the questionnaire sends and for the weekly reminder; a link from a planner run to the client messages it answers. Rows of these kinds stay in the main list.

## Capabilities

### New Capabilities
- `conversation-step-blocks`: how the admin trace of the conversation timeline groups the rows of one client message into a message block and the rows of one planner run into a run block, how the adapter steps of an LLM call are held under the call's row, the top line of the two blocks, the turn lines inside a run block, and admin-only visibility.

### Modified Capabilities
- `conversation-file-blocks`: a tool-call step that recorded a planner run belongs to its run and not to a file; the "by file" toggle becomes the one toggle of all blocks, with a new label.
- `conversation-trace`: the `injection_detection_llm` call of a message records the message; the code steps of a planner run record the run; the adapter steps record their LLM call.

## Impact

- **Database**: one migration (113). `llm_calls` gets a nullable `message_id`; `audit_events` gets nullable `plan_run_id` and `llm_call_id`, with an index on each. No old row is rewritten.
- **Server**: `src/audit/audit.ts` and `src/db/queries/auditEvents.ts` (the two new step fields), a new small module that holds the current planner run for the code that runs inside it, `src/orchestration/setFutureMessage.ts` (opens that scope around the run), `src/llm/generate.ts` and `src/llm/llmCall.ts` (the call's id is made before the call and written on its adapter steps and on its row; the call log carries the message), `src/db/queries/llmCalls.ts`, `src/agents/shared/injectionScreen.ts` (the text screen logs the message), `src/api/llmAdmin.ts` (the conversation endpoint sends the new fields; a draft sends its run).
- **Web**: a new pure module that builds message blocks, run blocks and the adapter steps of a call, next to `web/src/components/fileBlocks.ts`; `web/src/components/fileBlocks.ts` (the tool-call step rule); `web/src/components/Timeline.tsx` (the two block components, the adapter control on the call row, the toggle label); `web/src/api.ts`, `web/src/styles.css`, `web/src/i18n.tsx`.
- **Cost screens**: no change. `llm_calls.plan_run_id` keeps its meaning (planner calls only), so the cost per draft and the cost per version do not move.
- **Tests**: a new unit test file for the new block builder (added to the `test` script in `package.json`), new cases in `tests/fileBlocks.test.ts`, `tests/wireRequest.test.ts` and `tests/audit.test.ts`.
- **Docs**: `docs/agents.md`, where the trace toggles and the file blocks are described.
