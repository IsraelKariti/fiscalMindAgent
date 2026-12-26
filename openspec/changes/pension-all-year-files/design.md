## Context

See proposal.md for the reason. This file says how the change is built.

Two programs take part in a website download:

- **The runner** (`src/browserRunner/*`) opens the site and downloads files. It gives every file a kind: `pension_annual` or `study_fund_annual`. It decides from the place on the site (a tab, a section, a card, a search), never from the file. Today it also drops every row whose place it does not know.
- **The worker** (`src/agents/declarationOfCapital/documentFetch/*`) gets the files, may correct the kind by reading the file (`fetchedKinds.ts · resolveFetchedKinds`), chooses the list item (`fetchedRows.ts`), and writes the texts to the client (`providers.ts`).

What exists today and is reused:

- `src/browserRunner/reportNames.ts · isDetailedReportName`: one shared name rule, used by the runner code of every site.
- A provider's document type can ask for a product read (`productReadFromFile`) and give a code rule for it (`productFromText`). Today only the `study_fund_annual` type of Harel and Phoenix does.
- `resolveFetchedKinds` runs the code rule first and the `file_classification` call second, once per account number when the site gives one, and never fails a delivery.
- A provider with `takesAllDocuments` creates the item of a kind the list lacks, when its type has `catalogTypeKey` (`fetchedRows.ts · planFetchedRows`). All six providers have it.
- `src/agents/shared/pdfText.ts · pdfText` returns the text of a PDF. For the Phoenix "חיים/פנסיה" files it returns every line with the words in the opposite order, and the letters in the normal order.

What was read on the real sites:

- Harel section list (saved page, 2026-12-20): "הכל", "שיניים", "גמל והשתלמות", "פוליסות בריאות", "פוליסות חיים", "פנסיה", "פוליסות בריאות קבוצתיות". Period list: "הכל", "שנתי", "רבעון 1", "רבעון 2", "רבעון 3". Every result row shows its section.
- Migdal report types (live mapping, 2026-11-24), with the site's own numbers: 48 "אישור על ניכוי מס במקור", 50 "דוח עזר ל161", 65 "דוח פירוט זכויות פנסיה", 32 "אישור מס", 34 "הצהרת הון", 39 "דוח שנתי", 40 "דוח שנתי מקוצר", 41 "דוח רבעוני", 19 "דוח פירוט בגין חוב", 38 "דוח ערכי פדיון", 45 "דוח פירוט הפקדות ותשלומים", 77 "פירוט הפקדות לפי סיווג תשלומים". Products: 0 "כל המוצרים", then per account ("פנסיה", "בריאות", "השתלמות", or the names of the account's products).
- Menora Mivtachim (code comments of the live mapping): report types `Yearly-Short`, `Yearly` (detailed), accumulation reports, `Q1` to `Q3`, `M01` to `M12`; sectors "כל התחומים", "פנסיה", "גמל והשתלמות", "ביטוח חיים", "ביטוח בריאות".
- Altshuler Shaham "פנסיה" tab for a year (saved page, 2026-12-25): "דוח רבעון 1", "דוח רבעון 2", "דוח רבעון 3", "דוח שנתי מפורט", "דוח שנתי מקוצר ואישורי מס".
- Meitav pension card for 2025 (saved page, 2026-12-24): "דוח שנתי מפורט דצמבר 2025", "דוח שנתי מקוצר דצמבר 2025".
- Phoenix: a sector "ביטוח כללי" exists next to "חיים/פנסיה" and "גמל והשתלמות" (code comment).

Constraints:

- The runner never reads a file.
- No real client file may enter the repository. Tests use text written by hand and synthetic PDF files.
- No file of a life insurance section of Harel, Menora Mivtachim or Migdal was ever seen. The first page of a Phoenix managers insurance short report was never seen either.

## Goals / Non-Goals

**Goals:**

- In the runner, a row can be dropped in one place only, for one of four named reasons.
- The worker decides what a file is from the file whenever the site's place does not say.
- Managers insurance reaches its own list item. A file of no use reaches no item.
- A second pension fund at one company gets its own files and, when the list has two items, its own item.
- No new model stage. No database migration.

**Non-Goals:**

- Changing how a file of a known place is handled (a pension section, a study fund card). It stays as today.
- Managers insurance for the annual report agent.
- Moving files that were filed before this change.

