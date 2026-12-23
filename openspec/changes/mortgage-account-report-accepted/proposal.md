## Why

A client of the declaration of capital agent sent the yearly report of their Discount bank account. The report shows the housing loans of the account with their balance at 31.12.2025 (449,663.28). The planner tied the file to the mortgage item, the `file_content_extraction` call read the balance, and still answered "not the expected document": its instructions say a regular account report does not cover a mortgage and a separate confirmation is needed. The agent then asked the client for a mortgage confirmation the office does not need.

The model followed the rule. The rule is wrong, and it is written in six places that four stages read. The owner decided: an account report that shows the mortgage is enough for the mortgage item.

## What Changes

- A bank account report (a year-end balances confirmation, a balances summary, or the yearly report of the account, short or detailed) that shows the mortgage of the account — a line or a part named housing loans or mortgage, with a balance at 31.12 of the tax year — is an accepted document for the mortgage item (`mortgage_balance`).
  - The `file_content_extraction` call reports it as the expected type, reads the housing loans balance into `principal_balance`, and says in the actual kind that the file is an account report.
  - The balance is taken as printed, also when it is one total for several housing loans, when it prints no loan number, and when it holds interest and linkage beside the principal.
  - An account report that shows no housing loan is still refused for the mortgage item, also when it shows other loans.
- The agent does not ask for a separate mortgage confirmation when the client's bank file shows the mortgage. The planner ties that one file to the bank item and to the mortgage item. It asks for a mortgage confirmation or an amortization schedule only when the bank file does not show the mortgage, or when the check refused the file for the mortgage item.
- Every copy of the old rule is replaced, so the four stages say the same thing:
  - the description and the recognition guidance of `mortgage_balance` in the catalog, and the description and the recognition guidance of `bank_balance` (which also says the mortgage needs a separate confirmation);
  - the fixed copies of those texts inside the `file_content_extraction` instructions of the mortgage type and of the bank type;
  - the mortgage sentence of the `questionnaire_schema_mapping` instructions (a mortgage is still its own list item, also in the bank of the client's account);
  - the bank and mortgage lines of the `proven_facts` section of the planner system prompt.
- The Hebrew label of `principal_balance` becomes "the mortgage balance at 31.12", because the value may now hold more than the principal. The key of the field does not change.
- One code rule changes: a file the classifier named a bank balance may be tied to a mortgage item that names no bank. Today code refuses that tie because the two types differ. A mortgage item that names another bank than the file is still refused.

Not in this change: the annual report agent (it has no mortgage item), the classifier's document type of an account report (it stays `bank_balance`), a mortgage item that the planner creates in the same turn and names the bank file for, and the same "types differ" refusal for the securities item and the loan item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-extraction`: a new requirement — the mortgage balance may be read from a bank account report that shows the mortgage, and the texts of the classifier, the questionnaire mapping and the planner say so; the agent asks for no separate mortgage confirmation in that case.
- `unlisted-files`: the requirement "Code compares the company of the file with the company of the item" — a tie between a file of the bank balance type and a mortgage item that names no company is accepted on the type agreement, like a file of the mortgage type.

## Impact

- Prompt texts: `src/agents/declarationOfCapital/catalog.ts` (`mortgage_balance`, `bank_balance`), `documentTypes/mortgageBalance.ts`, `documentTypes/bankBalance.ts`, `formIntakeCall.ts`, `prompt/proven_facts.md`. The planner system prompt changes, so its cached prefix is rebuilt once after the deploy.
- Code: `src/agents/declarationOfCapital/fileTies.ts` (the type agreement of a tie), listed in `docs/pipeline.md`.
- Tests: `tests/fileTies.test.ts`, and the pinned texts of `tests/fixtures/` (the extraction calls of the mortgage and bank types, the capital system prompt, the capital pins, the planner input pins).
- Evals: one new synthetic bank report that shows a housing loan, with code-judged cases for `file_content_extraction`, `file_classification` and `planner`. A paid run needs the owner's yes.
- No migration, no API change, no change to stored data. An item the check refused before this change is not repaired by it.
