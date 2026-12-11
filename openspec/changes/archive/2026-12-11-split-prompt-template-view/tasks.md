## 1. Cut the template into parts

- [x] 1.1 Add `web/src/components/admin/templateParts.ts` with the pure function `splitTemplateParts(text)` that returns `{ title, text }[]` by the rule in design.md (decisions 2 and 3); verify `npm run typecheck` passes
- [x] 1.2 Add `tests/templateParts.test.ts` and add it to the `test` script in `package.json`: for both real `prompt.md` files the joined part texts equal the file text; the first part has an empty title; "**מטרה:** …" gives the title "מטרה"; a "- **…**" line starts no part; a text with no bold title line gives one part; verify `npm test` passes

## 2. Show the parts on the template card

- [x] 2.1 Add the Hebrew texts to `web/src/i18n.tsx`: the name of the first part ("פתיחה"), "open all parts", "close all parts", and the copy title for one part; verify `npm run typecheck` passes
- [x] 2.2 In `AdminAgentType.tsx`, render the `template` block as a list of part rows instead of one `MarkdownPane`: closed at load, click or Enter/Space on the row top opens and closes it, the open part shows its text with `MarkdownPane` (variables highlighted) and its own copy control; the other three system blocks stay unchanged; verify on `#/agents/declaration_of_capital` that the card shows the list of titles and one part opens on a click
- [x] 2.3 Add the open-all / close-all control to the template card and keep the card's copy control for the full template; verify one click opens every part, the next click closes them all, and the card copy gives the full template text
- [x] 2.4 Add the row styles to `web/src/styles.css` (title wraps, arrow at the row end, inline code in a title is left to right); verify the rows read right to left at 1440 px and at a narrow window

## 3. Check the whole screen

- [x] 3.1 Open `#/agents/annual_report_assistant` and verify its template shows its own parts, including the INTAKE QUESTIONS part
- [x] 3.2 Verify the scheduling contract, input-safety and calendar cards, the four cache marks and the models tab look and work as before
- [x] 3.3 Run `npm run typecheck` and `npm test`; verify both pass and that no file under `src/agents/` changed (`git status`)
