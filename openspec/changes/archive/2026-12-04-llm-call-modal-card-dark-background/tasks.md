## 1. Swap the card backgrounds

- [x] 1.1 In `web/src/styles.css`, give `.llm-query-item` the dark background and border that `.llm-query-item-inner` has today (`var(--surface-solid)`, `var(--border-strong)`), and give `.llm-query-item-inner` the purple border and light shade that `.llm-query-item` has today (`rgba(99, 102, 241, 0.38)` border, `rgba(99, 102, 241, 0.08)` background); keep `.llm-query-item-alt` as the stronger purple shade and place it after `.llm-query-item-inner` so it wins on an inner card; update the comments of these rules; verify the file has no other rule that sets a background on these classes
- [x] 1.2 In `web/src/components/admin/AdminLlmCalls.tsx`, make `SectionBody` pass `alt={false}` for every top-level part (remove its item counter and its comment), and make the outer card of `SectionPartView` count its inner parts of kind `item` and pass `alt` to every second one, so plain text between two inner cards does not break the pattern; build the class name so an inner card can carry both `llm-query-item-inner` and `llm-query-item-alt`; verify with `npm run typecheck`

## 2. Check

- [x] 2.1 Run `npm run typecheck` and `npm test`; both pass
- [x] 2.2 Open a planner call in the local app (headless Playwright with a minted cookie) and confirm: the cards of `REQUIRED DOCUMENTS` and `MESSAGE THREAD - EARLIER MESSAGES` all have the dark background, the message cards of `FILES` have the dark background, and the file cards inside one message alternate between the two purple shades; save a screenshot for the user
