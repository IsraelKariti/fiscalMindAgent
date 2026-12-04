## 1. Count the cards of a section

- [x] 1.1 Add `sectionItemCountOf(name, body)` to `web/src/components/querySections.ts`: the number of top-level parts of kind `item` that `sectionPartsOf` returns (0 for a section shown in one text box; inner parts are not counted); verify with `npm run typecheck`
- [x] 1.2 Add tests to `tests/querySectionItems.test.ts`, fed from the real builders like the tests already there: a thread of several messages gives the number of messages, `FILES` with two message groups and three files gives 2, `TEAM QUESTIONS` with instruction lines and two questions gives 2, a section with no item form gives 0, and a card section with no item start gives 0; verify `npm test` passes

## 2. Show the count in the title row

- [x] 2.1 Add `adminLlmCallSectionItems: (n) => (n === 1 ? 'פריט אחד' : `${n} פריטים`)` to `web/src/i18n.tsx`, next to `adminLlmCallSectionLines`; verify with `npm run typecheck`
- [x] 2.2 In `QueryPane` (`web/src/components/admin/AdminLlmCalls.tsx`), compute the card count of every section once per query text (inside the `useMemo` that builds the blocks, so a closed section has its count too) and show `adminLlmCallSectionItems(count)` when the count is above 0, else `adminLlmCallSectionLines(block.lines)`; update the comment above `QueryPane` that says "its line count"; verify with `npm run typecheck`

## 3. Check

- [x] 3.1 Run `npm run typecheck` and `npm test`; both pass
- [x] 3.2 Open a planner call in the local app (headless Playwright with a minted cookie) and confirm: a closed `MESSAGE THREAD - EARLIER MESSAGES` shows the number of its messages and the same number of cards when open, `FILES` shows the number of message cards, `CLIENT IDENTITY` still shows lines; save a screenshot for the user