## Decisions

### 1. The four reasons are three shared functions and the year check

`src/browserRunner/reportNames.ts` gets two functions next to `isDetailedReportName`:

- `isPartYearReportName(name)`: the name names a quarter or a month ("רבעון", "רבעונ", "חודשי").
- `isHealthSectionName(name)`: the name holds "בריאות" or "שיניים".

Every site's row choice becomes one pure function that returns two lists: the rows to download, and the rows that were dropped, each with its reason (`other_year`, `part_year`, `detailed`, `health`). No other code path drops a row. A test per site checks that a row with an unknown name is in the first list.

Why words for health and not "everything": a health report holds medical details, the accountant does not need it, and it would be sent to a model to be read. The two words cannot match a pension fund, a study fund or a life insurance name.

Alternative considered: keep the lists of names per site and add the missing names ("פוליסות חיים", "ביטוח חיים", "הצהרת הון"). Rejected by the owner: the next unknown name is missed again.

### 2. A kind for "the place does not say"

The runner gives a third kind, `other`, to a file whose place holds no word it knows. The runner also sends, for every file, the place as the site prints it (`siteGroup`: the section, the product, the card header, and on Migdal the report type). `siteGroup` is new in the runner protocol and in `FetchedDocument`; the trace step shows it.

In `providers.ts`, every provider gets a document type with the key `other`: no `catalogTypeKey`, no item test, `productReadFromFile: true`, and the text rule of decision 9. `effectiveFetchKeys` always sends the key `other` to the runner.

On Migdal, a file of a report type other than "דוח שנתי מקוצר" also gets the kind `other`, with the product in `siteGroup`. A list of deposits of a pension fund is then read before it can land on the pension item.

### 3. Harel: three searches by section name

The owner decided (2026-12-26): the Harel download searches the sections "גמל והשתלמות", "פנסיה" and "פוליסות חיים", and no other. This is the one place of this change where a section is picked by its name.

`harel.ts`: the two rounds become three. `SECTOR_OF_KIND` gets a third entry, a label that holds "פוליסות חיים", and the round order is study fund, pension, life policies. `fetchSectorRound` stays as it is: it sets the section, the yearly period and the year, waits until every row shows that section and that year, walks every result page, and downloads a row once by its document id.

- The files of the first two rounds keep their kinds (`study_fund_annual`, `pension_annual`). The files of the third round get the kind `other` with the section in `siteGroup`, so their product is read from the file (decision 9).
- `resolveHarelSectors` keeps failing loudly when the option of "גמל והשתלמות" or of "פנסיה" is missing. A missing option of "פוליסות חיים" is logged and that round is skipped: a download that works today must not start to fail because of the new round.
- An empty table of the third round is the common case (most clients hold no life policy). It adds nothing, as an empty round does today.
- Health and dental sections are never searched, so the health drop reason is not needed on Harel.

Alternative considered: one search with the "all sections" choice. It was the plan until 2026-12-26. The owner chose the named sections: the download brings no health or dental rows, and each search is the one that works today.

### 4. Menora Mivtachim: one filter, one report type, three sectors by name

The owner decided (2026-12-26): the Menora download keeps its one report type, "שנתי מקוצר / אישור מס והצהרת הון", and adds the sector "ביטוח חיים" to the two sectors it ticks today.

`menora.ts`: `SECTOR_LABELS` becomes two lists. `REQUIRED_SECTORS` holds "פנסיה" and "גמל והשתלמות"; `OPTIONAL_SECTORS` holds "ביטוח חיים". The code reads the labels of the open sector list, ticks the required ones as today, and ticks an optional one only when the list offers it; a missing optional sector is logged. The read-back check uses the sectors that were ticked. `menoraKindOf` returns `other` for the sector "ביטוח חיים", and `selectMenoraRows` takes its rows.

- The report type stays `Yearly-Short`. The page itself says that the tax certificate and the capital declaration are in the annual report.
- Still one filter and one click on "בצע סינון". The download takes about as long as today.
- A sector list without "ביטוח חיים" must not fail a download that works today.
- No file of the sectors "גמל והשתלמות" and "ביטוח חיים" was ever seen. The filter of decision 14 decides what stays.

