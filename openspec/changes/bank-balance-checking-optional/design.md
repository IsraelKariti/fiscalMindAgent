## Context

See proposal.md for the reason. The facts that shape the approach:

- A bank balance document declares three fields in `documentTypes/bankBalance.ts`: `account_number` (required), `current_account_balance` (required), `deposits_balance` (optional, lower bound 0).
- `typeFieldsCheck` in `verifyChecks.ts` fails when a required field is null. It also accepts an "at least one" group (`anyOf`); the three savings types and the vehicle type use it. The bank type does not.
- `current_account_balance` is read only by this check. No other code uses the value (no proven fact, no summary, no planner rule).
- In the real case the model answered `current_account_balance: null` and `deposits_balance: 0`. So the model already leaves the field empty when the document prints no checking balance. Only the check is wrong.
- The prompt of the type is one fixed text in the same file. Its line for the field says today that zero and negative values are valid, and says nothing about a document with no checking balance. The request built from the prompt is pinned by `tests/fixtures/extractionCalls/bank_balance.json`.

## Goals / Non-Goals

**Goals:**

- A correct bank document of an account with no checking balance passes the check.
- The model keeps reading the checking balance on every document that prints one.

**Non-Goals:**

- No new field for a loan balance on the bank type. Loans and mortgages have their own items and types.
- No re-check of files rejected before this change.
- No change to the catalog text of the bank balance item (`catalog.ts`), so the planner's input and its stored texts do not change.
- No fix for the second file of the same client (3 Dec), which was rejected because it prints no owner name. That rejection is correct.

## Decisions

**1. The field becomes optional, with no "at least one balance" group.**
`current_account_balance` gets `required: false`. `verify` keeps calling `typeFieldsCheck(answer, ctx, FIELDS)` with no group.

Alternative considered: a group of `current_account_balance` and `deposits_balance`, as the savings types do. The real file would pass it, because the model returned `deposits_balance: 0`. But the prompt tells the model to return null for the deposits when the document shows none, so a loan-only account of another bank can come back with both fields null and fail again. The group would repeat the same bug for the next bank.

What then stops a wrong document: the expected-type check (the prompt already says that a transactions printout without a 31.12 balance is not accepted), the owner identity checks, the 31.12 as-of date and the required account number.

**2. One prompt line changes: the line of `current_account_balance`.**
New text adds two rules: return null when the document prints no checking balance (for example an account opened only for a loan), and do not fill the field from a loan balance, a deposits balance or a total. The rule that zero and negative values are valid stays.

Alternative considered: change only the check and leave the prompt. The model already returns null in the real case, but the prompt does not tell it to. A model that feels the field is expected may put the loan balance there. The line makes the wanted answer explicit.

The paragraph of accepted forms in the prompt and in the catalog is not changed. It lists the document forms, and a short annual report is already one of them.

**3. The eval case uses a new synthetic PDF, not the client's file.**
The client's file holds real names and id numbers, so it is not copied into the repository. `evals/make-files.ts` gets one new page in the shape of the Hapoalim short annual report: two owners with ids, account 703 - 204418, the 31.12.2025 date, a housing loans part, and no checking balance line. The case expects `current_account_balance: null` and a passing verdict.

## Risks / Trade-offs

- [The model fails to read a checking balance that is printed, returns null, and the document is approved without the value] → The value is not used after the check, so nothing downstream is wrong. The existing eval cases still expect the printed balances (0.03, 2,212.46, 45,210.50, 38,900, 18,402.75), so a model that starts to return null fails them.
- [The new prompt line makes the model return null more often] → The bank cases of the stage `file_content_extraction` show it at the next evals run. The owner decided (2026-12-14) not to run the evals as part of this change, so this risk is not measured before the deploy.
- [A bank document with no balance at all is approved] → Accepted. The expected-type check decides if the document is a balance document; the field check no longer does.

## Migration Plan

No data change. Deploy as usual: push to master deploys the sandbox, then the production deploy. Rollback is a revert of the commit.

After the production deploy, the item of the real client is still rejected. It is approved when the 1 Dec file is sent again.
