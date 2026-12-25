## 1. Fund product vocabulary

- [x] 1.1 Add `documentFetch/fundProduct.ts` (pure): `FundProduct`, `fundProductOfWords`, `fundProductOfItemName` (product, `'general'` or null), `fundKindOf`, `kindKeyOf`, and the Hebrew nouns per product. Verify with a new `tests/fundProduct.test.ts` that covers every item name and title of the `altshuler-fetch` spec scenarios.

## 2. Reading pages and cutting

- [x] 2.1 Add `pdfPageTexts(bytes, maxPages)` to `src/agents/shared/pdfText.ts` and build `pdfText` on it. Verify that `tests/pdfText.test.ts` still passes unchanged and a new case gets one text per page of a three-page PDF.
- [x] 2.2 Add `documentFetch/fundPages.ts` (pure): `fundTitleOfPage` and `fundPartsOfPages`, with both letter orders, the quotation mark cut of the annual report title, pages with no title, leading pages, and the two-products-on-one-page result. Verify with `tests/fundPages.test.ts`: the seven-page file gives parts [1,2,5], [3,6], [4,7]; the other page order gives [1,2], [3,4]; the pension file gives one part [1,2,3]; a conflict page gives no parts.
- [x] 2.3 Add `cutPdfPages(bytes, pageLists)` to `pdfPages.ts` and make `cutPdf` call it. Verify in `tests/pdfPages.test.ts` that a list [1,2,5] gives a three-page PDF with these pages in order, and that the existing range tests pass.
- [x] 2.4 Add synthetic Altshuler PDFs to `evals/make-files.ts`: a seven-page "גמל" file and a three-page pension file with the real title wording and invented names and numbers. Verify that `fundPartsOfPages(pdfPageTexts(file))` on each built file gives the parts of task 2.2, in a test that reads the built files.

## 3. Database and child rows

- [x] 3.1 Add migration 115: `client_files.page_list integer[] NULL`; add the field to `ClientFileRow` and to the insert in `src/db/queries/clientFiles.ts`. Verify with `npm run db:migrate` on the local database and `npm run typecheck`.
- [x] 3.2 Add the helper `pagesLabel` and use it in `src/api/downloadName.ts`, in the planner's file line in `prompt.ts`, and in the web labels (`web/src/components/fileOrigin.ts`, documents tab). Verify with unit tests: a row with `page_list` [1,2,5] reads "pages 1-2, 5", a row without it reads "pages 3-4" as before (`tests/splitFileTranscript.test.ts`, `tests/splitChildNames.test.ts` still pass).

## 4. Offer and runner

- [x] 4.1 Change `matchesRequiredDocument` of the two Altshuler types in `providers.ts` to the product rule, add `catalogTypeKey` to both, add the flag `fundPartsFromFile`, and name all three products in the description of the "גמל" document. Verify with tests on the pending keys: a provident fund item → "גמל" only; a pension fund item → "פנסיה" only; a general item → both; an item of another company → none.
- [x] 4.2 In `src/browserRunner/altshulerShaham.ts`, skip a tab that is not shown, does not offer the tax year, or lists no shortened annual report; throw `NoDocumentsOnSiteError` when no tab gave a file. Add the comment on `TAB_FOR_KEY` about the meaning of the two keys. Verify with a unit test of the extracted decision function (which tabs gave a file → result or error) and `npm run typecheck`.

## 5. Delivery

