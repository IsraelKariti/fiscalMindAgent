## Why

On 2026-12-25 a client had a study fund, a provident fund and a pension fund at Altshuler Shaham. The download brought two files, one per site tab, and both were filed wrong:

- The file of the "גמל" tab holds several funds in one PDF (study fund with two accounts, investment provident fund, provident fund). The code tags the whole file as a study fund, so all 7 pages went to the study fund item.
- The file of the "פנסיה" tab went to the first list item whose name holds "פנסיה" or "גמל". That was the item "קופת גמל באלטשולר שחם", not the pension fund item.
- The file check approved the pension report under the provident fund item, because both are the same catalog type.
- The agent told the client that the provident fund and the study fund were verified. The pension fund item stayed open.

The site tab cannot say which funds a file holds. The file can: every page prints a title that names its fund. Phoenix and Harel files are already filed by such a title (`phoenix-provident-fund-kind`), but that reader gives no answer for a file with two different titles.

A second fault follows from the same rule: a list item "קופת גמל באלטשולר שחם" stands today for the "פנסיה" tab, so for a client with only a provident fund the code opens the wrong tab and never downloads the "גמל" file.

## What Changes

- Code reads the fund of every page of a downloaded Altshuler file from its printed title, with no model. Two titles are read: the annual report title ("דוח שנתי לעמית ב…") and the tax certificate title ("אישור מס עבור …"). A page with no title belongs to the page before it.
- Four fund products are told apart: study fund, provident fund, investment provident fund, pension fund.
- A downloaded file that holds more than one fund product is cut by code into one child file per product. Each child holds the annual report pages and the tax certificate page of its product. The original file is kept and is never used as a document. The cut follows the titles, never fixed page numbers.
- Each child, and each uncut file of one product, is filed under the list item of its own product. The pension file goes to the pension fund item and never to a provident fund item.
- A product the site holds and the list lacks gets its own list item, created by code, and the client is told (the same behavior Phoenix has for a kind the list lacks).
- The "גמל" tab is downloaded for a study fund item, a provident fund item or an investment provident fund item. The "פנסיה" tab is downloaded for a pension fund item only.
- A tab that lists no shortened annual report for the tax year is skipped. The download fails with "no documents on the site" only when no tab gave a file. Today a missing report in one tab fails the whole download.
- A model read (`file_classification`) runs only for a file in which code finds no title.
- The file check gets a new code check: a fund file whose printed product differs from the product the item names is not approved. This covers files the client sends by hand too.
- A child file may hold pages that are not one run (study fund = pages 1, 2 and 5). The page list is stored and shown ("pages 1-2, 5").
- A new trace step shows, per downloaded file: the product of each page, the parts it was cut into, and the list item each part went to. The child files open from that step.
- The client texts of a delivery name the products that were really found.

## Capabilities

### New Capabilities
- `altshuler-fetch`: what the Altshuler Shaham download offers, which site tab stands for which fund product, how a downloaded file is read and cut per fund product, where each part is filed, and what the trace shows.

### Modified Capabilities
- `document-fetch`: the original of a downloaded file that code cut gets the status "split", not "not needed"; a new requirement states the general rules of a cut by code (original kept, children exempt from content analysis, no model call).
- `file-splitting`: a child file may record a page list that is not one run, and the files cut from a downloaded file are shown on the step that cut them.
- `document-extraction`: new requirement — a fund file is not approved for an item that names another fund product.

## Impact

- **Code (worker)**: `src/agents/declarationOfCapital/documentFetch/` — `providers.ts` (Altshuler types and texts), `deliver.ts` (read, cut, store, file, create items), new pure modules for the page titles and the parts, `fetchedRows.ts` (item choice by product). `src/agents/shared/pdfText.ts` (text per page). `src/agents/declarationOfCapital/pdfPages.ts` (cut by page lists). File check: a new check file under `checks/file_content_extraction/` with its entry in `codeCheckEntries/`, called from the two fund document types and `verifyChecks.ts`.
- **Database**: migration 115 — `client_files.page_list` (`integer[]`, null for a child whose pages are one run).
- **Trace and screens**: new audit action `document_fetch.file_split` (`src/audit/audit.ts`, `web/src/components/stepSummary.ts`, `web/src/i18n.tsx`, child chips in `Timeline.tsx` / `fileOrigin.ts`); page list in `src/api/downloadName.ts`, in the planner's file line (`prompt.ts`) and in the documents tab label.
- **Browser runner**: `src/browserRunner/altshulerShaham.ts` skips a tab with no report for the tax year. The two document keys and the HTTP contract with the worker stay as they are, so the runner protocol version does not change; the production deploy builds the new runner image as usual.
- **Not changed**: Phoenix, Harel, Migdal, Meitav and Menora downloads; the `file_splitting` model stage for files a client sends; the email to the client, which still attaches the files exactly as the site gave them.
- **Tests and fixtures**: synthetic Altshuler PDFs (multi-fund "גמל" file, pension file) built by `evals/make-files.ts`; the mock fetch returns them. No real client file enters the repository.
- **Docs**: `docs/agents.md`, `docs/pipeline.md`, and the Notion page of the Altshuler site.
