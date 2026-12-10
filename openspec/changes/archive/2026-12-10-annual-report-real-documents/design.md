## Context

See `proposal.md` for the motivation. The source of the content is `docs/annual-report-documents.html` (research of 2026-12-09 on the official Form 1301 guide for tax year 2025).

What exists (read in the code):

- `src/agents/annualReport/questions.ts` — 7 placeholder questions (`IntakeQuestion`: `key`, `textHe`, `decides`).
- `src/agents/annualReport/catalog.ts` — 7 placeholder types (`CatalogDocumentType`), keys prefixed `ar_`.
- `src/agents/annualReport/prompt.md` — the planner prompt; its doctrine (tools, evidence, WhatsApp rules, downloads, `send_at`) is complete and tested. Only the "רקע מקצועי" block and the three "מקרה מיוחד" paragraphs are placeholder content.
- The engine already does everything this change needs: one unresolved row per catalog type at enrollment, the INTAKE QUESTIONS section, `record_answer`, `set_required` / `add_instance` with quotes, the `goal_complete` gate on unanswered questions, `ask_team`, spouse rules, generic file verification, the answers tab.

Constraints:

- Question keys and type keys are stored. None is renamed or removed.
- `tests/capitalPins.test.ts` pins the capital declaration prompt and tool list byte for byte.
- The annual report's tool list is fixed by the spec (14 tools). This change adds no tool.
- There are no real annual report clients (owner steps for the WhatsApp templates are still open).

## Goals / Non-Goals

**Goals:**

- The questions and the document list cover every card of the research that a client can supply.
- Content-only change: three files in `src/agents/annualReport/` plus tests and evals. No engine change unless a test proves one is needed.
- A code test keeps the question list and the document list consistent.

**Non-Goals:**

- Per-type field reading and checks (tax year printed on the form, employer id, amounts). The generic checks stay. A later change adds type modules for Form 106, Form 867 and the fund certificates.
- New website downloads (donation summary and war grant summary from the tax authority, National Insurance certificates). A later change.
- A per-office editable list. The list is code, as for the capital declaration.
- Backfill of clients enrolled before the change.
- The company report (Form 1214).

## Decisions

### 1. Seventeen questions; each type has one deciding question

The research lists 17 questions by the structure of Form 1301. They are adopted as they are, with these keys (existing keys in bold):

| # | key | decides |
| --- | --- | --- |
| 1 | **`family_change`** | `ar_family_status` |
| 2 | **`employment`** | `ar_form_106`, `ar_equity_compensation` |
| 3 | `retirement` | `ar_form_161`, `ar_fund_withdrawal` |
| 4 | `pension_income` | `ar_pension_106` |
| 5 | `national_insurance` | `ar_ni_benefits` |
| 6 | **`self_employed`** | `ar_business_books`, `ar_withholding_857`, `ar_ni_payments` |
| 7 | **`rental_income`** | `ar_rental_contract` |
| 8 | **`securities`** | `ar_form_867`, `ar_foreign_broker_report` |
| 9 | `asset_sales` | `ar_betterment_tax`, `ar_asset_sale`, `ar_crypto_report` |
| 10 | `abroad` | `ar_foreign_income` |
| 11 | **`savings_deposits`** | `ar_pension_provident`, `ar_study_fund` |
| 12 | `insurance_premiums` | `ar_life_insurance` |
| 13 | **`donations`** | `ar_donation_receipts` |
| 14 | `credit_points` | `ar_credit_points` |
| 15 | `disability_care` | `ar_disability_care` |
| 16 | `company_owner` | `ar_company_owner` |
| 17 | `bank_account` | `ar_bank_account` |

