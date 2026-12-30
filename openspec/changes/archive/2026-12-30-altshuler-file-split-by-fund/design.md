## Context

See `proposal.md` for the failure of 2026-12-25. What the code does today, as read on master:

- **Runner** (`src/browserRunner/altshulerShaham.ts`): `TAB_FOR_KEY` maps the key `pension_annual` to the tab "פנסיה" and `study_fund_annual` to the tab "גמל". For each key of the session it opens the tab, picks the tax year and clicks "דוח שנתי מקוצר ואישורי מס". The file gets `kind = key`. A tab with no such row makes the click time out, and the whole download fails.
- **Offer** (`providers.ts` · `altshulerShahamSpec`): `pension_annual` stands for a list item whose name holds "אלטשולר" and "פנסיה" or "גמל", and not "השתלמות". So a provident fund item waits on the "פנסיה" tab. Altshuler is the only fund site without `takesAllDocuments`: the client agrees per tab.
- **Delivery** (`deliver.ts`): every fetched file is stored as one `client_files` row with status `not_needed`, attached to `readNamedRow(...) ?? fetchedTargetRow(...)`. Altshuler has no product read, so `fetchedTargetRow` returns the first item the type matches.
- **Product read** (`fetchedKinds.ts`, `fundProductTitle.ts`): for Phoenix and Harel only. `fundProductOfTitle` reads the whole text, knows two kinds (study fund, pension and provident), and returns null for a file with two different titles.
- **Text reader** (`shared/pdfText.ts`): `pdfText` returns all pages as one text, first 15 pages, no page borders.
- **Child files** (`analyzeInboundFile.ts`, `pdfPages.ts`, migration 058): a file a client sends is cut by the `file_splitting` model stage into children with `parent_file_id`, `page_from`, `page_to`; the parent gets the status `split`. `cutPdf` takes consecutive ranges only. Downloaded files never pass this stage.
- **File check** (`verifyDocument.ts`, `verifyChecks.ts`, `documentTypes/pensionProvident.ts`): the check has the file bytes and the item name. A pension fund and a provident fund are the same catalog type, `pension_provident`, so `expected_type` passes a pension report under a provident fund item.

What the real files print (two files of one client, read on 2026-12-25, recorded on the Notion page of the site): every annual report page opens with "דוח שנתי לעמית ב<product words> "<fund name>" לשנת <year>", every tax certificate page with "אישור מס עבור <product words>", and the second page of a long annual report has no title.

## Goals / Non-Goals

**Goals:**
- Every decision about a downloaded Altshuler file is made by code from the file's text. A model reads only a file with no title.
- One vocabulary of fund products, used by the offer, the filing, the item names and the file check.
- Reuse what exists: the child file rows, the item creation path of the other fund sites, the file check pipeline, the trace step pattern of `document_fetch.product_read`.
- No change to the HTTP contract between the worker and the runner.

**Non-Goals:**
- Phoenix, Harel, Migdal, Meitav and Menora keep their rules. Their reader (`fundProductOfTitle`) is not touched. Moving them to the page reader is a later change, after their files are seen to need it.
- No cut per account. Two study fund accounts stay in one child, because the site prints one tax certificate for both.
- No split of a general list item ("קופות גמל ופנסיה — אלטשולר שחם") into one item per product.
- The `file_splitting` model stage for files a client sends is not changed.

## Decisions

### 1. One module for the fund product vocabulary

New pure file `documentFetch/fundProduct.ts`:

- `type FundProduct = 'study_fund' | 'provident_fund' | 'investment_provident_fund' | 'pension_fund'`.
- `fundProductOfWords(words)`: "השתלמות" → study fund; else "גמל" with "להשקעה" → investment provident fund; else "גמל" → provident fund; else "פנסיה" → pension fund; else null. It reads product words only (a title, never a whole page), so the company name "פנסיה וגמל בע"מ" cannot reach it.
- `fundProductOfItemName(name)`: the rule of the spec — a product, `'general'` (both "גמל" and "פנסיה"), or null.
- `fundKindOf(product)`: the three kinds of the file check (study, pension, provident).
- `kindKeyOf(product)`: `study_fund_annual` for the study fund, `pension_annual` for the other three, so the existing wording helpers and `catalogTypeKey` keep working.
- Hebrew nouns per product for the client texts and the created item names.

*Why one file:* the offer, the filing and the file check must agree on what "קופת גמל" means. Three copies of the regex would drift.

*Alternative considered:* widen `FundTitleKind` in `fundProductTitle.ts` to four values. Rejected: it changes the Phoenix and Harel filing in the same change, with no file of theirs that needs it.

### 2. Page reader

