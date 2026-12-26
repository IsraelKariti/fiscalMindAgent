## Context

See proposal.md for the reason. This file says how the change is built.

Two programs take part in a website download:

- **The runner** (`src/browserRunner/*`) opens the site and downloads files. It gives every file a kind: `pension_annual` or `study_fund_annual`. It decides from the place on the site (a tab, a sector, a card), never from the file.
- **The worker** (`src/agents/declarationOfCapital/documentFetch/*`) gets the files, may correct the kind by reading the file (`fetchedKinds.ts · resolveFetchedKinds`), chooses the list item (`fetchedRows.ts`), and writes the texts to the client (`providers.ts`).

What exists today and is reused:

- `src/browserRunner/reportNames.ts · isDetailedReportName`: one shared name rule, used by the runner code of every site.
- A provider's document type can ask for a product read (`productReadFromFile`) and give a code rule for it (`productFromText`). Today only the `study_fund_annual` type of Harel and Phoenix does.
- `resolveFetchedKinds` runs the code rule first and the `file_classification` call second, and never fails a delivery.
- A provider with `takesAllDocuments` creates the item of a kind the list lacks, when its type has `catalogTypeKey` (`fetchedRows.ts · planFetchedRows`).
- `src/agents/shared/pdfText.ts · pdfText` returns the text of a PDF. For the Phoenix "חיים/פנסיה" files it returns every line with the words in the opposite order, and the letters in the normal order.

Constraints:

