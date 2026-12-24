## 1. The text of a PDF in code

- [x] 1.1 Add `pdfjs-dist` at 4.10.x to `package.json` and install it; verify `npm ls pdfjs-dist` shows one pinned version and `npm run typecheck` passes
- [x] 1.2 Create the shared function that returns the text of a PDF as lines (design.md, decision 1): letters joined by position, page cap, size cap, time limit, code execution off, log level errors only, throws on a file it cannot parse; verify with task 1.4
- [x] 1.3 Make the synthetic file `evals/files/phoenix_provident_fund_2025.pdf` with the generator the other files there use (the title "אישור מס עבור קופת גמל להשקעה", the company name "הפניקס פנסיה וגמל בע"מ", the words "קופת הגמל"); restore the other PDFs of that folder if the generator rewrote them; verify `git status` shows only the new file there
- [x] 1.4 Create `tests/pdfText.test.ts` and add it to the `npm test` list in `package.json`: the text of the synthetic Phoenix file and of the existing `evals/files/harel_provident_fund_2025.pdf` holds the title words in one of the two letter orders, a buffer that is not a PDF throws, a file over the size cap throws; verify `npm test` passes

## 2. The title rule

- [x] 2.1 Add the optional text rule to `FetchDocumentType` in `documentFetch/providers.ts` and write the shared rule as a pure function in its own file in `documentFetch/` (design.md, decision 2); verify with task 2.2
- [x] 2.2 Create `tests/fundProductTitle.test.ts` and add it to the `npm test` list: a study fund title, a "קופת גמל להשקעה" title, a "קופת גמל" title, the same titles with the letters of the line reversed, a study fund title with the company name "הפניקס פנסיה וגמל בע"מ" and "קופת הגמל" elsewhere, the Harel short report heading "דוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025" with no title line, the Harel full report heading that names three products with no title line, a title that names neither product, two titles that agree, two titles that disagree; verify `npm test` passes
- [x] 2.3 Run the function of 1.2 and the rule of 2.1 on the two synthetic files; verify both give the pension / provident kind, with the title "קופת גמל להשקעה" for the Phoenix file and "קופת גמל" for the Harel file (cases in `tests/pdfText.test.ts` or `tests/fundProductTitle.test.ts`)

## 3. Code reads first, the model reads second

- [x] 3.1 Change the model reader in `documentFetch/fetchedKinds.ts` to return an answer object `{ documentType, matchedDocumentId }` (null when the read gave no answer), and make `fetchedProductReader` return `analysis.matched_document_id` with the type; verify `npm run typecheck` passes
- [x] 3.2 Add the optional worker-side field for the read (design.md, decision 4) to `FetchedDocument` in `documentFetch/types.ts` only, not to the runner type and not to the response schema of `fetchClient.ts`; verify by reading that `src/browserRunner/providerTypes.ts` and `RUNNER_PROTOCOL_VERSION` are unchanged
- [x] 3.3 Give `resolveFetchedKinds` the text reader as a parameter and the two rounds of design.md decision 3 (the text round over every file of the account, then the model round, then the runner's kind); keep the result on the account entry and on every document of the account; verify with task 3.5
- [x] 3.4 Set the flag and the text rule on Phoenix's `study_fund_annual`, set the text rule on Harel's `study_fund_annual`, and update the comments of both specs; verify in `tests/harelSpec.test.ts` that the flagged types are exactly `harel:study_fund_annual` and `phoenix:study_fund_annual`, and that both have the text rule
- [x] 3.5 Add cases to `tests/fetchedKinds.test.ts` with fake readers, one per scenario of the first and third requirements in `specs/phoenix-fetch/spec.md` (two files with different titles give two kinds and the model is never asked; two study funds; only a provident fund; a pension-sector file is read by nobody; no title asks the model; a text reader that throws asks the model; no title and a failed call keeps the study fund kind; no title and another document type keeps it; one file decided and one not) and of the first two requirements in `specs/harel-fetch/spec.md` (the title in the first file decides the account; the title in the second file decides the account and the model is never asked; no title in any file asks the model file by file; the item id of the model reaches every file of the account; one account decided and one kept); verify `npm test` passes and the existing Harel cases pass with the new answer shape

## 4. The item choice

- [x] 4.1 Add the pure function that returns the row the read named (design.md, decision 5) to `documentFetch/fetchedRows.ts`; verify with cases in `tests/fetchedRows.test.ts`, one per scenario of `specs/document-fetch/spec.md` and of the title part of `specs/phoenix-fetch/spec.md` (two items of one kind at the same site, no item named, item of another site, item of another kind, item marked not needed, Harel account of three files, provider without the read, the Phoenix title matches exactly one item, the Harel title "קופת גמל" matches the Harel קופת גמל item and not the Harel pension fund item, two items hold the words of the title, no item holds them)
- [x] 4.2 In `documentFetch/deliver.ts`, pass the real text reader (the function of 1.2 on the document's buffer) to `resolveFetchedKinds`, and make `targetDocIdFor` ask the new function first and `fetchedTargetRow` second, in both places it is called; verify by reading the call sites and that `npm run typecheck` passes
- [x] 4.3 Add the incident to `tests/fetchedRows.test.ts`: a list with a Phoenix study fund item, a Phoenix pension fund item and a Phoenix קופת גמל להשקעה item, and two documents after the read; verify that no row is planned, the study fund file goes to the study fund item and the provident fund file goes to the קופת גמל להשקעה item
- [x] 4.4 Add the two "no item on the list" cases of `specs/phoenix-fetch/spec.md` to `tests/fetchedRows.test.ts` (no live Phoenix provident item gives one planned item of the type `pension_provident` named "— הפניקס"; a study fund item marked not needed stays untouched by a provident-only download); verify `npm test` passes

## 5. Phoenix product words

- [x] 5.1 Make the Phoenix wording in `documentFetch/providers.ts` name the product per document (design.md, decision 6): the WhatsApp confirmation, the "also found" sentence, the email subject and the email body lines; verify with task 5.2
- [x] 5.2 Create `tests/phoenixSpec.test.ts` with one case per scenario of the changed requirement "Phoenix downloads carry the on-site report name" (two study fund files, a study fund file and a provident fund file, only a provident fund file, a file whose product was not read) and add the file to the `npm test` list; verify `npm test` passes

## 6. The trace step

- [x] 6.1 Add to each entry of `productReadDetail` how the product was decided, the title found and the name of the named item (the caller in `deliver.ts` passes the client's list); verify with cases in `tests/fetchedKinds.test.ts`: an entry decided from the text, an entry decided by the model, an entry kept as before
- [x] 6.2 Show these on the step line in `web/src/components/stepSummary.ts`, and label an entry that has no account number by its file name; verify `tests/stepSummary.test.ts` passes with a Phoenix case of two files with the same name (one decided from the text, one by the model) and the updated Harel case

## 7. Mock fetch and docs

- [x] 7.1 Make the mock Phoenix fetch in `documentFetch/fetchClient.ts` return the synthetic file of 1.3 as one more document tagged `study_fund_annual`; verify by reading the mock branch and that `npm run typecheck` passes
- [x] 7.2 Update the Phoenix and Harel paragraphs of `docs/agents.md` (the shared sector, the title rule, the model read as the second way, the Phoenix product words) and the fetch-delivery rows of `docs/pipeline.md` (the PDF text function, the title rule, the order of the two reads, the new item function next to `fetchedTargetRow`); verify both files name the new functions

## 8. Whole-flow check

- [x] 8.1 Run `npm run typecheck` and `npm test`; verify both pass
- [x] 8.2 Run the new PDF text function and the title rule on the real files of the two incidents, from a local folder outside the repo (download them again from production through the browser if they are gone); verify Phoenix file 1 gives the study fund kind with the title "קרן השתלמות", Phoenix file 2 gives the pension / provident kind with the title "קופת גמל להשקעה", the Harel tax certificate gives the pension / provident kind with the title "קופת גמל", and the two other Harel files give no answer; do not commit the files
- [ ] 8.3 Owner step: run a mock Phoenix fetch (`DOCUMENT_FETCH_MOCK=true` in the running dev stack) for a test client whose list holds a Phoenix study fund item, a Phoenix pension fund item and a Phoenix קופת גמל להשקעה item; verify in the trace that the `document_fetch.product_read` step shows the provident fund file as decided from the text of the file with the קופת גמל להשקעה item, no `file_classification` call was made for it, the file sits under that item, the confirmation names "קופת הגמל", and the planner's reply does not ask for the provident fund report
- [ ] 8.4 Owner step: run a mock Harel fetch in the same way for a test client whose list holds a Harel provident fund item; verify in the trace that the `document_fetch.product_read` step shows the provident fund account as decided from the text of the file, no `file_classification` call was made for it, and its files sit under the Harel provident fund item
