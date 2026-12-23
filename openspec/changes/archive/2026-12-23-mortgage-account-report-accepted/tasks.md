## 1. The tie rule

- [x] 1.1 In `src/agents/declarationOfCapital/fileTies.ts` add the function `tieTypesAgree(fileType, itemType)` (equal types, or a `bank_balance` file with a `mortgage_balance` item) and call it from `companyRefusal` in place of the inline comparison; leave the type line of `assignFilesToNewRows` as it is. Verify: `npm run typecheck` passes.
- [x] 1.2 In `tests/fileTies.test.ts` add the three cases of the delta spec of `unlisted-files`: a bank balance file with a mortgage item that names no bank is allowed; with a mortgage item of another bank it is refused with `companies_differ`; with a securities item that names no company it is refused with `type_differs`. Add one case that a file already attached to the bank item still passes the pair filter for the mortgage item of the same bank. Verify: the test file passes.
- [x] 1.3 List `tieTypesAgree` in `docs/pipeline.md`, in the row of the allowed file ties. Verify: the row names the function and the file.

## 2. The texts of the two document types

- [x] 2.1 In `src/agents/declarationOfCapital/catalog.ts` replace the last sentence of `mortgage_balance.descriptionHe` and add the account report sentence to `mortgage_balance.analysisHintHe`, with the exact end of its "אינו קביל" list, as design.md Decision 5 writes them. Verify: the old sentence "המשכנתא אינה כלולה באישור יתרות העו"ש הרגיל" is in no file under `src/`.
- [x] 2.2 In `src/agents/declarationOfCapital/documentTypes/mortgageBalance.ts` put the same new description as the fixed copy, add the account report sentences to the anatomy paragraph, add the account report sentence to the line of `principal_balance`, and change the Hebrew label of `principal_balance` to "יתרת המשכנתא ליום 31.12". Keep the file's line endings. Verify: `tests/agentTypeDocuments.test.ts` still reports `fixedCopy.description: true` for the mortgage type, and `tests/documentTypes.test.ts` still finds one instruction line per field key.
- [x] 2.3 In `catalog.ts` name the mortgage in the last sentence of `bank_balance.descriptionHe` and in form (א) of `bank_balance.analysisHintHe`, and replace the sentence "שים לב: יתרת משכנתא בדרך כלל אינה כלולה…" with the new one. Make the same edits in the copies inside `documentTypes/bankBalance.ts`. Verify: `fixedCopy` of the bank type in `describeAgentTypeDocuments` is the same as before the edit, and the old sentence is in no file under `src/`.

## 3. The texts of the questionnaire mapping and the planner

- [x] 3.1 In `src/agents/declarationOfCapital/formIntakeCall.ts` replace the end of the mortgage line ("אישור יתרות הבנק אינו מכסה אותה") with the new wording of design.md. Verify: `tests/formIntake.test.ts` passes.
- [x] 3.2 In `src/agents/declarationOfCapital/prompt/proven_facts.md` rewrite the three bank and mortgage lines as design.md writes them, and change nothing else in the file. Verify: a diff of the file shows only these three lines.

## 4. Tests of the texts

- [x] 4.1 Add a test (in `tests/stageVariables.test.ts` or a new file listed in the `test` script of `package.json`) that builds, for the declaration of capital, the file check instructions of the mortgage type and of the bank type, the classifier's lines of a bank item and a mortgage item, the questionnaire mapping instructions and the planner system prompt, and asserts that none holds "נדרש לה אישור נפרד", "אינו מכסה אותה" or "נדרש אישור משכנתא נפרד", and that each one that names the mortgage holds "הלוואות לדיור". Verify: the test passes, and fails when one old sentence is put back.
- [x] 4.2 Update the pinned texts so they hold the new wording: `tests/fixtures/extractionCalls/mortgage_balance.json` and `bank_balance.json`, `tests/fixtures/systemPrompt/declaration_of_capital.txt`, the capital pins (`UPDATE_CAPITAL_PINS=1`) and the planner input pins (`UPDATE_PLANNER_INPUT_PINS=1`). Verify: `git diff tests/fixtures` shows only the sentences of design.md Decision 5 and the new label, and no fixture of the annual report agent changes.
- [x] 4.3 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`. Verify: all pass.

## 5. Evals

- [x] 5.1 Add the synthetic PDF `discount_annual_report_mortgage_2025.pdf` to `evals/make-files.ts`: the detailed yearly report of a Discount bank account for 2025 in the eval client's name, with the checking balance, a deposits line and a part "הלוואות לדיור" with one total at 31.12.2025 and no loan number. Verify: the file is built, and every other file under `evals/files/` is unchanged in `git status` (restore the ones that only regenerated).
- [x] 5.2 Add the `file_content_extraction` cases of design.md Decision 6 to `evals/cases/file_content_extraction.json`: the new file against a mortgage item, the new file against the bank item, and `discount_balance_2025.pdf` against a mortgage item. Verify: the cases load and the code judge accepts their shape (re-judge with no model call).
- [x] 5.3 Add the `file_classification` case to `evals/cases/file_classification.json`: the new file with a bank item and a mortgage item of Discount bank; expected type `bank_balance`, matched to the bank item, the summary names the mortgage. Verify: the case loads.
- [x] 5.4 Add the two `planner` cases to `evals/cases/planner.json`: a bank file whose content analysis names the mortgage with both items pending (ties to both items, no request for a mortgage confirmation), and a bank file that shows no mortgage (asks for the mortgage document). Verify: the cases load.
- [ ] 5.5 Ask the owner for a yes before any paid run, naming the stages and the rough cost. With a yes, run the new and the mortgage cases of the four stages on the models the app is set to use, and compare with the last stored run. Verify: the new cases pass and no older case of these stages turns from pass to fail; without a yes, leave this task open and say so.

## 6. Screens and close

- [x] 6.1 On the running dev stack, open `#/agents/declaration_of_capital/documents/mortgage_balance` and the `file_content_extraction` card of the stages tab with the mortgage type chosen. Verify: the description, the instructions and the field label show the new texts, and the old sentence is not on either screen.
- [x] 6.2 Run `openspec validate mortgage-account-report-accepted --strict`. Verify: valid.
- [x] 6.3 Commit and push as the Git workflow of `CLAUDE.md` says. Verify: `git status` is clean and the push is accepted.
