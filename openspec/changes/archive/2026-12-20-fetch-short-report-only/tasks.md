## 1. Shared name check

- [x] 1.1 Add one pure function in `src/browserRunner/` that tells whether a report name is a detailed report (holds "מפורט" or "מלא" as a whole word). Verify with a new test file, added to the `test` script in `package.json`: "דוח מפורט לשנת 2024" and "דוח שנתי מלא 2024" are detailed; "דוח שנתי מקוצר ואישור מס 2024", "דוח תקופתי מקוצר", "אישור מס ביטוח חיים מקוצר לשנת 2023" and a name holding "מלאי" are not.

## 2. Meitav

- [x] 2.1 In `src/browserRunner/meitav.ts`, make `selectMeitavRows` skip a detailed row and log it in the download loop. Update the comments that say both reports are taken. Verify in `tests/meitavSelect.test.ts`: a card with "דוח שנתי מפורט דצמבר 2023" and "דוח שנתי מקוצר דצמבר 2023" gives only the short row; a card with only the detailed row gives nothing.
- [x] 2.2 In `documentFetch/providers.ts`, change the two Meitav document descriptions to name the short annual report only, and fix the Meitav comment block. Update `tests/meitavSpec.test.ts` to use the short title. Verify the test passes.

## 3. Migdal

- [x] 3.1 In `src/browserRunner/migdal.ts`, remove the two "דוח שנתי" entries from `MIGDAL_ROUNDS` and update the comments (two rounds, short report only). Verify in `tests/migdalSelect.test.ts`: the rounds are exactly "דוח שנתי מקוצר" × פנסיה and השתלמות, in that order, and no round has the report type "דוח שנתי".
- [x] 3.2 In `documentFetch/providers.ts`, change the two Migdal document descriptions to name the short annual report only, and fix the Migdal comment block. Verify in `tests/migdalSelect.test.ts`: each description holds "מקוצר" and holds neither "מלא" nor "אישור מס".

## 4. Phoenix

- [x] 4.1 In `src/browserRunner/phoenix.ts`, make `selectPhoenixRows` skip a row whose name is a detailed report, and update its comment. Verify in `tests/phoenixSelect.test.ts`: for 2024 only "דוח שנתי מקוצר ואישור מס 2024" is picked from the sample list; for 2023 the pension picks are "דוח מקוצר לשנת 2023" and "אישור מס ביטוח חיים מקוצר לשנת 2023"; two rows with the same short name are both kept.
- [x] 4.2 Update the label tests in `tests/phoenixSelect.test.ts` that use detailed titles as sample data to use short titles. Verify the test file passes.

## 5. Harel

- [x] 5.1 Confirm with the owner that "דוחות תקופתיים" is Harel's detailed report (design.md, Open Questions). If not, remove the Harel part with `/opsx:update` and skip 5.2.
- [x] 5.2 In `src/browserRunner/harel.ts`, add an exported pure function that tells whether a row's report type is the full report (exactly "דוחות תקופתיים" after whitespace is collapsed, or a detailed name per task 1.1). Skip such rows in `fetchSectorRound` before the file is requested, with a log line that holds the report type and the account number. Update the comment that says every row is downloaded. Verify with new cases in `tests/harelSectors.test.ts`: "דוחות תקופתיים" and "דוחות  תקופתיים" are skipped; "דוח תקופתי מקוצר", "אישור מס דוח שנתי מקוצר" and an unknown type are kept.
- [x] 5.3 Update the sample deliveries in `tests/harelSpec.test.ts` and `tests/fetchedRows.test.ts` that list "דוחות תקופתיים" as a delivered file, so they hold only files the runner can now deliver. Verify both test files pass.

## 6. Mock client and docs

- [x] 6.1 In `documentFetch/fetchClient.ts`, change the mock deliveries of Meitav, Migdal and Phoenix to short reports only and fix their comments. Verify `tests/fetchedRows.test.ts` and `tests/annualReportFetch.test.ts` pass.
- [x] 6.2 Update the fetch providers section of `docs/agents.md` (Migdal: two rounds; Meitav: short row only; Phoenix and Harel: the skip rule). Verify by reading the section: it no longer says the full or detailed report is downloaded.

## 7. Whole-change checks

- [x] 7.1 Run `npm run typecheck` and `npm test`. Verify both pass. If a pinned prompt fixture fails because of a changed description, regenerate that fixture and check its diff holds only the description lines.
- [x] 7.2 Run `openspec validate fetch-short-report-only --strict`. Verify it reports no error.
- [ ] 7.3 After the next deploy to the sandbox, the owner runs one real Meitav download for a test client. Verify one file per product arrives and its title holds "מקוצר".
