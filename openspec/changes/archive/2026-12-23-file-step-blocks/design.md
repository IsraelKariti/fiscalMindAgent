## Context

See `proposal.md` for the reason. The facts that shape the design:

- The timeline is built in `web/src/components/Timeline.tsx`. `mergeTrace` (`timelineRows.ts`) returns one flat list of rows (message, call, step, draft) sorted by time. The list is rendered as `<li>` items of one `<ol class="timeline">`.
- The browser already has what links a row to a file:
  - a call row has `clientFileId` (`llm_calls.client_file_id`);
  - a step row has `targetType` / `targetId`, and the verification steps name the file in `detail.fileId`. The rule lives twice today: `stepFileIdOf` on the server (`src/api/stepFile.ts`) and `isFileStep` in the browser (`web/src/components/stepLink.ts`).
  - a file has `parent_file_id` for a part cut out of a larger file.
- Three kinds of rows are about a file but record no link to it:
  - the `injection_detection_llm` call that reads a file: `screenFileForInjection` logs no `clientFileId`, although its context carries the file id as `targetId`;
  - the adapter steps (`translate_request`, `restore_answer`, `fallback_model`, `api_key_switch`): they are recorded with a client id only, at five `recordAudit` sites in `src/llm/generate.ts` and `src/llm/llmCall.ts`, where the call's `log.clientFileId` is at hand;
  - `document.collected`: it lists documents, not one file. It stays outside the blocks.
- `audit_events` is append-only. Old audit rows cannot be given a target later.
- The trace is admin-only: the toggles and the conversation endpoint both require an admin.

## Goals / Non-Goals

**Goals:**
- Every row of a file sits in that file's block; a split part has its own block inside the original's block.
- The link from a row to its file is always a recorded fact, never a guess.
- The flat time-ordered view stays one click away.
- No migration and no change to the shape of the conversation endpoint.

**Non-Goals:**
- No change for the accountant or for staff.
- No grouping in the admin conversation viewer (`AdminLlmCalls`) or on the cost screens.
- No grouping of rows by planner run or by message.
- No totals on the block (cost, duration, number of rows).
- No back-fill of old rows.

## Decisions

### 1. The blocks are built in the browser, from fields the endpoint already sends
A new pure module, `web/src/components/fileBlocks.ts`, takes the sorted rows of `mergeTrace` and the client's files and returns a list in which the rows of each file are replaced by one block entry: `{ kind: 'fileBlock', file, at, failed, items }`, where `items` holds trace rows and child blocks in time order. `Timeline.tsx` renders a block entry with a new recursive `FileBlockRow` component and every other entry as today.

The "file of a step" rule becomes one exported function in `stepLink.ts` (`stepFileIdOf`), and `isFileStep` is rewritten on top of it, so the browser has the rule once. It keeps mirroring the server's `stepFileIdOf`.

*Why not on the server:* the server would only copy the same fields into a new `fileId` field. The browser needs the file list anyway (labels, parents), and a pure browser module is unit-tested from the root suite like `timelineRows.ts`.

### 2. A row joins a block only by a recorded link
A row belongs to a file only when its recorded file id is a file of this client that the timeline has. No rule looks at the time or at neighbour rows.

*Alternative considered:* attach an unlinked adapter step to the nearest call of the same stage. Rejected: when two files are processed at the same time, the nearest call can be the other file's call, and a wrong grouping in a debugging view is worse than a row left outside. The cost of the decision: in conversations recorded before this change, the old adapter steps and the old file screen call stay in the main list. New conversations are grouped fully.

### 3. The missing links are recorded at the source
- `screenFileForInjection` passes `clientFileId: ctx.targetId` in the call's log when the context's source is `inbound_file`. `runInjectionScreen` has three callers; only the file one (`analyzeInboundFile.ts`) passes a file.
- `wireRequest.ts` gets one pure helper that turns a call's log into an audit target: `{ targetType: 'document_file', targetId }` when `log.clientFileId` is set, else nothing. The five `recordAudit` sites of the adapter steps spread it in.

