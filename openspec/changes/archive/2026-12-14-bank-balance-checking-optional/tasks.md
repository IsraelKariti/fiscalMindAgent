## 1. Baseline

Not run — the owner's decision (2026-12-14): no paid evals run for this change. The planned baseline run of the stage `file_content_extraction` is dropped.

## 2. The field and the prompt

- [x] 2.1 In `src/agents/declarationOfCapital/documentTypes/bankBalance.ts`, set `required: false` on `current_account_balance` in `FIELDS`, and update the header comment if it names the field as required. The schema and the `verify` function do not change (no "at least one" group). Verify: `npm run typecheck` passes
- [x] 2.2 In the same file, rewrite the prompt line `- current_account_balance:` (one line, still starting with the key): keep "zero or negative is valid, with the sign"; add "null when the document prints no checking balance, for example an account opened only for a loan"; add "do not fill it from a loan balance, a deposits balance or a total". The file is CRLF: keep its line endings. Verify: the test "every prompt names each key of its schema once" in `tests/documentTypes.test.ts` passes

## 3. Tests

- [x] 3.1 `tests/fixtures/extractionCalls/bank_balance.json`: replace the same line inside `systemInstruction` with the new text. Verify: the test "the request each module yields equals the request captured before the modules existed" passes
- [x] 3.2 `tests/documentTypes.test.ts`: in "the declared fields" change the expected value for `bank_balance` to `{ account_number: true, current_account_balance: false, deposits_balance: false }` and assert that `documentTypeSpec('bank_balance').fieldsAnyOf` is empty or undefined. Verify: the test passes
- [x] 3.3 `tests/documentTypes.test.ts`: add a test for the three new scenarios of the delta spec: (a) account "703 - 204418", `current_account_balance: null`, `deposits_balance: 0` → the verdict passes and `type_fields` observed is `מספר חשבון: 703 - 204418 · יתרת עו"ש ליום 31.12: לא נמצא · יתרת פיקדונות וחסכונות: 0`; (b) both balances null → `type_fields` passes; (c) the prompt line of `current_account_balance` holds the null rule. Keep the existing test that a null account number fails. Verify: `node --import tsx --test tests/documentTypes.test.ts` passes (the file is not in the list of `npm test`)

## 4. Evals

- [x] 4.1 `evals/make-files.ts`: add `hapoalim_loan_only_2025.pdf`, one page in the shape of the Hapoalim short annual report: title "דוח מקוצר לשנת 2025", the line "כל הנתונים נכונים ליום 31/12/25", account 703 - 204418 (a made-up number), an owners table with two people (the eval client with id 123456782, and a second person with another valid id), a housing loans part with a balance, and no checking balance line. Rebuild the files, then restore every PDF that the rebuild changed without a real change (`git status` shows them). Verify: the new PDF opens and shows the page; `git status` lists only the new PDF among the files
- [x] 4.2 `evals/cases/file_content_extraction.json`: add case `ext_31` for that file against the item "אישור יתרות בנק הפועלים ליום 31.12.2025" (type `bank_balance`): `is_expected_type: true`, `owner_ids` with both ids, `as_of_date: "2025-12-31"`, `fields: { "current_account_balance": null }`, `verdict: { "passed": true }`, and a note that names this change. The account number is not judged as a field (the report prints account then branch, and both orders are a correct reading); the passing verdict still needs it. Verify: `npx tsc -p evals/tsconfig.json` passes and the case file parses with 32 cases, the last one `ext_31`

Not run — the owner's decision (2026-12-14): the stage `file_content_extraction` is not run after the change. Case `ext_31` is judged for the first time at the next evals run of the stage.

## 5. Docs

- [x] 5.1 `docs/agents.md`: in the line "Field sets today", say that the bank balance checking balance is optional (null for an account with no checking balance), with the date of the change. `evals/README.md`: add the new case to the list of the stage `file_content_extraction` and correct the count of cases. Verify: a search for `current-account balance` in `docs/agents.md` shows the new wording
- [x] 5.2 Notion (read `STYLE.md` first): search for the page that lists the fields of the bank balance document type; if it shows the checking balance as required, change it to optional with the reason. Verify: fetch the page again and read the new text, or record that no page lists the field. Done 2026-12-14: the pages "Bank balance" (under "4. File content extraction") and "Bank balance checks" (under `verify_extraction`) now show the field as optional

## 6. Final check

- [x] 6.1 Run `npm run typecheck` and `npm test`. Verify: both pass
- [ ] 6.2 After the sandbox deploy, send the synthetic PDF `hapoalim_loan_only_2025.pdf` to a test client whose name is the owner name printed on the PDF and who has a Bank Hapoalim balance item. Verify: the `verify_extraction` step passes and its `type_fields` entry shows `יתרת עו"ש ליום 31.12: לא נמצא`
