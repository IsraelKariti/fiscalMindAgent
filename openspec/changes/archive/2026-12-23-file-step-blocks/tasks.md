## 1. Record the missing file links (server)

- [x] 1.1 In `src/agents/shared/injectionScreen.ts`, make `screenFileForInjection` pass `clientFileId` (the context's `targetId`) in the call's log when the source is `inbound_file`; the text screen keeps logging no file. Verify with a unit test of the log the function builds, or by a local file upload whose `injection_detection_llm` row in `llm_calls` has `client_file_id` set
- [x] 1.2 In `src/llm/wireRequest.ts`, add one pure helper that returns the audit target of an adapter step from the call's log (`document_file` + the file id when `clientFileId` is set, nothing otherwise). Verify with new cases in `tests/wireRequest.test.ts` (file call → target, planner call → no target)
- [x] 1.3 Use the helper at the five `recordAudit` sites of the adapter steps (`translate_request`, `restore_answer`, `api_key_switch` in `src/llm/generate.ts`; `fallback_model` twice in `src/llm/llmCall.ts`). Verify with `npm run typecheck`; the stored step is read in the live check of 4.1

## 2. Build the blocks (pure browser module)

- [x] 2.1 In `web/src/components/stepLink.ts`, export `stepFileIdOf` (target is a received file, or target is a list item and `detail.fileId` names one) and rewrite `isFileStep` on top of it. Verify that `tests/stepLink.test.ts` still passes and add cases for the new function
- [x] 2.2 Create `web/src/components/fileBlocks.ts`: the file id of a trace row (call → `clientFileId`, step → `stepFileIdOf`, message and draft → none; only ids that are in the client's file list count), and a builder that turns the sorted rows of `mergeTrace` into main-list rows and file blocks (`file`, `at`, `failed`, `items`), with a part's block nested in its parent's block and a block placed at its earliest shown row
- [x] 2.3 Add `tests/fileBlocks.test.ts` and list it in the `test` script of `package.json`. Cover: two files mixed in time, a late row of an earlier file, a split file with three parts, a parent with no shown row, a row with an unknown file id, an old adapter step with no target, the `failed` mark rising from a part to its parent, and rows about no file staying in place. Verify with `npm test`

## 3. Show the blocks in the timeline

- [x] 3.1 In `web/src/components/Timeline.tsx`, add the `byFile` trace toggle (key `fm.conversationTrace.byFile`, default on, shown while the LLM calls or the code steps toggle is on) and its Hebrew label "לפי קובץ" with a title text in `web/src/i18n.tsx`. Verify in the local app: the toggle shows, and its position survives a reload
- [x] 3.2 Add the recursive `FileBlockRow` component: top line as a button with `aria-expanded` (file label from `attachmentLabel`, time of the first row, warning mark), a separate open-file button that opens `FileViewModal`, and the rows and child blocks inside, rendered with the existing `TraceRow`. Keep the set of closed file ids as state of the timeline. Verify in the local app: click and Enter close and open a block, and the open-file button opens the viewer without toggling the block
- [x] 3.3 Render the builder's output when the toggle is on and the plain `mergeTrace` output when it is off. Verify in the local app that with the toggle off the timeline is the same as before the change
- [x] 3.4 Make the "show in conversation" jump open the closed blocks around its target before it scrolls. Verify in the local app: close the block of a split file, press "הצגה בשיחה" on one of its parts in the documents tab, and the block opens with the part's chip highlighted
- [x] 3.5 Add the block styles to `web/src/styles.css` (original file: card with a solid indigo border and a darker top line; part: inset card in teal with a dashed border and a scissors icon; teal part chips under `validate_file_split`; warning mark; closed state), reading correctly in the right-to-left page. Verify by a screenshot of a split file with three parts on a 13-inch width

## 4. Check and document

- [ ] 4.1 Live check with a real upload (the screen itself was checked in the local app on stored data and on a split file made up in the browser): send two files in one turn and one multi-document PDF to a test client, and confirm that the new `Injection Detection LLM` call and the new `translate_request` / `restore_answer` steps sit inside the blocks of their files (read one such step with `npm run step`: `targetType` is `document_file`)
- [ ] 4.2 Check that an accountant session and a staff session show no block and no by file toggle (not checked in a browser yet: the local accountants have only test clients, which their own roster hides; in the code the toggle and the blocks sit behind the same admin-only switch as the other trace toggles)
- [ ] 4.3 Check the document cost tab on the test client: the new file screen call counts in the file-reading cost
- [x] 4.4 Update `docs/agents.md` where the trace toggles are described: the by file toggle, the file blocks, and the two new recorded links. Verify the section names the rule "a row joins a block only by a recorded file"
- [x] 4.5 Run `npm run typecheck`, `npm test` and `npm run build:gui`, and confirm all three pass
