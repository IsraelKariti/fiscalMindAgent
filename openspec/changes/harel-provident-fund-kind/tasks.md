## 1. Account number from the runner

- [x] 1.1 Add the optional `accountNumber` field to `FetchedDocument` in `src/browserRunner/providerTypes.ts` and `src/agents/declarationOfCapital/documentFetch/types.ts`; verify `npm run typecheck` passes
- [x] 1.2 Fill `accountNumber` in `src/browserRunner/harel.ts` from the row's "פוליסה/חשבון" cell (null when the cell is empty); verify by reading the `docs.push` call and the `document captured` log line
- [x] 1.3 Accept `accountNumber` in the runner response schema of `documentFetch/fetchClient.ts` (nullable, length-capped) and pass it through; give the Harel documents of the mock fetch (`DOCUMENT_FETCH_MOCK=true`) an account number; verify `npm run typecheck` passes
- [x] 1.4 Raise `RUNNER_PROTOCOL_VERSION` in `src/browserRunner/protocol.ts` by one; verify the worker's version check in `fetchClient.ts` reads the same constant

## 2. The product read

- [x] 2.1 Add the optional flag on `FetchDocumentType` in `documentFetch/providers.ts` and set it on Harel's `study_fund_annual` only; verify in `tests/harelSpec.test.ts` that only that Harel type has it and no other provider has it
- [x] 2.2 Create `documentFetch/fetchedKinds.ts` with `resolveFetchedKinds` (design.md, decisions 2 to 4): group flagged documents by account, read file by file until an answer maps to a kind of the provider, give that kind to the whole account, keep the runner's kind when nothing is read, catch every reader error; the reader is a parameter; verify with the tests of 2.3
- [x] 2.3 Add `tests/fetchedKinds.test.ts` with a fake reader, one test per scenario of the first and third requirements in `specs/harel-fetch/spec.md` (provident fund account, study fund account, two accounts of different products, second file decides, pension group not read, reader throws, other document type, one account read and one not, document with no account number); add the file to the `npm test` list in `package.json`; verify `npm test` passes
- [x] 2.4 Build the real reader: a function that calls `analyzeFile` with the client's profile, the client's required documents and the tax year, logs the call with the client and the file name, and returns `document_type`; map the answer to a kind with `profile.fetchTypeKey(type.catalogTypeKey)`; verify `npm run typecheck` passes

## 3. Delivery

- [x] 3.1 Call `resolveFetchedKinds` at the start of `deliver` in `documentFetch/deliver.ts`, before `planFetchedRows` and before the WhatsApp confirmation, and use the returned documents everywhere after it; verify with a new case in `tests/fetchedRows.test.ts`: three Harel documents re-kinded to `pension_annual` and a list with a Harel provident fund item give no row plan and no study fund item
- [x] 3.2 Record the audit row `document_fetch.product_read` before the delivery row, with the detail of design.md decision 6, only when at least one document had the flag; verify in the unit test of the detail builder that a pension-only delivery gives no row and a mixed one lists every account
- [x] 3.3 Give the new audit action a readable step title and summary where the other `document_fetch.*` steps get theirs (the step summary code and its test); verify `tests/stepSummary.test.ts` passes with a case for the new action
- [x] 3.4 Check the Harel wording with the corrected kinds: a provident-fund-only delivery names no study fund in the WhatsApp confirmation, the email subject and the email body; verify with a case in `tests/harelSpec.test.ts`

## 4. Docs and eval case

- [x] 4.1 Update the Harel paragraph of `docs/agents.md` (the shared group, the product read, the new field, the new step) and add the new function to the fetch-delivery rows of `docs/pipeline.md`; verify both files name `resolveFetchedKinds`
- [x] 4.2 Add a code-judged `file_classification` eval case for a Harel provident fund tax certificate (a synthetic PDF titled "אישור מס עבור קופת גמל", expected type `pension_provident`) with the `add-eval-case` skill; do not start a paid eval run without the owner's yes; verify the case file parses and the re-judge of stored outputs still runs

## 5. Whole-flow check

- [x] 5.1 Run `npm run typecheck` and `npm test`; verify both pass
- [ ] 5.2 Make one Harel account of the mock fetch return the synthetic provident fund PDF of task 4.2 under the `study_fund_annual` kind, then run a mock Harel fetch (`DOCUMENT_FETCH_MOCK=true`, real `file_classification` call) for a test client whose list holds a Harel provident fund item and no study fund item; verify in the trace: the `document_fetch.product_read` step names the account and the provident fund product, the files sit under the provident fund item, no study fund item was created, and the confirmation names no study fund — the mock part is built (the Harel mock returns the provident fund PDF as account 5530218 in the study fund group); the run itself is an owner step: it needs `DOCUMENT_FETCH_MOCK=true` in the running dev stack and the test phone for the code
