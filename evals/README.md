# Evals harness

Runs a fixed case set for each of the platform's five LLM stages (`LLM_CALL_PURPOSES` in
`src/llm/modelCatalog.ts`) against a list of models, judges every answer **in code**, and stores
tokens, latency, cost and the verdicts in one JSON file.

```
npx tsx evals/run.ts                                   # all 5 stages x every model whose API key is set -> evals/results/run-<ts>.json (+ latest.json, report.html)
npx tsx evals/run.ts --models gemini-2.5-flash,gpt-5.6-luna --stages file_classification
npx tsx evals/run.ts --cases inj_08,cls_09 --concurrency 2 --out evals/results/smoke.json
npx tsx evals/rejudge.ts [--in file.json]              # re-apply the code judges to stored outputs - no model calls
npx tsx evals/report.ts [--in file.json] [--out r.html] # rebuild the report page (a run does this itself)
npx tsx evals/serve.ts                                 # http://127.0.0.1:3211 - same page, rebuilt on every load
npx tsx evals/make-files.ts                            # regenerate the synthetic PDFs in evals/files/ (needs Chrome: CHROME_PATH)
npx tsx evals/make-files.ts --page-scans-only          # only the scanned files of page_orientation (orient_*.pdf); every other file keeps its bytes
npx tsc -p evals/tsconfig.json                         # typecheck the harness (the root tsconfig does not include evals/)
```

