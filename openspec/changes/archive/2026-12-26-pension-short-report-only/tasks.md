## 1. The name rule for a short report

- [ ] 1.1 Add `isShortReportName` to `src/browserRunner/reportNames.ts` (design.md, decision 1); verify with task 1.2
- [ ] 1.2 Create `tests/reportNames.test.ts` and add it to the `npm test` list in `package.json`: the five names of design.md decision 1 give the answers listed there, "מקוצרת" is not a match, and a name with spaces before "אישור מס" is still refused; verify the test passes

## 2. Harel: the pension round

- [ ] 2.1 Add the pure function that says whether a row of a round is downloaded (design.md, decision 2) to `src/browserRunner/harel.ts`, and use it in `fetchSectorRound` with a log line for every skipped row; verify with task 2.2
- [ ] 2.2 Add cases to `tests/harelSectors.test.ts`, one per scenario of `specs/harel-fetch/spec.md`: the pension round keeps only "דוח תקופתי מקוצר" out of the three report types, skips a row with another wording, and the "גמל והשתלמות" round keeps the tax certificate row and a row with another wording; verify the test passes

## 3. Phoenix: the rows of the pension sector

- [ ] 3.1 Make `selectPhoenixRows` in `src/browserRunner/phoenix.ts` keep a `pension_annual` row only when its name is a short report, add the pure function that returns the rows this rule skipped, and log them in the walk (design.md, decision 3); verify with task 3.2
- [ ] 3.2 Update `tests/phoenixSelect.test.ts`: change the case that expects "אישור מס ביטוח חיים מקוצר לשנת 2023" to be downloaded, and add the case of six rows in "חיים/פנסיה" (two "דוח מקוצר", two "דוח מפורט", two tax certificate rows) that gives two rows, and a case showing a "גמל והשתלמות" row is chosen as before; verify the test passes

## 4. Phoenix: every page of the list

- [ ] 4.1 Split `readPager` in `src/browserRunner/phoenix.ts`: the browser code collects the facts of every number button, and a new pure function chooses the current page (design.md, decision 4); make the walk fail with a clear error when the bar shows more than one page and no current page is found; verify with task 4.2
- [ ] 4.2 Add cases for the pure function to `tests/phoenixSelect.test.ts`: a bar of 11 buttons with one bold button and no border gives that page, a bar with one border and no bold gives that page (the old site), two bold buttons give none, a bar of one page gives page 1; verify the test passes
- [ ] 4.3 Update the comment block of the walk in `phoenix.ts` (it says the current page is the button with a border); verify by reading that the comment and the code say the same

## 5. Phoenix: the product of a pension sector file

- [ ] 5.1 Create `documentFetch/phoenixPensionSectorProduct.ts` with the pure text rule (design.md, decision 5; the marks of `specs/phoenix-fetch/spec.md`), returning the product, the words that decided, and `leftOut` for life insurance with no savings; verify with task 5.2
- [ ] 5.2 Create `tests/phoenixPensionSectorProduct.test.ts` and add it to the `npm test` list, with hand-written text only: a pension fund file, a managers insurance file, both "no savings" marks, each of them with the words of every line in the opposite order and with the letters in the opposite order, a file with marks of two products (null), a file with no mark (null), empty text (null), and a check that the returned words hold no digit; verify the test passes
- [ ] 5.3 Add the optional `leftOut` field to the result of `productFromText` in `providers.ts` and to `FetchedProductRead` in `types.ts` (remove the second copy of that interface there), and carry it through `decideFromText` and `resolveFetchedKinds` in `fetchedKinds.ts`; verify with new cases in `tests/fetchedKinds.test.ts`: a rule that answers `leftOut` marks the file and keeps the runner's kind, and the model is not asked for that file
- [ ] 5.4 Add the third Phoenix document type `life_insurance_annual` to `providers.ts`, set the read and the text rule on Phoenix `pension_annual`, and make the item test of `pension_annual` refuse a managers insurance name (design.md, decision 5); verify in `tests/phoenixSpec.test.ts`: a Phoenix managers insurance item makes the download offerable, the item "ביטוח מנהלים — הפניקס" matches only the new type, "קרן פנסיה — הפניקס" matches only `pension_annual`
- [ ] 5.5 Add cases to `tests/fetchedKinds.test.ts` with fake readers, one per scenario of the requirement "The product of a Phoenix file of the pension sector is read from the file": two files with the same name become two kinds with no model call, a file with no mark is decided by the model answer `life_insurance_savings`, a file neither way decides stays `pension_annual`, and a provident fund file of the "גמל והשתלמות" sector is read once only; verify the test passes
- [ ] 5.6 In `documentFetch/deliver.ts`, run the pension sector read only when the client's list has the managers insurance type, and remove the left-out files before the item plan, the item choice and the texts; end with the "no documents on the site" outcome when no file remains (design.md, decision 5); verify with task 5.7
- [ ] 5.7 Add the scenarios of "A Phoenix managers insurance file is filed under the managers insurance item" and "A Phoenix life insurance file with no savings is left out" to `tests/fetchedRows.test.ts` (no managers insurance item gives one planned item of the type `life_insurance_savings` named "— הפניקס"; an existing item gets the file and nothing is planned), and a case for the annual report profile showing no read and no left-out file; verify the test passes
- [ ] 5.8 Add the noun "ביטוח המנהלים" to `phoenixProductNoun` in `providers.ts`; verify in `tests/phoenixSpec.test.ts` that the confirmation and the "also found" sentence of a managers insurance file name it and hold no "פנסיה"
- [ ] 5.9 Make the `document_fetch.product_read` step list the files of the pension sector with the product, the way it was decided, the deciding words, and "left out" (`fetchedKinds.ts · productReadDetail`), and show the new values in the step modal with a Hebrew line; verify with a case in `tests/fetchedKinds.test.ts` that the step detail holds the four values and no line of the file

