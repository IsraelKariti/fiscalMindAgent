## 1. Cut a section into items

- [x] 1.1 Add `sectionPartsOf(name, body)` and the rule table (`itemStart`, `afterBlankOnly`, `itemEnd`) to `web/src/components/querySections.ts`, with a rule for each of the ten sections of the spec, matched by the start of the section name; verify with `npm run typecheck`
- [x] 1.2 Add the optional `inner` rule and the `parts` list of an item, and use them for `FILES` (outer card per `Message #N` group, inner card per file); verify with the tests of 1.4
- [x] 1.3 Handle the fallbacks: a name with no rule, or a body with no item start, returns one `text` part; blank edges of a part are trimmed and blank-only parts are dropped; verify with the tests of 1.4
- [x] 1.4 Add `tests/querySectionItems.test.ts`, fed from the real builders of `src/agents/declarationOfCapital/prompt.ts`: card count and first line per section, the two levels of `FILES` (outer card per message with its heading as plain text and one inner card per file, stored and lost files of one message in order), plain text before / between / after the cards (`FILES` opening sentence, `TEAM QUESTIONS` instructions, `WEBSITE DOWNLOADS` closing sentence, `WHATSAPP CHANNEL` status lines), a client message with an imitated message header in mid-text stays one card, the non-blank lines of all parts equal the non-blank lines of the body, and the four short sections return one `text` part; add the file to the `test` script in `package.json` and verify `npm test` passes

## 2. Show the cards in the call modal

- [x] 2.1 In `QueryPane` (`web/src/components/admin/AdminLlmCalls.tsx`), render an open section through `sectionPartsOf`: one text part → the `CallPane` of today; otherwise a `div.llm-query-items` holding one `<pre dir="auto">` per part, card class on items and an `alt` class on every second item; an item with `parts` renders a card that holds its inner parts; verify `npm run typecheck`
- [x] 2.2 Add the styles to `web/src/styles.css` next to the `.llm-query-section` rules: the container keeps `max-height: 45vh` and one scrollbar, cards use the font of `.llm-pane`, two indigo background shades and a border; an inner card has its own border and a different shade; plain text parts have no border; verify in the browser check of 3.2
- [x] 2.3 Confirm the section copy button still copies `block.raw` and the whole-query button still copies the full text; verify in the browser check of 3.2 by reading the clipboard text

## 3. Check

- [x] 3.1 Run `npm run typecheck` and `npm test`; both pass
- [x] 3.2 Open a planner call in the local app (headless Playwright with a minted cookie) and confirm the scenarios of the spec: cards in `REQUIRED DOCUMENTS` and the thread, a card inside a card in `FILES`, one box in `CLIENT IDENTITY`, alternating shades, Hebrew text right-aligned, copy unchanged; save a screenshot for the user
- [x] 3.3 Update `docs/agents.md` where it describes the call modal's query view, if it does; verify by reading the changed paragraph