Alternative considered: one filter per report type that is not detailed, quarterly or monthly, over every sector except health. It was the plan until 2026-12-26. The owner chose the one report type and three sectors by name.

### 5. Migdal: three report types by name, every product except health

The owner decided (2026-12-26): the Migdal download searches the report types "דוח שנתי מקוצר", "הצהרת הון" and "אישור מס", and no other.

`migdal.ts`: `MIGDAL_ROUNDS` becomes a list of the three labels, `MIGDAL_REPORT_TYPES`, and one pure function. `migdalProducts(productOptions)` returns the products to search; it drops the placeholder (value -1), the "all products" choice (value 0) and the health products. `runRound` is used as it is for every search.

- "דוח שנתי מקוצר" is searched first. A dropdown without it fails the download, as today.
- A dropdown without "הצהרת הון" or without "אישור מס" is logged and that type is skipped: a download that works today must not start to fail because of the new types.
- The products are not named, because the product list differs from client to client and the name of a managers insurance product was never seen.
- With the lists seen, most accounts hold two or three products, so a login runs six to nine searches where it ran two.
- No file of "הצהרת הון" or of "אישור מס" was ever seen. The filter of decision 14 decides what stays: a file that does not hold the words is dropped.

Alternative considered: every report type except the full and the quarterly one (ten types, 20 to 30 searches). It was the plan until 2026-12-26. The owner chose three types by name.

Alternative considered: search each type once with "כל המוצרים". Rejected: health documents then come in the same list, and a row does not show its product.

### 6. A later search that fails does not lose the files

Today an error in any search fails the whole download, and the files of the earlier searches are lost. On Migdal the runner now keeps the files it has (Menora runs one filter, so it has no later search). When the first report type delivered at least one file and a later search throws, the runner stops searching, returns the files, and returns a list of the searches that failed. The worker writes that list on the download step of the trace. When the first report type itself fails, the download fails as today.

### 7. Meitav and Altshuler Shaham

`meitav.ts · selectMeitavRows` takes every row of the year that is not part-year and not detailed, from every card. The "once per title" key becomes the title and the card index. `meitavKindOf` returns `other` for a header it has no word for.

`altshulerShaham.ts`: the two fixed tab names and the one fixed report name go. The code reads the tabs the reports page shows and, in each tab, the reports listed for the year, and clicks every report that is not part-year and not detailed. The markup of the tab strip and of the report list is read first from the saved page of the production download of 2026-12-25 (kept 14 days). When a tab lists two reports with the same name, both are clicked. The area "דוחות תקופתיים – פסגות" of the page is not opened (owner, 2026-12-26). Every file then passes the filter of decision 14, and a kept file is read by the worker as today (`fundPartsFromFile`).

### 8. Phoenix

`phoenix.ts · selectPhoenixRows` no longer needs a known sector: `phoenixKindOfSector` returns `other` where it returned null, and a health sector is dropped with the reason `health`.

The page bar: `readPager` finds the current page by a button with a border, and the site today marks it with a bold inner element (`<span class="caption-1-bold">`), so the walk stops after page 1. The browser code now collects, for every number button, the number, the border width and whether the button or an element inside it is bold. A new pure function chooses the current page: the single bold button, else the single button with a border, else none. When it answers "none" and the bar shows more than one page, the walk fails with a clear error.

### 9. One text rule that names the product of a file

A new pure function in its own file, `documentFetch/productOfText.ts`, takes the text of a file and returns one of: study fund, provident fund, pension fund, managers insurance, life insurance with no savings, or null. It also returns the words that decided, for the trace, and never the rest of the line.

- It uses the existing `fundProductOfTitle` for the title "אישור מס עבור …".
- It adds the marks of `specs/document-fetch/spec.md` for a pension fund, managers insurance and a policy with no savings.
- Every line is tested three ways: as read, with the words in the opposite order, with the letters in the opposite order. `fundProductOfTitle` tests letters only, and that is why it finds nothing in the Phoenix "חיים/פנסיה" files.

Where it is plugged in:

- The `other` type of every provider: the answer gives the kind (`study_fund_annual`, `pension_annual`, `life_insurance_annual`), or `leftOut`.
- The Phoenix `pension_annual` type: the runner gives that kind to every file of "חיים/פנסיה", and the sector holds three products. The answer "managers insurance" changes the kind; "no savings" gives `leftOut`.
- The `study_fund_annual` type of Harel and Phoenix keeps `fundProductOfTitle`, as today.