Two side effects, both wanted and both specified:
- The file screen call's chip names its file and its modal shows the document.
- The step modal of an adapter step of a per-file call shows the document pane, because the step is now a file step.

One side effect on numbers: the document cost tab sums `cost WHERE client_file_id IS NOT NULL` as file-reading cost, so new file screen calls move from conversation cost to file-reading cost. This is the correct place for them (the call reads the file), and the `document-cost-analytics` delta says so. The versions page counts distinct files per stage, so the `injection_detection_llm` group starts to show a file count.

### 4. One block per file, placed at its first shown row
A block's place in the list is the time of the earliest row shown in it or in its child blocks. Later rows of the same file (a tie in a later planner run, a second verification) join the same block instead of opening a second one.

*Alternative considered:* one block per run of neighbouring rows of a file. Rejected: a file that is tied and checked after a planner call would be cut into two or three blocks, which is the scattering this change removes.

*Trade-off:* a `tie_file` row leaves the row sequence of its planner run. The by file toggle, when off, gives the exact time order back.

### 5. Split files nest by `parent_file_id`
A part's block is an item of its parent's block. A parent with no shown row of its own still gets a block when a part has one. A part whose parent the timeline does not have is treated as a top-level file. Only one level of nesting exists today (a part is never split again), but the builder follows `parent_file_id` without assuming that.

### 6. A by file toggle, on by default
A fifth key, `byFile`, joins `TRACE_KEYS` (`fm.conversationTrace.byFile`, default on). It is shown while the LLM calls or the code steps toggle is on. With it off, `Timeline.tsx` skips the block builder and renders the output of `mergeTrace` as today.

*Why default on:* the grouped view is the reason for the change, and the admin should not have to find a switch to get it.

### 7. Look and behaviour of a block
- A block is an `<li>` of the timeline that holds a top line (a button) and a nested `<ol>` of rows. The top line is a real button with `aria-expanded`; the open-file control is a second, separate button beside it, so it does not toggle the block.
- The block of an original file is a card with a solid border and a darker top line, in the indigo of the trace, with a document icon. The block of a part is inset inside its parent and looks different on purpose: a teal colour family, a dashed border and a scissors icon. The part chips under the `validate_file_split` row use the same teal, so the chip and the block of a part read as the same thing. The example page the user approved is the reference for the look. The rows inside keep `dir="ltr"` as today; the file label uses `dir="auto"`.
- The warning mark is computed by the builder (`failed`): a gate result of false, a step of warning or critical severity, or a call with an error status, in the block or in a child block.
- Open/closed is view state in `Timeline.tsx` (a set of closed file ids), not stored. All blocks are open after a reload.
- The label comes from the existing `attachmentLabel`, so a block, its chip and its call chips read the same.
- The chips of the cut-out parts stay under the `validate_file_split` row. `file-origin-jump` keeps its targets; the jump effect first removes the target file's block and its parent's block from the closed set, then scrolls.

### 8. Scroll follow and jump buttons
The timeline pins to the bottom with a `ResizeObserver` on the list. Opening or closing a block changes the list's height like any other growth, so the existing logic covers it. No change there.

## Risks / Trade-offs

- [Old conversations still show loose `translate_request`, `restore_answer` and `Injection Detection LLM` rows between the blocks] → Accepted (decision 2). Production has no real clients, and a new test conversation is grouped fully.
- [The file-reading share on the document cost tab rises for new clients] → Specified in the `document-cost-analytics` delta; old calls are not rewritten, so the figure changes only for calls made after the deploy.
- [Reading a planner run in the main list misses its `tie_file` rows] → The by file toggle, off, shows the plain time order.
- [A long block pushes later messages far down] → A click on the top line closes the block.
- [A step whose details name a file of another client] → The builder accepts only file ids that are in this client's file list, so such a row stays in the main list.

## Migration Plan

No migration. Deploy the server and the web build together, as usual. Rollback is a normal revert: the extra `client_file_id` values and audit targets written in the meantime are valid data for the old code (the old code already reads both columns).