- `shared/pdfText.ts` gets `pdfPageTexts(bytes, maxPages)`, which returns one text per page. `pdfText` becomes the join of it, with the same result as today. The page cap is a parameter: 15 for the existing callers, 40 for this read. A file with more pages than the cap is not cut (reason "too many pages").
- New pure file `documentFetch/fundPages.ts`:
  - `fundTitleOfPage(pageText)` returns `{ product, titleKind: 'annual_report' | 'tax_certificate', title }`, null for a page with no title, or `'conflict'` for a page whose titles name two products.
  - `fundPartsOfPages(pageTexts)` returns the read of every page and the parts: one part per product with its page list. A page with no title takes the product of the page before it; leading pages take the product of the first titled page.
  - Every line is tested as read and with its letters reversed, as `fundProductOfTitle` does, because the letter order of a Hebrew line depends on the program that wrote the PDF.
  - The annual report title is cut at the first quotation mark (`"`, `״`, `”`, `“`) so the fund's own name ("אלטשולר שחם גמל") never decides. When no quotation mark is found on the line, the words up to "לשנת" are taken.

*Why per page:* the cut needs the page of every title. The whole-text reader cannot give it.

### 3. Cutting

`pdfPages.ts` gets `cutPdfPages(bytes, pageLists)`, which builds one PDF per page list. `cutPdf(ranges)` calls it with consecutive lists, so the `file_splitting` stage is unchanged.

A child is one per product, not one per title block. The file check of a fund item needs the annual report and the "אישור מס להצהרת הון" page in the same file (`document-extraction`, "A savings document must carry the tax certificate"). A child per block would put the certificate in a file of its own.

### 4. Storing: reuse the child rows, add a page list

Migration 115: `client_files.page_list integer[] NULL`. It is set only when the pages of a child are not one run; `page_from` and `page_to` always hold the lowest and the highest page.

- Original: stored exactly as a fetched file today (same blob key, same `provider_attachment_id`), with the status `split` and no list item.
- Child: `provider_attachment_id` = the original's id + `-<product>`; blob key under the session's folder, `split/<n>-<product>.pdf`; `parent_file_id` = the original; `message_id` = the confirmation message; status `not_needed`; label from the provider's `fileLabel` for the product.
- Idempotent through `insertIfNew` on `provider_attachment_id`, as today.
- On any failure of the cut or of a child insert: the children stored so far are deleted (`clientFiles.deleteChildren` and their blobs), and the file is delivered whole by the fallback of decision 7.

One helper, `pagesLabel(file)`, turns a row into "pages 1-2, 5" or "pages 3-4". It is used by `src/api/downloadName.ts`, the planner's file line in `prompt.ts`, and the web label (`fileOrigin.ts`, documents tab).

*Alternative considered:* no migration, only `page_from` / `page_to`. Rejected: the study fund child of the real file would be shown as "pages 1-5" while it holds pages 1, 2 and 5.

### 5. Where the read sits in the delivery

Only for a provider spec with the new flag `fundPartsFromFile` (Altshuler). The steps, each one named function, listed in `docs/pipeline.md`:

1. `readFetchedFunds(fetched)` — `pdfPageTexts` + `fundPartsOfPages` per file. Before the confirmation message, because the message names the products.
2. `cutFetchedByFund(...)` — for a file with two or more products, `cutPdfPages`. The result is a list of delivery parts: `FetchedDocument` values with two new worker-side fields, `fundProduct` and `cutFrom: { fileIndex, pages }`, and `kind = kindKeyOf(product)`.
3. A file with no title goes through the existing `resolveFetchedKinds` model round (`fetchedProductReader`), one call per such file.
4. `planFundPartRows(...)` and `fundPartTargetRow(...)` choose or plan the item of each part (decisions 6 and 7).
5. The existing loop stores the files, attaches them, marks items collected and starts `verifyBatchAndReplan` with one target per item, as today.
6. One `document_fetch.file_split` audit row per downloaded file, written after the files are stored, with `targetType: 'document_file'` and the original's id, so the web can hang the child chips on it exactly as it does for `validate_file_split` (`Timeline.tsx` reads `files.childrenByParent.get(step.targetId)`).

The email keeps attaching `fetched`, the files as the site gave them.

### 6. Filing by product

`fundPartTargetRow(part, allParts, clientDocs)` in `fetchedRows.ts`, pure, with the three steps of the spec. Step 1 uses the existing employer rule of `fetchedTargetRow` when several items name the product. Step 2 (provident ↔ investment provident) needs `allParts` to know that no part of the download is of the item's own product.

`matchesRequiredDocument` of the two Altshuler types changes to the product rule and from now on serves the offer only (which tab waits for which item). The delivery of Altshuler no longer uses it to choose an item.

The two keys are not renamed. `study_fund_annual` now means "the גמל tab" for this site. A rename would need a data change of stored sessions and a runner contract change for a name only. A comment on the spec entry and on `TAB_FOR_KEY` says so.

### 7. Items for a product the list lacks