## 6. Two pension funds at one company

- [ ] 6.1 Create `documentFetch/pensionFundOfText.ts` with the pure rule (design.md, decision 7); verify with task 6.2
- [ ] 6.2 Create `tests/pensionFundOfText.test.ts` and add it to the `npm test` list, with hand-written text only: a fund name with "משלימה", the name `קרן הפנסיה חדשה כללית - "מנורה מבטחים משלימה"`, a comprehensive fund name, each with the words and with the letters in the opposite order, a file with no fund line (null), empty text (null); verify the test passes
- [ ] 6.3 Add the worker-side field `pensionFund` to `FetchedDocument` in `types.ts` only, and the pure function `pensionFundTargetRow` to `fetchedRows.ts` (design.md, decision 7); verify with cases in `tests/fetchedRows.test.ts`, one per scenario of the requirement "A pension fund file goes to the item of its own fund when the list holds two", plus: two items that both name "משלימה" give null, and a retired item is never chosen
- [ ] 6.4 In `deliver.ts`, set `pensionFund` on every `pension_annual` file of a provider that does not cut its files by fund, and make `targetDocIdFor` ask `readNamedRow`, then `pensionFundTargetRow`, then `fetchedTargetRow`; verify by `npm run typecheck` and by task 8.2
- [ ] 6.5 Change the key in `selectMeitavRows` (`src/browserRunner/meitav.ts`) as in design.md decision 8, and pass the card header and index from the caller; verify with new cases in `tests/meitavSelect.test.ts`: two pension cards with the same title give two rows, a pension card and a provident fund card with the same title behave as before, one card that lists the same title twice gives one row

## 7. The runner image and the docs

- [ ] 7.1 Raise `RUNNER_PROTOCOL_VERSION` in `src/browserRunner/protocol.ts` from 7 to 8; verify `npm run typecheck` passes and the test that reads the protocol number (if one exists) passes
- [ ] 7.2 Update `docs/pipeline.md` with every new named function of this change (the short report rule, the Harel row choice, the Phoenix page choice, the pension sector text rule, the pension fund rule and its item choice); verify by reading that each new function is listed once
- [ ] 7.3 Update the comments of the Phoenix, Harel and Meitav descriptions in `providers.ts` and of the runner files so they say what is downloaded now; verify by a search that no comment still says the pension sector files stay pension without a read

## 8. Checks of the whole flow, with no site and no paid call

- [ ] 8.1 Make two synthetic PDF files with the generator the other files of `evals/files/` use: a Phoenix pension short report and a Phoenix managers insurance short report, with made-up names and numbers; verify with a case in `tests/pdfText.test.ts` that `pdfText` and the rule of 5.1 give "pension fund" for the first and "managers insurance" for the second
- [ ] 8.2 Run the delivery by a script on the local database (the way of the memory note "Local fetch delivery, no send": mock download, a paused test client, no message sent) with the two files of 8.1 and a list that holds a Phoenix pension item only; verify that the pension file is on the pension item, a managers insurance item named "— הפניקס" was created with its file, and the `document_fetch.product_read` step lists both files
- [ ] 8.3 Run `npm run typecheck` and `npm test`; verify both pass

## 9. Owner steps (not done by code)

- [ ] 9.1 Deploy the worker and the runner image together to the sandbox, then to production
- [ ] 9.2 With a real Phoenix account that holds a pension fund and managers insurance, run one download; verify that only "דוח מקוצר" rows were downloaded, that every page of the list was read, that each file is on its own item, and read whether the managers insurance short report holds the paragraph "אישור מס להצהרת הון" (design.md, open question)
- [ ] 9.3 With a real Harel account that holds a pension fund, run one download; verify that the pension round brought only "דוח תקופתי מקוצר"
- [ ] 9.4 Update the Notion pages of Phoenix, Harel and Meitav, the hub card of Phoenix, the challenges page and the pension table, after reading `STYLE.md`; verify each page says what is downloaded now