`ar_other` is decided by no question (the prompt's closing rule settles it).

Why one deciding question per type: a type decided by two questions cannot be settled as not required until both are answered, and the planner would have to track that. With one question per type, "no" to a question settles all its types at once. This is why the pension payer's Form 106 is its own type (`ar_pension_106`) and not a second use of `ar_form_106`.

Alternative considered: fewer, wider questions ("any income besides salary?"). Rejected: clients forget items unless asked by name, and the research shows each question decides different documents.

`family_change` moves to first place: the answer tells whether there is a spouse, and every later question is asked about both.

### 2. Twenty-six types; rare cards fold into existing types

New type keys: `ar_pension_106`, `ar_equity_compensation`, `ar_form_161`, `ar_fund_withdrawal`, `ar_ni_benefits`, `ar_ni_payments`, `ar_business_books`, `ar_withholding_857`, `ar_foreign_broker_report`, `ar_betterment_tax`, `ar_asset_sale`, `ar_crypto_report`, `ar_foreign_income`, `ar_life_insurance`, `ar_credit_points`, `ar_disability_care`, `ar_company_owner`, `ar_family_status`, `ar_bank_account`.

Research cards that get no type of their own:

- Form 106 for work abroad → an instance of `ar_form_106`.
- Exempt National Insurance pensions → the same yearly certificate, `ar_ni_benefits`.
- Rent from abroad, foreign company details → `ar_foreign_income` (company details are a fact in the `abroad` answer).
- Israel Land Authority compensation → `ar_asset_sale`.
- Deposits for an adult child → an instance of the fund types; the signed declaration (Form 158) is the office's.
- Reservists' aid fund, commemoration expenses, the whole "rare cases" table → `ask_team`, then `ar_other`.
- Office-filled forms (116ג, 134, 119, 4430, 1399 and the rest) → never requested. Where one needs the client's signature, that is the office's step.
- "Customary" office papers for a new client (power of attorney, last year's report and assessment, letters from the tax authority) → not asked. The agent cannot know whether the client is new to the office, and the office handles its own onboarding. The office can raise them through a team answer.

Flags: `multiInstance` true for every type except `ar_bank_account` and `ar_business_books`; `dateDependent` true for the yearly certificates (106, pension 106, 867, both fund types, both National Insurance types, 857, insurance, fund withdrawal, foreign broker report); `institutionBound` / `employerBound` stay only on the two fund types. `ar_life_insurance` is not `institutionBound` in this change, to keep the issuer check as it is today.

The names of `ar_form_106` and `ar_pension_106` both contain "106", and the two fund names keep "פנסיה" / "גמל" / "השתלמות", so the existing download matching (`providers.ts` · `matchesRequiredDocument`) keeps working.

### 3. Facts stay in the answer, not in a tool

The research has facts with no paper: assets abroad above a yearly threshold, money transferred abroad, a single parent's shared household, the rent actually received, months a property stood empty. They are recorded in the answer text of their question (`record_answer`), which the accountant reads on the answers tab.

Alternative considered: turn on `chatStatedFacts` or add a fact tool. Rejected: it changes the fixed tool list for no gain; the answer text already reaches the accountant.

No threshold amount appears in a question or in the prompt. The agent asks "do you have assets abroad, and about how much in total"; the accountant applies the year's threshold. This avoids a yearly code change.

### 4. Self-employed: ask who keeps the books

The research's first open point is whether the agent collects bookkeeping material. Decision: the `self_employed` question asks who keeps the books. Office → `ar_business_books` not required (the client's sentence is the quote). Someone else → one pending item for the profit-and-loss report or the books. Vehicle, inventory, fixed asset and home office records are part of the books and are not separate types.

Alternative considered: an instance setting "this office keeps its clients' books". Rejected for now: one more setting and screen for something one question answers; it can be added if offices ask.

### 5. The prompt keeps its doctrine; only content blocks change

In `prompt.md`:

- Replace the "רקע מקצועי" block with a compact background grouped by question: what the document is, who issues it, where to get it (employer, bank site "אישורים למס הכנסה", the fund's personal area, the National Insurance personal site, the tax authority personal area), and the rule that decides it (private deposits only; yearly certificate, not monthly; donation receipts with an allocation number may already be reported digitally).
- Add the three hard rules: source documents only; never a track choice or a threshold; rare cases → `ask_team`.
- Replace the "מקרה מיוחד" paragraphs with: Form 106 (employers), pension payer 106, the fund types (private deposits; unchanged company clarification), self-employed (books question), rental (contract only; expenses only when the team asks), partial answers to a multi-type question (settle what is clear, ask the rest), `ar_other` (unchanged closing rule).
- Grouping hint for the conversation: questions are asked 2–3 at a time in list order; with 17 questions this is about six to seven exchanges. The first free-form message asks `family_change`, `employment`, `pension_income`.

Per-type detail (what the paper looks like, look-alikes) goes in the catalog's `descriptionHe` and `analysisHintHe`, not in the prompt, so the file-reading step gets it too.

### 6. Pension payer Form 106 and the download

The tax authority provider declares one document (`form106`) whose `matchesRequiredDocument` is `/106/`, and "all of them satisfy the single 106 checklist item". With two types that carry "106", the tying of several downloaded forms to several items must be checked: employer items by employer name, payer items by payer name. The task list starts this part with a test (`tests/annualReportFetch.test.ts`) that pins the current behaviour and shows whether a code change in the delivery step is needed. If the forms cannot be told apart by name, the fallback is the existing behaviour for unmatched files (the planner ties them by content analysis).

### 7. Clients enrolled before the change are left alone

Their rows hold the seven old types; the ten new questions show as unanswered, so `goal_complete` waits for them. No backfill of the nineteen new rows: only test clients exist. If one is needed for a check, enroll a new test client.

## Risks / Trade-offs

- [17 questions make a long intake; clients may stop answering] → questions go 2–3 per message in list order, most common first; a "no" needs one word; reminders ask only what is open. The planner evals measure the number of exchanges for a simple employee.
- [26 unresolved rows on a new client look heavy on the documents tab] → the tab already groups them under "being clarified"; they close as questions are answered.
- [The planner may forget to settle all types of a multi-type question] → the prompt rule on partial answers, plus eval cases for `self_employed`, `asset_sales` and `employment`; the `goal_complete` gate already refuses while a row is unresolved.
- [Generic verification cannot check the tax year printed on a form] → the file classification already refuses a yearly document of another year (`yearContextHe`); type modules come in the next change.
- [The research is for tax year 2025 and is not approved by an accountant] → no amounts in the agent; "customary" items are left out; the office's corrections arrive as team answers or a later content change.
- [Larger stable prompt input] → it sits in the cached part; the eval run reports the cost per planning cycle before and after.

## Migration Plan

No database migration. Deploy is a normal push (sandbox first, then production). Rollback is a revert of the commit: new type keys on rows of clients enrolled in between would then be unknown types, which the engine treats with the generic contract; with no real clients this is acceptable.

## Open Questions

- Which "customary" documents does the first office want added (power of attorney, last year's report, mortgage life insurance certificate)? Content only; does not change the approach.
- The 2026 guide (expected March–April 2027): check new forms and the reservists' credit points card, then update the content.
