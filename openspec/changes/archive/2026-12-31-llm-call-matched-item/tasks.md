## 1. The helper that finds the matched item

- [x] 1.1 Add `web/src/components/matchedItem.ts` with one pure function that takes the stage, the system instruction and the answer text of a call and returns: no section, "no item named", "id not in the list" (with the id), or the item (id and the text of its line without the `[id: …]` marker). Verify: `npm run typecheck` passes.
- [x] 1.2 Add `tests/matchedItem.test.ts`. Build the system instruction with `classificationDocumentLines` (two items, invented names, one name holding " — "). Cover: item found (text equals the line without the marker, the other item is not in it); `matched_document_id` null; an id the list does not hold; a stage other than `file_classification`; an empty answer; an answer that is not a JSON object; an answer without the key. Add the file to the list of the `test` script in `package.json` (the script names every test file). Verify: `node --import tsx --test tests/matchedItem.test.ts` passes.

## 2. The section in the call modal

- [x] 2.1 Add the Hebrew texts to `web/src/i18n.tsx`: the section title, the "the model named no item" line, the "the list that was sent does not hold this id" line, and the label of the id line. Verify: `npm run typecheck` passes.
- [x] 2.2 In `LlmCallModal` (`web/src/components/admin/AdminLlmCalls.tsx`), draw one more `ModalSection` directly after the "model answer" section, only when the helper returns something to show. Item found: the id (mono, left to right, with `CopyButton`) and the line text in a `CallPane`. The other two cases: their plain lines. No other section changes. Verify: `npm run typecheck` and `npm run build:gui` pass.

## 3. Checks

- [x] 3.1 Run `npm test` and confirm no existing test fails (the permission and sample tests included: the section adds no route and no permission).
- [x] 3.2 Check in the local app with a headless browser (see the memory note "Local UI browser check"): open the link of a local `file_classification` call that matched an item, confirm the new section is the last one, is closed, and after a press shows the id and the item's line; open a call whose answer is null and confirm the plain line; open a `planner` call and confirm the section is absent. Take a screenshot of each for the user.
- [x] 3.3 Run `openspec validate llm-call-matched-item --strict` and confirm it passes.