`resolveFetchedKinds` decides which files to read from the kind the runner gave, before any kind is corrected, so no file is read twice.

The model round: `kindOfReadType` already maps the catalog type the call names to the provider's kind. One addition: for a file of the kind `other`, an answer that maps to no kind of the provider gives `leftOut`, and a call that fails gives `leftOut` with the reason "could not be read". For a file of a known kind the old rule stays: no answer keeps the runner's kind.

### 10. "Left out"

The result of a text rule and `FetchedProductRead` get one more optional field, `leftOut`, with a reason. In `deliver.ts`, right after `resolveFetchedKinds`, the files with `leftOut` are removed from the list that the storing, the item plan, the item choice and the texts use. They stay in the trace step. When no file remains, the delivery ends with the existing "no documents on the site" outcome.

Why not keep the file with no item: a file with no item is shown to the planner as an unlisted file, and the planner then talks about it.

### 11. Managers insurance as a third type

Phoenix, Harel, Menora Mivtachim and Migdal get a document type with the key `life_insurance_annual`, `catalogTypeKey: 'life_insurance_savings'`. Its item test: the name names the company and "ביטוח מנהלים" or "פוליס". The item test of `pension_annual` of these four also refuses such a name. One shared helper builds the type from the company name pattern.

When the client's agent type has no such catalog type (after `profile.fetchTypeKey`), `deliver.ts` passes the provider description without this type, so a file decided as managers insurance maps to no kind and is left out.

Each of the four providers has a function that gives the product noun of a file. Each gets the noun "ביטוח המנהלים" for the new kind.

### 12. The fund of a pension file chooses between two pension items

A new pure function in its own file, `documentFetch/pensionFundOfText.ts`, returns `'comprehensive' | 'supplementary' | null` from the text of a file. It reads the fund name line ("שם קרן הפנסיה") and the annual report title, tests every line the three ways of decision 9, and answers "supplementary" when the fund name holds "משלימה" or "כללית".

`FetchedDocument` gets one optional worker-side field, `pensionFund`. `deliver.ts` sets it for every file whose kind is `pension_annual` after the product read, for every provider that does not cut its files by fund. A new pure function in `fetchedRows.ts`, `pensionFundTargetRow(type, doc, rows)`, applies the rule of `specs/document-fetch/spec.md`. `deliver.ts · targetDocIdFor` asks in this order: `readNamedRow`, then `pensionFundTargetRow`, then `fetchedTargetRow`.

Why only when an item names "משלימה" or "כללית": an item named only "קרן פנסיה — מגדל" does not say which fund it is, and a guess would move files between items for clients who are fine today.

### 13. The runner image

The runner code and the runner answer change (`siteGroup`, the kind `other`, the list of failed searches), so `RUNNER_PROTOCOL_VERSION` in `src/browserRunner/protocol.ts` goes from 7 to 8. The worker then refuses an old runner image with a clear message.

### 14. A site can keep only the files with the capital declaration certificate

The owner's rule (2026-12-26): the accountant needs only a file that holds the words "אישור מס להצהרת הון". Every other downloaded file is dropped. The rule is switched on per site, and this change switches it on for all six fund sites: Altshuler Shaham, Phoenix, Harel, Migdal, Meitav and Menora Mivtachim. The rule runs only for a client of the capital declaration agent: the words name the certificate of the capital declaration, and the annual report agent needs other papers.