`planFundPartRows` follows `planFetchedRows`: settle the client's open row of the catalog type (`resolveRequired`), or add next to a settled row (`addInstances`), evidence `fetched_file`, audit `document_fetch.document_created`. It works per product, not per kind, and is not tied to `takesAllDocuments`: that flag also makes a session ignore the per-tab consent, which Altshuler keeps. The two Altshuler types get `catalogTypeKey` (`pension_provident`, `study_fund`), mapped through the profile's `fetchTypeKey` so the annual report agent gets its own types.

The name is built from the product, not from the catalog name of `pension_provident`: "אישור יתרות קופות גמל ופנסיה … — אלטשולר שחם" holds both "גמל" and "פנסיה" and would be a general item by the word rule. Built names: "אישור יתרת קרן השתלמות / קופת גמל / קופת גמל להשקעה / קרן פנסיה ליום 31.12.<year> — אלטשולר שחם".

*Alternative considered:* leave a part with no item unattached and let the planner decide. Rejected: the five other fund sites already add the item by code and tell the client, and an unattached part of a fund the client forgot is a document the accountant needs.

### 8. The new file check

Id `fund_kind_matches_item`, stage `file_content_extraction`, home `engine`, in its own file under `checks/file_content_extraction/` with an entry in `codeCheckEntries/fileContentExtraction.ts`. It runs in the check lists of `pensionProvident.ts` and `studyFund.ts`.

`verifyDocument.ts` already holds the file bytes. It reads `pdfPageTexts` once (a failure counts as "no title") and passes the kinds found into `CheckContext` as a new optional field. The check itself stays pure: item name, kinds from the titles, and the extracted `fund_name` as the second source. It returns `passed: null` with a Hebrew skip reason when it does not apply, like the other skipped checks.

It judges three kinds, not four products. A client often calls an investment provident fund "קופת גמל"; a check on four products would reject such a correct file.

*Why code and not a prompt line:* the model read "pension fund report" under a provident fund item and approved it on 2026-12-25. The title is printed text that code can compare.

### 9. A tab with no report

In the runner, each tab is tried on its own. A tab that is not visible, a year that the tab's select does not offer, or no visible "דוח שנתי מקוצר ואישורי מס" row within a short wait gives no file and a log line. When no tab gave a file the runner throws `NoDocumentsOnSiteError`, as the other fund sites do. The click timeout of 30 seconds is not used as the test; a short explicit wait for the row is.

This is needed because a general item now makes both tabs wait for download, and a client with a pension fund only would otherwise fail on the "גמל" tab.

### 10. Client texts

`altshulerShahamSpec.delivery` reads `fundProduct` of the parts: the confirmation lists each product once and adds the sentence the other sites use for an added item ("מצאתי שם גם את … — הוספתי אותה לרשימת המסמכים"). `fileLabel` names the product of the part. The email subject and body list the products found.

## Risks / Trade-offs

- [Only two real files were seen, from one client] → The cut follows titles, never page numbers; a file the reader cannot decide is filed as before and shown as a warning step, so nothing gets worse than today. An owner check with a real download is a task.
- [The site changes the wording of a title] → The file falls to the model read and the warning step shows it. The Notion page of the site records the titles seen.
- [A study fund child with two accounts and two study fund items, one per employer] → The child goes to the first item and the second stays open. Stated in the open questions; the planner still sees both items and the child.
- [The new file check rejects a correct file a client sent] → It judges three kinds only, passes when any printed kind fits, and is skipped for a general item or an unreadable file. The paid eval set of the file check is not needed: the check is code, covered by unit tests.
- [A general item receives the pension file and a provident part] → Two files on one item; the existing pipeline checks the files of an item until one passes. Accepted: the item's own name says "all provident and pension funds".
- [A session agreed before the deploy holds the old meaning of a key] → Sessions live minutes to hours; no data change. A provident-only client agreed before the deploy still gets the "פנסיה" tab once.
- [Reading 40 pages of text in the worker] → The size cap (10 MB) and the time limit of `pdfText` stay; fund files are about 100 KB.

## Migration Plan

1. Migration 115 adds the nullable column; no backfill. Old rows read as "one run".
2. Deploy worker, web and runner together through the normal production deploy (the deploy builds the runner image).
3. Files delivered before the deploy are not re-cut. The client of 2026-12-25 is fixed by hand by the owner or by a new download.
4. Rollback: revert the commit. Children already stored stay valid rows; the unused column is harmless.

## Open Questions

- Is the page order the same for every client (all annual reports, then all tax certificates)? The design does not depend on it.
- For a client with two pension funds, does the "פנסיה" tab list one report or two? The runner clicks the first row, as today.
- Does the site show the "גמל" tab at all for a client with no product in it? Decision 9 handles both answers.
- Two study fund items of one site, one per employer, with one tax certificate for both accounts: should the child later be cut per account, with the certificate page in both children?