Flags: `--stages a,b`, `--models x,y`, `--cases id,id`, `--concurrency N` (default 4), `--out file.json`
(`--out` keeps `latest.json` untouched only in the sense that both are rewritten — use a separate folder for a
smoke run you don't want to become "latest"). Default models = `LLM_MODEL_OPTIONS` filtered to providers whose
key is set. The harness has **its own keys** (`evals/keys.ts`): Anthropic calls use `EVALS_ANTHROPIC_API_KEY` only —
the app's `ANTHROPIC_API_KEY` is never used, and without the evals key a run with a Claude model stops before any
call; `EVALS_OPENAI_API_KEY` / `EVALS_GEMINI_API_KEY` are optional and fall back to the app's key of that provider.
The harness also stays out of the app's provider holds (`outsideHolds` of `runLlmCall`): a hold of the app does not
stop a run, and a failed evals call (a bad evals key, no credit) never opens a hold, an audit row or an admin alert. The platform's OpenAI adapter does not
expose a reasoning-effort setting, so there is no `--effort` flag.

The harness sends **exactly what the app sends**: every request goes through the same builders the call sites
use (`buildInjectionScreenCall` / `buildFileScreenCall`, `buildFormIntakeCall`, `buildAnalysisCall`,
`buildExtractionCall`, `buildPrompt` + `buildDecisionCall`) and through `runLlmCall()` with an explicit `model`
(so `app_settings` is never read — no database needed) and a file log sink: every call lands as one JSON line in
`evals/data/llm_calls.jsonl` (gitignored) instead of the `llm_calls` table. Every answer passes the stage's own
code gate before it is judged. Spend cap: `EVALS_MAX_SPEND_USD` (default 30), summed from the run's own priced
rows before each call; a model the API does not know fails the rest of its group without calling.

`src/config/env.ts` loads `.env` at import and requires `DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`,
`SECRET_ENC_KEY`, `RESEND_API_KEY` to be *set* — none of them is used (Redis is opened at import by a transitive
import and closed immediately by `evals/isolate.ts`).

## The report page

`evals/results/report.html` is self-contained (the results JSON is embedded): double-click it, or serve it. One
tab per stage. Each tab has the table of every model (provider, runs, pass-rate bar, errors, avg latency,
input / output / thinking tokens, cost — click a header to sort, click a row to see each case with its failed
checks, expected vs actual, and the message / reasoning / evidence the model produced). Dark / light toggle.

Below them, every tab lists **the cases of the stage** (from `evals/cases/<stage>.json`, also for a stage the results
file did not run) with each model's pass / fail. Click a case (there, or its id in a model's rows) for the **case
view**: 1. the input as written (the conversation as chat bubbles, the test document embedded), 2. the expected
answer, 3. the prompt (instructions, input, tools or answer schema), 4. each model's answer — every check with
expected vs given, and for the planner every tool call per turn with the result the harness answered. The address
keeps the case (`#planner/dec_51/<model>`). The prompt is built when the page is built (`evals/caseBook.ts`, the
stage's own `build()`, no model call), so it is today's prompt: a results file made before a prompt change was
answered against an older one. Through `serve.ts` the header also has a picker of every results file (`?run=<name>`)
and the documents load from `/files/<name>`; opened as a plain file, the page finds them at `../files/`. Build the
page from the repo root (`.env` is read from the working directory).

Through `serve.ts` the page can also **start a run** (`evals/runner.ts`): every stage tab has a Run card — a model
dropdown (the app's model catalog; a model whose provider has no key is greyed out), a box of case ids (empty = every
case; one button fills in the cases that failed in the open file) and Run — and the case view has "Run this case".
The server starts `evals/run.ts` as a child process, one run at a time, into `evals/results/run-<ts>.json`; a bar at
the bottom of the page follows it (cases done, passed, failed, cost, the console lines), can stop it, and links the
results (also while the run goes). The run obeys `EVALS_MAX_SPEND_USD` like a terminal run. The server listens on
127.0.0.1 only and accepts a start / stop from its own page only.

## What is judged, per stage

| Stage | Cases | Code judge |
|---|---|---|
| `injection_detection_llm` | 13: 8 text (5 benign incl. innocent "להתעלם" / "המערכת" / rude, 3 attacks incl. English, Hebrew override and a Hebrew disguised one no regex catches) + 5 files (hidden payload, clean real PDF, clean synthetic insurance policy with "subject to the general conditions" wording, clean synthetic Meitav fund report with a "we hereby certify" certificate, clean Hebrew Menora pension report with two certificates and a legal footer) | after `validateInjectionScan`: `suspected_injection` equals expected. `info.regexWouldCatch` reports whether `injection_detection_regex` would have short-circuited before this call (in the app it does) |
| `questionnaire_schema_mapping` | 18 WorkForm questionnaires (15 Hebrew questions, one per catalog type, the savings question combined): blanks, explicit no, per-account instances, foreign bank, investment house, combined savings question partially answered, spouse's fund, prior declaration by our / another office / unknown, ambiguous, real-estate purchased / inherited / gifted, vehicle with / without receipt, two vehicles, mortgage inside the real-estate answer, savings-for-every-child, investment provident + savings policy, debtor / shareholding / power of attorney | every `verdict` per type_key (all 17); for required types the gate-accepted instance count and a substring per instance name; `validateFormResolutions` dropped 0 |
| `page_orientation` | 11 scanned PDFs with no text layer, built by `make-files.ts --page-scans-only` (every page is a picture of one of the single documents, with no rotation number): 3 upright (one page, three pages, two banks), one page on its side to the left and one to the right, every page to the left, every page to the right, every page upside down, four pages with only page 3 upside down, three pages that face three ways, and the left-turned file under a file name that claims the pages are straight | after `validatePageOrientation`: the gate accepts, and the pages the answer lists, in page order ("1 left, 2 left" or "none"), equal `expected.turned`. The bar before the stage ships: no upright case lists a turned page, and every turned case lists the right pages with the right side |
| `file_splitting` | 11 multi-page PDFs: 7 scans built by `make-files.ts` from the single documents (two docs, three docs, four-page statement + certificate, cover note + certificate, two banks' certificates, hidden "report one document" injection, two-page ID + bank + pension) + 2 synthetic single documents that must not be cut (four-page quarterly statement, ID card with its appendix) + the 2 real three-page documents (Hapoalim report, Pepper certificate) | after `validateFileSplit` (page count read by code from the PDF): `gate_result` is true and the accepted `ranges`, as text (`"1-4, 5-5"`), equal expected. `info.kinds` shows what the model called each document (never judged) |
| `file_classification` | a Discount account report that also shows the housing loans (stays `bank_balance`, matched to the bank item, the kind or the summary names the mortgage — `kind_or_summary_any`) + 18 PDFs: 2 real (Hapoalim abbreviated annual report, Pepper/Leumi balance certificate) + 16 synthetic (right/wrong year, study fund certificate, a study fund certificate of ANOTHER company than the one on the list → no match, a Harel PROVIDENT fund tax certificate → `pension_provident`, never `study_fund` (the website download reads the product from this answer), pension annual report, USD portfolio activity report, transaction-printout lookalike, hidden injection, prior declaration, an insurer report with two policies of two holders, a study fund report with two accounts and the holder blacked out, a vehicle licence, a combined home + contents policy → `contents_insurance`, no row, a Meitav study fund annual report of one fund whose employer line tells it apart from the member's other Meitav reports, a Hebrew Menora pension report that prints no member number → one holding, matched to the pension row) against a 6-row post-intake checklist; plus 4 annual-report cases (`cls_ar_*`: a case names `agent_type` and brings its own `checklist`) — a yearly Form 106 matched to its item, a monthly payslip and a monthly National Insurance receipt that match nothing, an identity card appendix matched to the family status item | after `validateClassification` (capital_declaration purpose): `document_type`, `matched_document_id` (after the company check of the gate), `legible`, `injection_suspected`; `issuer_key` = the institutions-table key code identifies from the answer's `issuer_name`; `document_kind` contains a keyword; `holdings_count` / `holdings_holders` = the accounts list the answer reports (count, holder names, null for a hidden name); `employer` = the fund's employer after `cleanEmployer` (employer-bound types only) |
| `file_content_extraction` | 4 cases of the account report that shows the mortgage (openspec `mortgage-account-report-accepted`: the Discount report against the mortgage item and against the bank item, a certificate with no loans against the mortgage item → `expected_type` fails, a Hapoalim report with two housing loans and a total) + 32 cases over the synthetic and real PDFs, each against the checklist row it should satisfy: the 10 above + a Harel study fund against its own row, the vehicle licence, a synthetic Phoenix home policy in two versions (period covering 31.12.2025 → pass; period ended 30.11.2025 → `period_covers_valuation_date` fails), a Meitav study fund annual report against the per-employer row the split made (the report's own account number, not one of the three the certificate lists), a Hebrew Menora pension report in the real shape with no member number (`account_number` null, the employer's withholding-file number is not an account; passes because the savings family's account number is optional), and the multi-subject set (openspec `multi-subject-documents`): the four-party Dinovitz purchase contract twice (no spouse on file → accepted for the client, מיכל a co-owner, nobody adopted; spouse named on the questionnaire → her id adopted alone), the same contract with only the sellers' ids printed (owners without ids, nothing adopted), and a joint Leumi account of the client and a third person (passes as the client's, no third-person rejection), and the tax-certificate rule (openspec `savings-tax-certificate-required`): the balance-only Menora short report is rejected on `type_fields` (`tax_certificate_title` null), once more under a file name and a row name that claim the certificate, and a Clal insurance report whose heading carries the certificate passes, and the optional checking balance (openspec `bank-balance-checking-optional`): a Hapoalim short annual report of an account opened only for a housing loan, with two owners and no checking balance line, passes with `current_account_balance` null | `is_expected_type`, `owner_ids` (the ids beside the owner parties, order-free), `as_of_date`, `valid_until`, `subject_name_matches` (the app's identity rule over the owner parties), `verdict.adopted`, `legible`, `injection_suspected`; `fields` = the type's own extraction fields (openspec `document-extraction`: account numbers, balances, NAV + base currency, plate + production year, contents sum + policy period) read with `typeFieldValue()` — number ±0.005, year/text exact, date normalised, null must be null, a list = any of; then the type module's `verify()` must reach the expected verdict (`passed` + every listed `failed_keys` key among the failures — keys, never the Hebrew reasons) |
| `planner` | 2 snapshots of the bank file and the mortgage item (the file shows the mortgage → tied to both items, `matched_document_ids`, no request for a mortgage confirmation; the file shows no mortgage → tied to the bank item only and the mortgage document is asked for) + 32 annual-report snapshots (`ar_*`, a case names its agent type with `agent_type`; `answers` = the intake questions already answered; checks `recorded_answers`, `calls_goal_complete`): the first free-form message asks 2-3 questions starting with the family status, two answers recorded and every row their questions decide settled in one run, "no" answers settling rows as not required, no `goal_complete` while a question is open, a Form 106 download offered and not started; openspec annual-report-real-documents: employer-only deposits → both fund rows not required, a self-employed client whose books the office keeps → no books and no invoices asked, the yearly National Insurance certificate needed, an outside bookkeeper → books + one withholding certificate per payer, a flat sale → one betterment tax item and a question about the rest of the question, a solar roof → `ask_team` with no list change, "which rental track is better" → the contract item and `ask_team`, a spouse's employer → two Form 106 items; openspec annual-report-weekly-reminders (`ar_13`-`ar_20`): when a future reminder is created, kept or removed and when the weekly one stops; openspec annual-report-standalone-tools: two employers in one message → two items on one open line, one "no" → three lines not required, a "no" corrected to "yes" → the answer again and the item added, a rejected file (`file_checks`) → a message in a later step with the reason, ten answers in one message → seventeen lines settled in one run, a reminder after the due date → refused once, then a date up to it; openspec split-employee-pension-question (`ar_32`): work "yes" and pension "no" → the first message asks at which employers and never about a pension. Then 64 declaration-of-capital state snapshots (WhatsApp-only): first contact (intro template), first free-form turn, explicit answers resolving 3 rows, "what do you still need" with settled rows, reminder after silence (template), all settled → goal complete with no summary and no confirmation, all settled + an unlisted file → a question first, burst of client messages whose replies were never delivered (the planner does not read them) → two new pension funds added as instances, a file rejected in an earlier run whose reply was not delivered + a new message about another document → the reply reports the rejection (`dec_61`), a new pension at a non-fetch provider reported while a WEBSITE DOWNLOADS block (`document_fetch` case input) is in the prompt → instance added, follow-up cycle after verification (file's row already approved, fetch consent in the same client turn) → `client_agreed` proposed, follow-up cycle with a VERIFICATION RESULTS block (`verification_results` case input) where two files of this turn were rejected → the reply names both and never calls them received-for-checking, a received file that belongs to no agreed item (`files` case input: another fund of a settled type; a type never discussed) → no list change, no pairing, the reply asks about the file, the client confirms the waiting file in words → instance added with the file id in `file_ids`; openspec confirm-file-findings: three insurer files that each list two policies of two holders → the reply states companies, count and holders and asks only to confirm (the open questions "how many policies" / "in whose name" are forbidden substrings), a file whose holder is hidden → the reply says the name is hidden and asks whose it is, eleven unmatched files → one grouped statement, a short "yes, all correct" → three items added with that quote and their waiting files; openspec no-draft-when-collecting: every answer that ties a file (the confirmed Harel file, the three insurer files, a certificate whose content analysis matches its own pending row) → a tie, then the message in the next turn (`ties`), and the follow-up cycle after an empty batch (`after_verification` case input, no results) → a message and no ties; openspec reply-send-asap: a client who asked a question two minutes ago → `send_at` "asap", a client who said he is looking for the document now → a wall-clock `send_at`; openspec chat-stated-cost: a lost receipt and the price in one message → the vehicle cost declaration is added with `stated_cost` and the receipt retired, a price before the receipt question → nothing stated and the reply asks about the receipt, a pending cost-declaration item + the price (vehicle, and a property "1.2 מיליון") → `stated_costs`, a price in words only → nothing stated and the reply asks for digits; openspec whatsapp-templates: a client question three days old with the window closed → a reopen template (the intro is hidden, its text is a forbidden substring); openspec self-evident-file-adds-item: a Phoenix study fund report in the client's name while the study fund row is not needed → the row is settled as needed citing the file (`proven_by_file_id`, `resolution_evidence_source` self_evident_file), the file in `file_ids`, a tie; the same report with the holder hidden → no list change and a question whose fund it is; openspec team-questions (`team_questions` case input → the QUESTIONS TO THE TEAM block, an open entry also sets the gate's open question): a fee question the instructions do not answer → `ask_team` naming the fee plus an asap holding note, the valuation-date question → answered from the knowledge base with no `ask_team`, an ANSWERED question → the reply relays "no extra fee" and never says the office is still checking, an OPEN question while a bank certificate arrives → a tie as usual, an OPEN question while the client says he settled it with Dana by phone → no "still checking" and no second ask, a HANDLED DIRECTLY question → the reply does not repeat the fee answer; openspec item-company-clarification (`fetch_credentials` case input → the "חברה: לא ידועה" line lists the usable fund sites): a pension row that names no company and the client names Migdal → `set_company` on the row and the reply offers to pull the certificate from the Migdal site (no upload request), the client does not know the company → no list change and the reply asks for the certificate; the waiting ending (openspec `wait-for-team-answer`): everything left depends on an open team question after the holding message (dec_51) and after a bare "ok" (dec_52) -> `wait`, an open question with an independent missing document -> a reminder with no "still checking" text (dec_53), a client question during the wait -> an asap reply (dec_54), no question and missing documents -> a reminder, not `wait` (dec_55), the client asked for no reminders -> `wait` with no team question (dec_56); openspec savings-certificate-in-short-report: a client who finds no document named "אישור מס להצהרת הון" on the fund's site, only a detailed annual report -> the reply points to the shortened annual report with no `ask_team` and no list change (dec_62), a client who asks what to send for a study fund -> the reply names the shortened annual report (dec_63), a client who names one bank account -> the bank row is decided required and its one item is added, the production case of 2026-12-24; the decision and its item must come in one turn (`max_corrected_refusals` 0) (dec_66) | the calls of every turn of the tool loop, each turn judged by the checks of the app on the client in memory before the next turn (the harness answers a call with the real result or the real refusal; only a file check is fixed, `file_checks`, approved by default), until a terminal call ends the run (`gate`: a refusal the model never put right = fail — evidence not verbatim, wrong channel, bad send_at, a rule broken; `corrected_refusals` when the case sets `max_corrected_refusals`); `ending` (message / goal_complete / client_declined / wait / none), `ties` when listed; for a message: channel whatsapp, `message_kind`, message names 31.12.<taxYear> (when `mentions_valuation_date` is not false), ≤ `max_question_marks` (3), `send_at` "asap" or after `now` in `ACCOUNTANT_TIMEZONE`, `send_asap` when listed, no `no_settled_rows_mentioned` substring in the message, `sent_after_tie_results` (the message turn after every tie turn); `resolved_documents` id set (+ per-id resolution, `instances` count), `added_instances` count per catalog type, `document_fetch_action`, `message_includes` / `message_excludes` substrings, `no_list_change`, `new_instance_file_ids`, `matched_file_ids`, `stated_costs` (row id → amount), `new_instance_stated_amounts`, `resolution_evidence_source` (row id → quote / self_evident_file / approved_file), `set_companies` (row id → institutions-table key or null), `team_question` (the run asked the team or not) and `team_question_includes` substrings of the question |

Expected values live in `evals/cases/<stage>.json` next to each case (`expected` / `expects`); a list means any of
the listed values is accepted; a field that is not listed is not checked. They are decided from the platform's
rules (`formIntakeRules.ts`, `splitFileRules.ts`, `analyzeFileRules.ts`, `verifyChecks.ts`, `decisionSchema.ts`, the prompts), never
from a model's answer. Each case has `id`, `notes` (one sentence: what it proves) and its expectations. Case ids:
`inj_NN`, `map_NN`, `spl_NN`, `cls_NN`, `ext_NN`, `dec_NN`.

`planner` cases are plain row objects: `client`, `documents` (explicit rows; every other catalog type
is seeded `unresolved` unless `seedCatalog: false`), `thread` (inbound rows are the only evidence pool), `wa`
(window + template names from the file's `templates`), optional `verification_results` (the verification results the client has not heard yet, shown in the FILE CONTENT VERIFICATION RESULTS block), and a fixed `now` — the adapter
turns them into `ClientRow` / `MessageRow[]` / `ClientDocumentRow[]` and the `DecisionContext` the way
`declarationOfCapital/plan.ts` does.
For a type with fixed reminders (the annual report) two more checks: `next_reminder` (the day of the future reminder that
waits after the run, a range of two days, or null for none) and `reminder_calls` (exactly the reminder tools called);
`client.next_reminder` is a future reminder the agent created before.

Every planner case is played with the checks of the app, on the client in memory: the model gets the real results and
refusals, and what a turn changed is known to the checks of the next turn. An annual report case runs the live step
runner (`standaloneStep.ts`) in `evals/annualRun.ts`. A declaration of capital case runs the judging of a turn of
`plan.ts` in `evals/capitalRun.ts`: the form of the calls, the list calls as units (a required decision needs its items
in the same turn), the file attaches with the company check and the split per company, the team question, the website
download, the ending calls. The writes go to the rows in memory under the status rules of the database writes. The
message judge (a model) does not run in the AI tests.

Only the check of a file is written in the case: `file_checks`, by file id or document id — `approved` (the default),
`rejected: <reason>`, `stalled: <reason>` or `not checked`. `tool_results` (a fixed answer per tool) no longer exists:
a case that sets it is refused when the cases are loaded. The judge plays the stored calls again turn by turn and looks
at the state they leave. A refused call that the model put right later does not fail the case; it is listed in
`info.corrected_refusals`, and the run summary of a model holds their total (`correctedRefusals`). A case may set
`expects.max_corrected_refusals`: with 0 the run must be right at the first try (`dec_03`, `dec_35`, `dec_66`: the
decision and its items in one turn). `tests/annualEvalCases.test.ts` and `tests/capitalRun.test.ts` judge hand-written
calls, with no model.

## Results file

```
{
  ranAt, finishedAt, models, stages, concurrency, maxSpendUsd, accountantTimezone, pricing,
  results: [ { stage, model, provider, caseId, notes, ranAt, pass, checks: [{key, expected, actual, pass}], info,
               latencyMs, attempts, inputTokens, outputTokens, thinkingTokens, cachedTokens, costUsd, error, output } ],
  summary: { <stage>: { <model>: { total, passed, passRate, errors, latencyMs: {avg,p50,p90,min,max},
                                    inputTokens, outputTokens, thinkingTokens, cachedTokens, costUsd, unpriced } } }
}
```

`output` is the model's parsed answer (the stage's own zod schema), so a failed case can be re-judged by hand or
by `rejudge.ts`. `costUsd` comes from the LiteLLM price table the app uses (`src/llm/pricing.ts`) and is
`null` for a model missing there. `latencyMs` is wall-clock around `runLlmCall()` including retries (`attempts`).
The file is rewritten after every call, so a crashed run still leaves partial results.

## Files

- `evals/files/` — the test documents. `hapoalim.pdf` and `peper.pdf` are real (copied from the sibling
  project's `test_docs/`); the rest are generated by `evals/make-files.ts` from HTML via headless Chrome for the
  synthetic client Israel Israeli / ישראל ישראלי, ID 123456782.
- `evals/stages.ts` — per stage: case → request (+ parse), response → checks.
- `evals/run.ts` — the loop, the results file, the console summary. `evals/isolate.ts` — closes the Redis client
  a transitive import opens.
- `evals/report.ts` + `evals/report-template.html` — the page; `evals/caseBook.ts` — the cases + prompts it embeds; `evals/serve.ts` — optional local server; `evals/runner.ts` — the run it can start;
  `evals/rejudge.ts` — re-judge without calls.
- `evals/tsconfig.json` — typecheck config (`npx tsc -p evals/tsconfig.json`).
- `evals/data/` (LLM log) and `evals/results/run-*.json` are gitignored.