- A provider description gets one optional flag, `keepsOnlyCapitalDeclarationFiles`. All six fund sites set it.
- On Harel the filter drops the short reports of the section "גמל והשתלמות": the words are only in the separate tax certificate file. The owner accepted this (2026-12-26). The product read of an account keeps working, because the title "אישור מס עבור <product>" is in the kept file. A study fund item is then approved from the tax certificate file alone; task 2.5 checks that the file check accepts it.
- On Phoenix the filter runs before the product read of decision 9. A risk policy and a file of "ביטוח כללי" are dropped by the filter, with no model call, so the `leftOut` answer of decision 10 is rarely reached there. The year is still filtered in the download, by the report name (decision 8), as the owner asked.
- On Phoenix the one-page file of the row "אישור מס פנסיה לשנת <year>" holds the words and is kept next to the short report. The pension fund item then gets two files. The code does not drop it: no rule may drop a file by its name on the site.
- A new pure function in its own file, `documentFetch/capitalDeclarationText.ts · holdsCapitalDeclarationCertificate(text)`, answers whether a text holds the words. It collapses runs of spaces and tests every line three ways: as read, with the words reversed, with the letters reversed. The three-way line test is one shared helper, used also by the text rules of decisions 9 and 12.
- A new function in its own file, `documentFetch/keepCapitalDeclarationFiles.ts · keepCapitalDeclarationFiles(fetched)`, reads the text of every file with `pdfText` and returns two lists: the kept files, and one decision per downloaded file (name, place on the site, kept or dropped, reason). The reasons are `words_found`, `words_not_found`, `no_text` and `copy`. A file whose bytes equal an earlier file of the same download is dropped as `copy` (compared by a sha256 hash).
- `deliver.ts` calls it first, before `resolveFetchedKinds` and before anything is stored, and goes on with the kept files only. The dropped files are never uploaded and never reach a model. When no file is kept, the delivery ends with the existing "no documents on the site" outcome.
- One new trace step, `document_fetch.files_filtered`, carries the decisions. It is written also when nothing was dropped. The step modal shows one Hebrew line per file.

Why no model call for a file with no text: the owner chose to drop it. A file that a site gives as a download and that has no text is rare, and a model call for it would cost more than it is worth.

Why before everything else: a dropped file must not be stored, must not be cut by fund, and must not be sent to the file checks.

Alternative considered: keep the dropped files for the admin for 14 days. Rejected by the owner: a dropped file is discarded.

## Risks / Trade-offs

- [A Migdal download runs six to nine searches where it ran two, and takes longer; the site may end the login or see a robot] → "דוח שנתי מקוצר" is searched first, and a later failure keeps its files (decision 6). The log shows how many searches ran and how long they took. Task 12.4 is the check on a real account.
- [The section "פוליסות חיים" of Harel and the sector "ביטוח חיים" of Menora were never used by the code] → Each one reuses the code of the search that works today. Tasks 12.3 and 12.4 are checks on real accounts. Until they pass, these two are not proven.
- [Harel searches three sections by name: a product the site puts in a new section does not arrive] → The owner accepted this (2026-12-26). The section list is saved with every login (the page text of the reports step), so a new section can be seen there.
- [More files reach an item: a short report, a tax certificate, a capital declaration paper] → The file check reads them in order and approves the item on the first good one, as on Harel today. The texts to the client count more documents.
- [More `file_classification` calls, one per file that neither its place nor its text explains] → It is the existing stage and its existing model. The trace step shows which files needed it.
- [A file of no use is read by a model before it is left out (a car insurance policy on Phoenix)] → Health and dental are dropped before the download. Every other file is read like any file a client sends.
- [The two health words are a name rule too] → They can only drop a health or dental section. A row dropped for this reason is logged with its section.
- [The marks of the text rule were read on Phoenix files only] → A file the rule does not recognise goes to the model call.
- [A wrong file reaches a pension item because its place said "pension" (a Migdal product search)] → On Migdal only the short report keeps the place's guess (decision 2). Elsewhere it is today's behavior, and the file check of the item refuses a file with no balance.
- [The bold mark of the Phoenix page bar was read from one production session] → The old border test stays as the second way. When neither finds the page, the download fails loudly.
- [A dropped file is not stored, so nobody can look at it later] → The trace step names it and gives the reason. The owner accepted this.
- [A site prints the words in another form (a line break inside the words, another wording)] → The file is dropped and the item stays open, so the agent asks the client for the document. The trace step shows "words not found" for a file that was expected to pass.
- [The saved Altshuler page is deleted on 2027-01-08] → Task 7.1 reads it first.

## Migration Plan

1. Deploy the worker and the runner image together (the protocol number forces it).
2. No data step. Items and files of earlier downloads stay as they are.
3. Roll back: deploy the earlier commit of both. Nothing in the database depends on the new code.

## Open Questions

- How long does a full Migdal download take on a real account, and what do the files of "הצהרת הון" and "אישור מס" hold? Task 12.4 answers both.
