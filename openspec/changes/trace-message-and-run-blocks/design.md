## Context

See proposal.md for the motivation. The facts that shape the approach:

- The timeline builds its rows in the browser. `mergeTrace` (`web/src/components/timelineRows.ts`) merges the messages, the calls and the steps of the admin conversation endpoint into one time-ordered list. `groupByFile` (`web/src/components/fileBlocks.ts`) then moves the rows of each file into a file block. Both are pure modules with unit tests.
- File blocks have one rule: a row joins a block only by the file it recorded. This change keeps that rule for the new blocks.
- What rows record today:
  - The steps of a message's screen (`injection_detection_regex`, `validate_injection_scan`, `injection.cycle_suppressed`) record the message as their target (`target_type = 'email'`). The screen's LLM call on a text records no message. On a file it records the file (`llm_calls.client_file_id`).
  - A planner run has an id. `setFutureMessage` makes it (`planRunId`), the `planner` call stores it (`llm_calls.plan_run_id`) and the draft stores it (`messages.plan_run_id`). The cost per draft and the cost per version read it. No code step stores it. Steps of a run store only a turn number in their details.
  - Adapter steps (`translate_request`, `restore_answer`, `fallback_model`, `api_key_switch`) record the stage and, for a per-file call, the file as target. They record no call. The id of a call exists only after the call ended, when its row is inserted; `translate_request` is written before the call starts.
- `audit_events` is append-only (a trigger rejects every UPDATE). Adding nullable columns is allowed; rewriting old rows is not.
- A planner call of several turns is one `llm_calls` row, written when the tool loop ends.
- `recordAudit` is called from many files during a run: `plan.ts`, the verification code, the email code, the outage code. Some calls are fire-and-forget (`void sendTeamQuestionEmail(...)`).

## Goals / Non-Goals

**Goals:**
- Every row of a message's screen and every row of a planner run can be placed by a stored id.
- The adapter steps of a call can be found from the call.
- The grouping stays a pure browser function over the data of one endpoint, with unit tests.
- With the grouped toggle off, the timeline is exactly as it was before any block existed.

**Non-Goals:**
- No backfill of old rows, and no grouping by time for them.
- No change to what a step shows in its row or its modal.
- No change to the meaning of `llm_calls.plan_run_id` (planner calls only).
- No block for fetch sessions, questionnaire sends or reminders. No link from a run to the messages it answers.

## Decisions

### 1. Three stored links, as columns

Migration 113 adds:
- `llm_calls.message_id UUID NULL`: the client message a screen call read.
- `audit_events.plan_run_id UUID NULL`: the planner run a step was written in.
- `audit_events.llm_call_id UUID NULL`: the LLM call an adapter step belongs to.

Each gets a partial index (`WHERE ... IS NOT NULL`). No foreign keys, as migration 036 decided for `audit_events`.

Why columns and not keys inside `detail`: the step modal lists every unknown key of `detail` as a row, so an id there is noise in every modal and in "copy details". A column is also a plain thing to query in a production check.

Why not reuse the audit target for the call link: an adapter step of a per-file call already uses the target for its file, and that must not change.

### 2. A step learns its run from a scope, not from a parameter

A new module (`src/audit/planRunScope.ts`) holds the current run in an `AsyncLocalStorage`. `setFutureMessage` opens the scope around `planNextAction` with the `planRunId` it already makes. `recordAudit` reads the scope at call time and stores the id in `plan_run_id`. An event that names its own `planRunId` wins over the scope.

Why: dozens of `recordAudit` sites can run inside a planner run, in several files, some fire-and-forget. Passing the run to each of them is a large change, and a site that is missed puts a row outside its block with no error. The scope covers every site, and a new site is covered from its first day.

Alternative considered: pass `planRunId` as a field at every site. Rejected for the reason above.

The scope is read by `recordAudit` only. `recordLlmCall` does not read it: `llm_calls.plan_run_id` stays what the planner passes in its call log, so a file-reading call inside a run keeps no run, and the cost screens do not change.

### 3. The id of a call is made before the call

The call path makes the id (`randomUUID()`) when the call starts, writes it on the adapter steps (`llm_call_id`), and inserts the `llm_calls` row with that id. `llmCalls.insert` takes the id as a value in place of the database default.

- One plain call: `generateWithRetryDetailed` makes the id (or gets it from its caller) and gives it to `recordLlmCall`.
- The planner tool loop: `runToolCallLoop` makes one id for the whole loop. Every turn's adapter steps and the one row use it.
- A backup: `runWithBackup` makes the backup's id before it writes the `fallback_model` step, writes the step with that id, and gives the id to the backup call. The route that skips a held primary does the same. The failed primary keeps its own id on its own `translate_request` step and row.
- The evals file sink writes no steps, as today; the id is unused there.

One helper in `src/llm/wireRequest.ts` returns the links of an adapter step (file target and call id) so the five `recordAudit` sites stay one line each.