- The runner never reads a file. So the runner cannot tell a pension fund row from a managers insurance row on Phoenix: both are named "דוח מקוצר לשנת <year>".
- No real client file may enter the repository. Tests use text written by hand and synthetic PDF files.
- The first page of a real managers insurance short report was never seen. Only later pages were (the owner's screenshots of 2026-12-25).

## Goals / Non-Goals

**Goals:**

- One shared name rule for "short report", used by Harel and Phoenix for pension rows only.
- The Phoenix list is read to its last page.
- A Phoenix file of the "חיים/פנסיה" sector is filed by what the file itself prints.
- A second pension fund at one company gets its own file and, when the list has two items, its own item.
- No new model call. No database migration.

**Non-Goals:**

- Finding managers insurance on Harel, Migdal, Menora Mivtachim, Meitav and Altshuler Shaham.
- Any change to the provident fund and study fund rows of any site.
- Two pension funds at Altshuler Shaham. That site gives one file for the whole pension tab, and the change `altshuler-file-split-by-fund` owns the cutting of its files.
- Managers insurance for the annual report agent. Its list has no managers insurance type, so for its clients the Phoenix files are handled as today.
- Moving files that were filed before this change.

## Decisions

### 1. One name rule for a short report, in the runner

Add `isShortReportName(name)` next to `isDetailedReportName` in `src/browserRunner/reportNames.ts`. It is true when the name holds "מקוצר" as a whole word and, after trimming, does not open with "אישור מס".

- "דוח תקופתי מקוצר" (Harel) → true.
- "דוח מקוצר לשנת 2025" (Phoenix) → true.
- "אישור מס דוח שנתי מקוצר" (Harel) → false.
- "אישור מס ביטוח חיים מקוצר לשנת 2025" (Phoenix) → false.
- "אישור מס פנסיה לשנת 2025" (Phoenix) → false.

Why a "must hold מקוצר" rule and not a "must not be a tax certificate" rule: the owner's rule is "only the short report". A row with a new wording is then skipped and logged, and nobody gets a wrong file. The cost: a site that renames its short report gives no pension file until the code is updated. The log line and the "no documents" outcome make that visible.

Alternative considered: keep every row and drop the extra files in the worker by reading them. Rejected: it downloads files only to throw them away, and the rule the owner asked for is about what is downloaded.

### 2. Harel: the rule is applied in the pension round only

`harel.ts · fetchSectorRound` already skips `isHarelFullReport` rows. For the round of the kind `pension_annual` it also skips a row when `isShortReportName(row.docType)` is false, and logs the report type. The round of `study_fund_annual` is not touched.

The choice is a small pure function (`harelRowTaken(kind, docType)`), so `tests/harelSectors.test.ts` can test it without a browser.

### 3. Phoenix: the rule is applied to the pension sector only

`phoenix.ts · selectPhoenixRows` keeps a row of the kind `pension_annual` only when `isShortReportName(row.name)` is true. Rows of the kind `study_fund_annual` are chosen as today. A second pure function returns the rows this rule skipped, for the log, as the existing function for detailed rows does.

### 4. Phoenix: the current page is read from the bold mark

`phoenix.ts · readPager` finds the current page by a button with a border. The site today marks the current page with a bold inner element (`<span class="caption-1-bold">`), so the function answers "no current page" and the walk stops after page 1.

The fix: the browser code collects, for every number button, three facts (the number, the border width, whether the button or an element inside it is bold: a class name that holds "bold", or a computed font weight of 600 or more). A new pure function chooses the current page from these facts: the single bold button, else the single button with a border, else none. When it answers "none" and the bar shows more than one page, the walk fails with a clear error. It does not stop quietly with page 1 only.

Why fail: a quiet stop gave a client a wrong result on 2026-12-24 ("no pension reports were found"). A failed download is retried or reported.

Alternative considered: use the site's own filters (sector, year) to make the list short. Rejected: the specification says the walk never uses them, because they were not reliable when the site was mapped.

### 5. Phoenix: the product of a pension sector file is a second text rule

A new pure function in its own file, `documentFetch/phoenixPensionSectorProduct.ts`, takes the text of a file and returns one of: pension fund, managers insurance, life insurance with no savings, or null.

- Every line is tested three ways: as read, with the words in the opposite order, with the letters in the opposite order. The existing `fundProductOfTitle` tests letters only, and that is why it finds nothing in these files.
- The marks and their order are in `specs/phoenix-fetch/spec.md`.
- The function also returns the words that decided ("שם קרן הפנסיה", "שם חברת הביטוח", "ללא מרכיב חיסכון"), for the trace. It never returns the rest of the line, because the line holds the client's details.

It is plugged in through the fields that exist:

- Phoenix gets a third document type, key `life_insurance_annual`, `catalogTypeKey: 'life_insurance_savings'`. Its item test: the name mentions Phoenix and "ביטוח מנהלים" or "פוליס".
- The Phoenix `pension_annual` type gets `productReadFromFile: true` and `productFromText` = the new function. The item test of `pension_annual` also refuses a name with "ביטוח מנהלים" or "פוליס".
- `resolveFetchedKinds` decides which files to read from the kind the runner gave, before any kind is corrected. So a provident fund file of the "גמל והשתלמות" sector, which becomes `pension_annual` after its own read, is not read a second time.
- The model round needs no change: `kindOfReadType` already maps the answer `life_insurance_savings` to the type with that `catalogTypeKey`, and `pension_provident` to `pension_annual`.

**"Left out"** is new. The result of a text rule gets one more optional field, `leftOut: true`, and `FetchedProductRead` carries it. In `deliver.ts`, right after `resolveFetchedKinds`, the files with `leftOut` are removed from the list that the item plan, the item choice and the texts use. They stay in the trace step. When no file remains, the delivery ends with the existing "no documents on the site" outcome.

Why not attach the file to nothing but keep it in the client's files: a file with no item is shown to the planner as an unlisted file, and the planner then talks about it. The file is of no use for a capital declaration.

**Only for an agent type that has the type.** The read runs when the client's document list has the catalog type `life_insurance_savings` (after `profile.fetchTypeKey`). `deliver.ts` checks this once and, when the type is missing, calls `resolveFetchedKinds` with a copy of the Phoenix description whose `pension_annual` has no read. This keeps the annual report agent exactly as today.

Alternative considered: add the sector to the files the runner sends, and decide in the runner. Rejected: the runner cannot read a file, and the sector is the same for all three products.

### 6. Managers insurance words for the client

`providers.ts · phoenixProductNoun` gets the noun "ביטוח המנהלים" for the new kind. The confirmation, the "also found" sentence and the email already build their text from this function, so they need no other change. The Phoenix block of the planner input lists the three types from the provider description, so it names managers insurance by itself.

### 7. The fund of a pension file chooses between two pension items

A new pure function in its own file, `documentFetch/pensionFundOfText.ts`, returns `'comprehensive' | 'supplementary' | null` from the text of a file. It reads the fund name line ("שם קרן הפנסיה") and the annual report title, tests every line the three ways of decision 5, and answers "supplementary" when the fund name holds "משלימה" or "כללית".

`FetchedDocument` gets one optional worker-side field, `pensionFund`. `deliver.ts` sets it for every file whose kind is `pension_annual` after the product read, for every provider that does not cut its files by fund. The text of a file is read once and reused when the product read already read it.

A new pure function in `fetchedRows.ts`, `pensionFundTargetRow(type, doc, rows)`, applies the rule of `specs/document-fetch/spec.md`. `deliver.ts · targetDocIdFor` asks in this order: `readNamedRow`, then `pensionFundTargetRow`, then `fetchedTargetRow`. The new function answers null whenever the rule does not apply, so every other case stays as today.

Why only when an item names "משלימה" or "כללית": the list is written by the planner and the client. An item named only "קרן פנסיה — מגדל" does not say which fund it is, and a guess would move files between items for clients who are fine today.

Alternative considered: create a second pension item by code when two funds are found. Rejected for this change: it changes the client's list without the client saying so, and the owner did not ask for it. Both files on one item is what happens today, and the file check reads them one after the other.

### 8. Meitav: the "once per title" key includes the card for a pension fund

`meitav.ts · selectMeitavRows` builds the key `${kind}|${title}`. For a card whose header holds "פנסיה", the key becomes `${kind}|${title}|${card index}`. The function gets the card header and the card index from its caller. Cards of a provident fund keep the old key.

Why not for every card: the old rule was written for provident fund cards that list the same report twice. Nothing in the 59 real files says it is wrong there, so it stays.

### 9. The runner image

The runner code changes (Harel, Phoenix, Meitav), so `RUNNER_PROTOCOL_VERSION` in `src/browserRunner/protocol.ts` goes from 7 to 8. The worker then refuses an old runner image with a clear message.

## Risks / Trade-offs

- [The first page of a managers insurance short report was never seen, so the marks may be missing from a real file] → Code then gives no answer and the `file_classification` call decides. When that fails too, the file is handled as a pension fund, as today. The trace step shows which way decided. Task 9.2 is a check on a real download.
- [The row "דוח מקוצר לשנת <year>" of managers insurance may hold no "אישור מס להצהרת הון" paragraph, and the skipped row "אישור מס ביטוח חיים מקוצר" may be the only place of it] → Not known today: that file was never seen. Task 9.2 checks it on a real download. If the paragraph is missing, the owner decides whether managers insurance needs the tax certificate row too.
- [A site renames its short report and the pension download brings nothing] → The skipped rows are logged with their names, and the client gets the "no documents" text, not a wrong file.
- [The bold mark of the Phoenix page bar was read from one production session] → The old border test stays as the second way. When neither finds the page, the download fails loudly.
- [A file of life insurance with no savings is left out, and an accountant may still want it] → It is listed in the trace step with its product. The site still has it.
- [Two files of one company on one pension item] → As today. The file check reads them in order and approves the item on the first good one.
- [The Meitav second card was never seen on a real account] → The rule is tested with made rows only. Task 9.3 is the check on a real account, when one exists.

## Migration Plan

1. Deploy the worker and the runner image together (the protocol number forces it).
2. No data step. Items and files of earlier downloads stay as they are.
3. Roll back: deploy the earlier commit of both. Nothing in the database depends on the new code.

## Open Questions

- Does the short report of managers insurance hold the paragraph "אישור מס להצהרת הון"? Task 9.2 answers it. The answer does not change the code of this change. It may add one more row name to the Phoenix rule later.
