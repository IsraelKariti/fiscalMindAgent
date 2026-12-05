## 1. Query building

- [ ] 1.1 Add `filesByMessage(history, files, lostFiles, selfEvidentFiles)` in `prompt.ts`: for each message with files, the "Attachments received and stored" block and the "could NOT store" block, with the same file lines as `buildFilesSection` prints today and without the `Message #N` heading; verify with unit tests: two stored files, a lost file, a file cut from a larger one, a self-evident file, a message with no file gives no entry, a file with no message is not printed
- [ ] 1.2 Make `renderThreadMessage` print the attachments of the message under its text, and pass them through `buildOldConversationParts` and `buildNewMessagesSection`; verify with unit tests that a message with files shows text then files, a message without files is unchanged, and each earlier message is still one part that ends where its message (with its files) ends
- [ ] 1.3 Remove `buildFilesSection`, `FILES_SECTION` and the FILES entry of the per-run sections in `buildPrompt`; verify with a unit test that the input holds no FILES section, that a file of an earlier message appears before the per-run sections and a file of a new message appears in the new-messages section, and that `cacheBoundary` still points at the last earlier message
- [ ] 1.4 Unit test for the stable start: two inputs of one client with files in earlier messages, a later clock and one more exchange, no file change → the first input's start (up to its last earlier message) is a byte prefix of the second; then change the analysis of a file of message 5 → messages before 5 are identical and message 5 shows the new lines

## 2. Instructions

- [ ] 2.1 Update the files sentences of the thread paragraph in `prompt.md` (a message shows its text and its files under it; a file that could not be stored is listed under the same message; no attachment lines means no file) and remove every mention of a FILES section; verify `grep -n "FILES" src/agents/declarationOfCapital/prompt.md` finds nothing and the prompt tests pass
- [ ] 2.2 Update the planner query layout text in `src/gemini/llmStages.ts` (no FILES section; files under their message) and its test; verify `tests/llmStages.test.ts` passes

## 3. Call modal

- [ ] 3.1 In `web/src/components/querySections.ts`, give the `MESSAGE THREAD` rule inner file cards that start only after an attachments heading line; keep the `FILES` rule for older calls; verify with `tests/querySectionItems.test.ts`: a message with two files gives two inner cards, a message with an indented dash in its text and no file gives none, the card count of the section is the number of messages, and a `FILES` section built from an old recorded text still splits as before
- [ ] 3.2 Run `npm run build:gui` and open a new and an old planner call in the local admin call modal; verify the inner file cards show under the message in the new call and the FILES cards still show in the old call

## 4. Other tests and docs

- [ ] 4.1 Update the tests that build the FILES section (`plannerMessageCaching`, `fileHoldings`, `lostFilesTranscript`, `selfEvidentFiles`, `splitFileTranscript`) to read the file lines under the message; verify `npm test` passes
- [ ] 4.2 Update `docs/agents.md` and `docs/pipeline.md` (files under messages, `filesByMessage`, no `buildFilesSection`); verify neither names `buildFilesSection`

## 5. Verification

- [ ] 5.1 Run `openspec validate planner-files-under-messages --strict`, `npm run typecheck` and `npm test`; verify all pass
- [ ] 5.2 Build the planner query for a real local client that has files, without a model call; verify every file id that the old FILES section listed appears under its message, and the input has no FILES section
- [ ] 5.3 Run the planner evals on the configured model before and after the change and compare; verify no case that reads a file, ties a file to a document or asks for a lost file again gets worse
- [ ] 5.4 On the local stack with an Anthropic planner model, run two planner calls for a client with files a few minutes apart; verify in the call modal that the second call's cache write no longer holds the files of earlier messages