Alternative considered: write the adapter steps after the row is inserted. Rejected: `translate_request` must keep its time before the call, and a step written after a long call would sort in the wrong place in the flat list.

### 4. The screen call gets its message from the call log

`LlmCallLogContext` gets an optional `messageId`, like `clientFileId`. `screenCallLog` (in `injectionScreen.ts`) returns it when the source is `inbound_message`, and `screenForInjection` uses `screenCallLog` (today it builds its own log). `recordLlmCall` stores it in `llm_calls.message_id`. No scope is needed here: there is one call site.

### 5. One rule for where a row sits

The order, as the spec `conversation-step-blocks` states it: a tool-call step with a run goes to its run; else a row with a file goes to the file; else a row with a client message goes to the message; else a row with a run goes to the run; else the main list.

A tool-call step is a step whose `detail.tool` is a text (every tool step writes it, see `toolHeader`).

Why a tool-call step leaves the file block: the run block must show every tool call of the run. Without `tie_file` the run reads "the planner checked, then collected", with the tie missing. The file block still shows the file reading that the tie caused (`File Content Extraction`, `verify_extraction`).

Alternative considered: keep `tie_file` in the file block and show a pointer line in the run block. Rejected: more screen parts, and the admin must jump between two places to read one run.

Why the file wins for every other row of a run: the scope of decision 2 marks the verification steps of a tie with the run too. Those rows are file reading, and the file block is their place today.

### 6. The builder: one new pure module, run after `groupByFile`

`web/src/components/stepBlocks.ts` (new) holds:
- `holdAdapterSteps(rows, callsById)`: takes the adapter steps whose call has a shown row out of the row list and returns them in a map by call id.
- the lookups `messageIdOfRow` and `runIdOfRow`. An adapter step takes them from its call, found in the full call list of the endpoint, also when the call's row is hidden by a toggle.
- `groupByMessageAndRun(rows, ...)`: turns the main-list rows that `groupByFile` left into message blocks and run blocks. A message block is placed directly after the row of its message's bubble; a run block at its earliest row. Rows inside file blocks are not touched.
- the `failed` mark, the turn lines (from `detail.turn`) and the outcome text of a run (the `reason` of the run's `conclude` step, taken from the full step list so it shows with the code steps toggle off).

`traceFileIdOf` in `fileBlocks.ts` gets the tool-call step exception and learns to take the file of an adapter step from its call.

The pipeline in `Timeline.tsx`: `mergeTrace` → `holdAdapterSteps` → `groupByFile` → `groupByMessageAndRun`. With the toggle off only `mergeTrace` runs, as today.

### 7. The endpoint sends the links; nothing else changes

`adminGetClientConversation` adds `planRunId` and `messageId` to each call, `planRunId` and `llmCallId` to each step, and `planRunId` to each message (for a discarded draft). The types in `web/src/api.ts` mark them optional, so the browser of a newer build works against an older server and shows the flat rows.

### 8. The toggle keeps its storage key

The toggle keeps the key `fm.conversationTrace.byFile` and its default (on). Only the label ("מקובץ") and the title text change. An admin who turned it off keeps it off.

### 9. The screen

- The two new block components share the top line and the open/close state with `FileBlockRow` (one set of closed ids, keyed `file:<id>`, `message:<id>`, `run:<id>`).
- Colours: the file block keeps indigo and teal. The message block gets a blue-grey border. The run block gets the purple of the `Planner` chip. Each has its own icon on the top line.
- The adapter control sits beside the cost pill of the call row: a small gear with the count. It is its own button, so it never opens the call modal.

## Risks / Trade-offs

- [A fire-and-forget task started inside a run keeps the scope and marks rows it writes later] → This is wanted for the team question email. No other long-lived task starts inside a run today. The scope is read by `recordAudit` only, so the worst case is one row in a run block that the reader does not expect.
- [A step written after `planNextAction` returned, but for the run, gets no run] → The held and deferred tool steps of `plan.ts` are the case to watch; task 1.4 checks them on a real run. A step found outside the scope gets the run passed by name.
- [Old conversations look half grouped: the screen steps of a message are in a block, its call and adapter steps are outside] → Accepted. It is the same rule as file blocks (a row joins only by what it recorded), and it ends as old conversations age out.
- [A block with one row, for example a message block with only the regex row after a regex hit] → Accepted, as for file blocks. The top line is short.
- [Many run blocks in a long conversation add height] → Each block closes with one click; the toggle turns all blocks off.
- [The pre-made call id changes how every call row is inserted] → The insert stays one statement; the unit tests of the call path and a local run of each stage (task 4.1) cover it.

## Migration Plan

1. Migration 113 adds the three nullable columns and their indexes. It rewrites no row and takes no long lock.
2. Deploy server and web together (one image). Production runs migrations during its deploy flow.
3. Rollback: deploy the earlier image. The new columns stay and are ignored.
