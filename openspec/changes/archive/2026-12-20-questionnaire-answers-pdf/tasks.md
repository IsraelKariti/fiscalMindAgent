## 1. Fonts and text direction

- [x] 1.1 Add `@pdf-lib/fontkit` and `bidi-js` (fixed versions) to `package.json`, and the three Rubik files with their license to `src/pdf/fonts/`; let the build's copy step take `.ttf`. Verify: after `npm run build` the fonts are in `dist/src/pdf/fonts/`.
- [x] 1.2 Write `src/pdf/rtlText.ts` (runs, width, wrapping, dropped characters). Verify: a new test covers Hebrew only, English inside Hebrew, a date, a sum, brackets in Hebrew, "9(5)", a very long word, line breaks and an emoji.

## 2. The file

- [x] 2.1 Add the seven topics to `questions.ts` and `negative` to `answersView`. Verify: tests that every question has exactly one topic, that the topics keep the question order, and that "לא", "לא קיבלתי", "לא הפקדתי" and "אין זכאות לאף אחד" are negative and "נשוי/אה" is not.
- [x] 2.2 Write `answersPdf.ts` with the look of `sample.pdf`: top, draft line, topics, options, free text, client's words, change note, page header and footer, page breaks. Verify: tests open the file with `pdf-lib` and check the page count and title for an approved, an unapproved and a one-question client, and a free text longer than a page; a test of the drawn texts covers the draft line, "טרם נענתה", the missing ID number and the change note.
- [x] 2.3 Make the files of an approved client, a draft and a hard case, and look at every page. Verify: they match `sample.pdf`, nothing overlaps or is cut.

## 3. Download

- [x] 3.1 Add `GET /clients/:id/answers.pdf` with the access rule of the answers route, the file name and the headers. Verify: database tests for an own client, another accountant's client, a capital declaration client and a soft-deleted client, and that the approval does not change the answers' `updated_at`.
- [x] 3.2 Add the button "הורדת PDF" to the header of `AnswersCard`, hidden while nothing is answered, with its text in `i18n.tsx`. Verify: in the local app the button downloads the file for the accountant view, and it is hidden for a client with no answers.

## 4. Finish

- [x] 4.1 Describe the file and its route in `docs/agents.md`. Verify: the text names the route and both modules.
- [x] 4.2 Run `npm run typecheck`, `npm test`, `npm run test:db`, the web build, and the compiled module from `dist/`. Verify: all pass and the compiled module makes a file.
- [ ] 4.3 Check with the owner, step by step: the button on the test client, the file on the computer and in print, and then the same on the sandbox. Verify: the owner confirms the look.

## Archived

Archived 2026-12-20 at the owner's request. The unticked tasks above are steps of the owner (a paid AI test run that needs a yes, checks on a phone); they were not done before the archive.
