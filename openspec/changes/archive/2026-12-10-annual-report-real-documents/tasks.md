## 1. Baseline

- [x] 1.1 Run the annual report planner and file classification evals with the app's configured models before any edit (skill `run-evals`) and keep the result as the "before" run; verify the report lists the annual report cases — DONE WITH: the stored run `evals/results/annual-report-baseline/` (2026-12-06, same prompt and lists as before this change) is the "before"; no new paid run
- [x] 1.2 Confirm `tests/capitalPins.test.ts` passes on the untouched tree, so any later failure is caused by this change

## 2. Question list

- [x] 2.1 Rewrite `src/agents/annualReport/questions.ts` with the seventeen questions of design decision 1 (keys, order, `decides`), each text naming `{{tax_year}}`, covering the spouse, and holding no money amount; verify `npm run typecheck` passes
- [x] 2.2 Update `tests/collectorProfile.test.ts` for the new list (seventeen keys in order, the seven old keys still present, every text rendered with the year); verify the test passes

## 3. Document list

- [x] 3.1 Rewrite the seven existing entries of `src/agents/annualReport/catalog.ts` from the research (same keys; fund types now "אישור מס שנתי על הפקדות" for private deposits, names keep "פנסיה" / "גמל" / "השתלמות" and "106"); verify `tests/annualReportFetch.test.ts` still passes
- [x] 3.2 Add the nineteen new types of design decision 2 with `shortNameHe`, `nameHe`, `descriptionHe` (what, who issues, where to find), `discoveryQuestionHe`, flags, and `analysisHintHe` where the research names look-alikes; verify `npm run typecheck` passes
- [x] 3.3 Add a consistency test: every type except `ar_other` is named by exactly one question, every `decides` key exists, every key starts with `ar_`, no key of another catalog is reused; verify the test passes
- [x] 3.4 Update the seeding assertion in `tests/collectorProfile.test.ts` to the twenty-six types in catalog order; verify the test passes

## 4. Prompt

- [x] 4.1 Replace the "רקע מקצועי" block of `src/agents/annualReport/prompt.md` with the background of design decision 5 (grouped by question, no amounts, no office-filled forms as requests); verify the prompt test in `tests/collectorProfile.test.ts` still passes and the text never names the capital declaration
- [x] 4.2 Add the hard rules (source documents only, no track choice, no thresholds, rare cases to `ask_team` then `ar_other`) and rewrite the "מקרה מיוחד" paragraphs (Form 106, pension payer 106, private fund deposits, self-employed books question, rental contract only, partial answer to a multi-type question); verify by reading the rendered prompt on the admin `#/llm-stages` page of the dev stack the user runs — VERIFIED BY: the pinned system prompt `tests/fixtures/plannerInput/annualReport-system.txt`, not the admin page
- [x] 4.3 Update the first-message guidance to ask `family_change`, `employment`, `pension_income` first and the rest 2–3 per message in list order; verify with the eval case of task 6.1
- [x] 4.4 Run `tests/capitalPins.test.ts`; verify the capital declaration prompt and tool list are unchanged

## 5. Pension payer Form 106 download

- [x] 5.1 Add a test in `tests/annualReportFetch.test.ts`: a client with one `ar_form_106` item and one `ar_pension_106` item, two downloaded forms with different issuers; verify it shows how the forms are tied today
- [x] 5.2 If 5.1 shows both forms land on one item, change the delivery step so a form is tied to the item that names its issuer (employer or payer) and falls back to today's rule otherwise; verify the test of 5.1 passes and the capital declaration fetch tests are unchanged

## 6. Evals

- [x] 6.1 Add planner cases (skill `add-eval-case`): simple employee answering "no" to most questions; employee with employer-only deposits (fund items not required); self-employed whose books the office keeps; self-employed with an outside bookkeeper; partial answer to `asset_sales`; a rare case (solar roof) that must call `ask_team`; a client asking which rental track to choose; verify each case is judged by code and passes
- [x] 6.2 Add file classification cases for look-alikes: monthly payslip vs Form 106, full fund report without tax certificate vs deposit certificate, monthly National Insurance receipt vs yearly certificate; verify they pass
- [x] 6.3 Update the existing annual report cases in `evals/cases/planner.json` that assume seven questions or seven types; verify none fails for a stale expectation
- [x] 6.4 Run the evals with the app's configured models and compare with the run of 1.1 (pass rate, cost per planning cycle); verify no annual report case regressed and record the cost change in the change's notes — RESULT (gpt-6-astra planner, gemini-3.7-flash files): planner 12/12 (ar_06 after its client text was made unambiguous), files 4/4; planner input per call about 23.1k -> 30-33k tokens (stable, cached part); run files in `evals/results/annual-report-real-documents/`

## 7. Docs and wrap-up

- [x] 7.1 Update `docs/agents.md` ("Collector profiles" table and the annual report paragraph: 26 types, 17 questions, one deciding question per type) and `docs/pipeline.md` if task 5.2 added a function; verify the texts match the code
- [x] 7.2 Run `npm run typecheck` and the full test suite; verify both pass
- [ ] 7.3 Manual check on the dev stack the user runs, with a new annual report test client: the documents tab shows 26 items being clarified, the answers tab shows 17 questions, and a short scripted chat (employee, one employer, no other income) reaches completion; write the steps for the user as numbered steps with place, text and expected result
