## Why

A bank document fails the check when it prints no checking balance. Some bank accounts have no checking balance to print: the bank opens the account only to hold a loan. The document of such an account is correct, and the check rejects it every time.

Real case (production, 1 Dec 2026): a client sent the Bank Hapoalim short annual report of a joint account. The account exists only for a housing loan. The check read the account number, the 31.12 date and both owners, and one owner is the client. The file was rejected with the note `השדה "יתרת עו"ש ליום 31.12" לא נמצא במסמך`. The accountant confirmed that the document is the right one.

## What Changes

- The checking balance (`current_account_balance`) of a bank balance document becomes optional. A document that prints no checking balance no longer fails `type_fields`.
- The account number stays required. A bank document without an account number still fails.
- The instruction line of the checking balance, in the prompt of the `file_content_extraction` call for bank balance items, says when to return null: the document prints no checking balance. It also says not to fill the field from a loan balance, a deposits balance or a total.
- The trace still lists the field. When it is empty, the check shows `יתרת עו"ש ליום 31.12: לא נמצא`, as it does today for an empty optional field.
- Not changed: the other checks of a bank balance document (legibility, expected type, owner identity, the 31.12 as-of date), the rule that a zero or negative checking balance is valid, the rule that a negative deposits balance fails, the answer schema, the item's text for the client and for the planner.
- Not changed: files that were rejected before this change are not checked again. The client's file of 1 Dec stays rejected until the file is sent again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-extraction`: in the requirement "First set of typed fields", the bank balance field `current_account_balance` changes from required to optional, with three new scenarios.

## Impact

- `src/agents/declarationOfCapital/documentTypes/bankBalance.ts`: the field declaration and one prompt line.
- `tests/documentTypes.test.ts` and the stored request `tests/fixtures/extractionCalls/bank_balance.json` (it holds the prompt text).
- Evals: one new synthetic PDF in `evals/make-files.ts`, one new case in `evals/cases/file_content_extraction.json`. No evals run as part of this change (the owner's decision); the new case is judged at the next run of the stage `file_content_extraction`.
- Docs: `docs/agents.md` (the line that lists the bank balance fields), `evals/README.md` (the list of extraction cases).
- No migration. No change to the planner's input, to the WhatsApp flow or to the screens.
