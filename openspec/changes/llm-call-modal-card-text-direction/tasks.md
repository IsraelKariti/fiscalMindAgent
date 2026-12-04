## 1. Direction rules as pure functions

- [x] 1.1 Create `web/src/components/textDirection.ts` with `lineDirectionOf(line, previous)`: word count after removing bracket pieces with no Hebrew, right to left above 40% Hebrew words, a line with no counted word takes `previous` (`rtl` when there is none); verify with `npm run typecheck`
- [x] 1.2 Add `directionRunsOf(line, dir)`: ordered runs `{ text, isolate? }`, a run of the other direction goes from its first to its last word, never across a word of the line's own direction or a `|` / `—` separator; verify with the tests of 1.3 that the joined runs equal the line
- [x] 1.3 Add `tests/textDirection.test.ts`: the lines of the spec scenarios (draft line, thread header and body, `paper_key` piece, verification line with a Hebrew name, digits-only line, indented file line), and joined runs equal the input for each of them and for rows from the real `buildDocumentsSection` (a pending row with extras, a `not_required` row); add the file to the `test` script in `package.json` and verify `npm test` passes

## 2. Show the query text line by line

- [x] 2.1 Add `BidiText` in `web/src/components/admin/AdminLlmCalls.tsx`: one block per line with its `dir`, isolated runs as `<bdi dir=…>`, blank lines kept; verify `npm run typecheck`
- [x] 2.2 Use `BidiText` in `SectionPartView` (plain parts and cards) and in `CallPane` behind a `byLine` flag that only `QueryPane` and `SectionBody` pass; remove `dir="auto"` from these elements; verify in the browser check of 3.2 that the schema, response and system-instruction panes look as before
- [x] 2.3 In `web/src/styles.css`, drop the forced `text-align: right` from `.llm-query-item` / `.llm-query-item-text`, add `.llm-line` with `text-align: start`, and keep font, line height and `pre-wrap`; verify in the browser check of 3.2

## 3. Check

- [x] 3.1 Run `npm run typecheck` and `npm test`; both pass
- [x] 3.2 Open a planner call in the local app (headless Playwright with a minted cookie) and confirm the spec scenarios: the mortgage row of the proposal shows its whole text right to left, with the id at the right end, `status: pending` readable between its separators and the period after the last word, a thread card shows a left-to-right header above a right-to-left message, a file line keeps its indent, a one-box section and the other panes are as before, the section copy button and the whole-query copy button give the original text (read the clipboard); save a screenshot for the user
- [x] 3.3 Update `docs/agents.md` where it describes the query view of the call modal, if it does; verify by reading the changed paragraph