- [x] 5.1 Add `fundProduct` and `cutFrom` to the worker-side `FetchedDocument` (`types.ts`), and the functions `readFetchedFunds` and `cutFetchedByFund`. Verify with tests that use fake page texts: a file of three products gives three parts with their page lists and kinds; a file of one product gives one uncut part; a file with no title is marked for the model read.
- [x] 5.2 Add `fundPartTargetRow` to `fetchedRows.ts` with the three steps of the spec. Verify in `tests/fetchedRows.test.ts` with every scenario of "Each part is filed under the list item of its own fund product", including the provident fund item that stands before the pension fund item.
- [x] 5.3 Add `planFundPartRows` (per product, built item names, `resolve` or `add`, nothing when the list has no row of the type). Verify with tests: the investment provident fund the list lacks gives one plan whose name holds "קופת גמל להשקעה" and "אלטשולר שחם" and names that product by `fundProductOfItemName`; a list with no study fund row gives no plan.
- [x] 5.4 Wire the steps into `deliver.ts` for a provider with `fundPartsFromFile`: read before the confirmation, store the original with the status `split` and each child with `parent_file_id`, pages and `not_needed`, attach by `fundPartTargetRow`, create planned items, send one verification target per item, keep the email attachments as downloaded, and fall back to the whole file when the cut or a child insert fails (children removed). Verify with a script on the local database that delivers the two synthetic files to a paused test client (the pattern of the memory note "Local fetch delivery, no send"): four files for the "גמל" download, the right item for every part, the pension file on the pension fund item, a second run stores nothing new.
- [x] 5.5 Send a file with no title through the existing model round and file it by the spec's fallback rule; file a file with a two-product page whole, as before. Verify with tests that use a fake reader: no model call for a file with a title; one call for a file without; a failed call keeps the delivery working.
- [x] 5.6 Update `altshulerShahamSpec.delivery` (confirmation, email subject and body, `fileLabel`) to name the products found and the added items. Verify with tests on the exact Hebrew texts for the download of 2026-12-25 and for a pension-only download.

## 6. File check

- [x] 6.1 Add the check `fund_kind_matches_item`: its file under `checks/file_content_extraction/`, its entry in `codeCheckEntries/fileContentExtraction.ts`, the new optional field in `CheckContext`, the page read in `verifyDocument.ts`, and the call in the check lists of `pensionProvident.ts` and `studyFund.ts`. Verify that `tests/codeChecks.test.ts` and `tests/documentTypes.test.ts` pass and that a new test covers the six scenarios of the `document-extraction` delta (fail, near product, several funds, general item, fund name fallback, skipped).

## 7. Trace and screens

- [x] 7.1 Add the audit action `document_fetch.file_split` (`src/audit/audit.ts`), write one row per downloaded file from `deliver.ts` (pure builder `fileSplitDetail`), warning severity for a file with no title or a two-product page. Verify with a unit test of the builder for the three cases of the spec.
- [x] 7.2 Show the step in the web: summary in `web/src/components/stepSummary.ts`, Hebrew and English names in `web/src/i18n.tsx`, child chips on the row in `Timeline.tsx` (same rule as `validate_file_split`), and the delivery message without child attachments. Verify in the browser on the local stack with the test client of task 5.4 (the pattern of the memory note "Local UI browser check"): the step shows seven pages and three parts, three chips open the three children, the message shows two attachments, and an accountant session shows no chips.

## 8. Mock download, docs and wrap-up

- [x] 8.1 Make the mock Altshuler download return the two synthetic files of task 2.4. Verify by a mock download in the local stack that ends with the items of task 5.4.
- [x] 8.2 Update `docs/agents.md` and `docs/pipeline.md` with the new steps and their function names, and the header comments of the touched files. Verify that every new junction function of `deliver.ts` is listed in `docs/pipeline.md`.
- [x] 8.3 Update the Notion page "אתר אלטשולר שחם" (read `STYLE.md` first): steps 6-9 become built, the wrong-filing cards say since when it is fixed, and the open questions are updated. Verify by reading the page back.
- [x] 8.4 Run `npm run typecheck` and the whole unit test suite, and fix what fails. Verify that both end with no error.
- [ ] 8.5 Owner check on production after the deploy: one real Altshuler download for a client with funds in the "גמל" tab. Verify in the trace that the `document_fetch.file_split` step shows the right product per page and that every part sits under its own item.
