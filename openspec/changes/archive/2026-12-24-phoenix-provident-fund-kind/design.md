## Context

See proposal.md for the incident, the motivation and the test of 2026-12-24.

How a Phoenix file reaches its item today:

- The runner (`src/browserRunner/phoenix.ts`) walks the reports list. A row shows a date, a report name and a sector. `phoenixKindOfSector` gives `pension_annual` to a sector that contains "פנסיה" and `study_fund_annual` to a sector that contains "השתלמות". The sector "גמל והשתלמות" holds provident funds too, so a provident fund file leaves the runner as `study_fund_annual`.
- A Phoenix file carries no account number. The list shows none.
- The worker's delivery (`documentFetch/deliver.ts`) already has the product read of `harel-provident-fund-kind`: `resolveFetchedKinds` runs first, reads every file whose kind the provider marks `productReadFromFile`, and corrects the kind. The read is one `file_classification` call (`fetchedProductReader` → `analyzeFile`). Only Harel's `study_fund_annual` has the flag.
- After the kinds are final, `planFetchedRows` creates an item for a kind the list lacks, and `fetchedTargetRow` picks the item of a kind the list has. With no employer name on the file, `fetchedTargetRow` returns the first live item that matches the kind and the site.
- Every file of one item is checked "until one passes" (`verifyBatchAndReplan`). A second file on an approved item is never opened.
- The project cannot read the text of a PDF in code. `pdf-lib` writes PDFs and cuts pages; it does not return text.

What the test on the two real Phoenix files showed:

- `pdfjs-dist` 4.10.38 reads both files in Node 22. It returns one text item per Hebrew letter, in reading order, with a position for each. Words come back only after the letters of one line are joined by their positions.
- `pypdf` returns the same letters in the opposite order inside each line. So the letter order depends on the tool, and a rule must not depend on it.
- The title line is "אישור מס עבור קרן השתלמות:" in file 1 and "אישור מס עבור קופת גמל להשקעה:" in file 2.
- The word "גמל" appears 6 times in file 1 (the study fund), in "הפניקס פנסיה וגמל בע"מ" and in "קופת הגמל". The word "השתלמות" appears 0 times in file 2.

What the same test showed on the three real Harel files of account 167211295 (a provident fund, the incident of 2026-12-15):

- The tax certificate file ("אישור מס דוח שנתי מקוצר") holds the title line "אישור מס עבור קופת גמל:".
- The short report file ("דוח תקופתי מקוצר") holds no such line. Its heading is "דוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025".
- The full report file ("דוחות תקופתיים") holds no such line. Its heading is "דוח שנתי מפורט בקופת גמל, בקרן השתלמות ובקופת גמל להשקעה", and the word "השתלמות" appears in it twice. The download no longer takes this file.
- So a Harel account is decided by one of its files, and a rule that looks at headings or counts words would be wrong.
- The project's synthetic Harel file (`evals/files/harel_provident_fund_2025.pdf`) gives its text to the same library with the title line intact.

Constraints:

- The worker never touches a browser; the runner never calls a model.
- `docs/pipeline.md`: every decision of the flow is one named, single-purpose function.
- The requirement "Fetched files are exempt from content analysis" (`document-fetch`) stays as it is: no answer of the read is stored on the file.

## Goals / Non-Goals

**Goals:**

- A Phoenix file from the shared sector gets the kind of its real product before any item is chosen, by code, with the same answer every time.
- A Harel account of the shared group is decided the same way, and its model call goes away when one of its files holds the title.
- A file goes to its own item when the list holds two items of one kind at the same site.
- The client texts name the product of each file.
- No regression: when nothing can be read, the result is exactly today's result.

**Non-Goals:**

- No change to the runner, the runner contract or `RUNNER_PROTOCOL_VERSION`.
- No change to the `file_classification` prompt, schema or model, and no new eval case: the model read is the same call Harel uses.
- No new kind and no new catalog type. A provident fund uses the kind `pension_annual` and the catalog type `pension_provident`.
- No change to the rule "files of one item are checked until one passes".
- No other use of the PDF text (the file check, the classifier, the planner).

## Decisions

### 1. A shared function returns the text of a PDF

A new file in `src/agents/shared/` (for example `pdfText.ts` · `pdfText(buffer)`) returns the text of a PDF as lines. It uses `pdfjs-dist` (the legacy build, which runs in Node without a browser).

- The letters of one line are joined by position: no space between neighbours, a space when the gap is wider than a part of the letter height, a new line when the height changes.
- It reads at most a fixed number of pages and refuses a file over a size cap. A Phoenix report has 2 pages and about 70 KB.
- It runs with `isEvalSupported: false`, and the dependency is pinned at 4.10.x. Versions before 4.2.67 could run code from a crafted file when that option was on.
- It throws when the file is not a PDF or cannot be parsed. The caller counts that as "no text".
- It has a time limit, so a file that makes the parser hang cannot hold the delivery.

Why `pdfjs-dist`: it is pure JavaScript, so the worker image needs no system package. `pdftotext` needs a system package in the image. `pypdf` is Python.

### 2. The title rule is one pure function, shared by Phoenix and Harel

A pure function (for example `fundProductOfTitle(text)`, in its own file in `documentFetch/`) returns `{ kind, title }` or null. Both sites print the same title line, and both use the same two kind keys, so one function serves both.

- It finds every line that holds "אישור מס עבור" and takes the words after it, up to a colon or the end of the line.
- Each line is tested as read and also with its letters in the opposite order, because the letter order depends on the tool that wrote and read the PDF (see Context).
- A title that holds "השתלמות" gives `study_fund_annual`. A title that holds "גמל" and not "השתלמות" gives `pension_annual`. Any other title gives nothing.
- When the file holds several titles, they must all give the same kind. If they do not, the function returns null.
- It looks at nothing outside these titles.

The function takes a string, so its tests need no PDF.

Alternatives considered:

- Count the words "השתלמות" and "גמל" in the whole file. The word "גמל" is in every Phoenix file.
- Decide by "השתלמות" anywhere in the file. It worked on the two files, but a provident fund report that mentions a study fund in a note would be read wrong. The title is the one line whose job is to name the product.
- Keep the model call as the only read (the first version of this plan). It costs a call per file and can answer differently on the same file.

### 3. Code reads first, the model reads second

`FetchDocumentType` gets an optional rule beside the existing flag (for example `productFromText(text) → { kind, title } | null`). The Phoenix `study_fund_annual` type sets the flag and the rule. The Harel `study_fund_annual` type keeps its flag and gets the same rule. A type with the flag and no rule is read by the model only, as today.

`resolveFetchedKinds` gets a second reader as a parameter: a function that returns the text of a document. For each account group it works in two rounds:

1. The text round, when the type has a text rule: go over the files of the account in download order, get the text of each and ask the rule, until one file answers. An error while reading the text counts as no answer for that file.
2. The model round, only when the text round gave nothing: ask the model reader file by file until one answer maps to a kind, as today.
3. When neither round gave a product: keep the runner's kind, as today.

The text round finishes for the whole account before the first model call. In the Harel incident the first file of the account has no title and the second has one; a round per file would pay a model call for the first file for nothing.

The rule returns the provider's own kind, so no catalog mapping is needed for it. The model answer is mapped through `kindOfReadType`, as today.

A Phoenix file has no account number, so `accountsNeedingRead` makes each file a group of one. A Harel account is a group of its files, as today.

Both readers are parameters, so the tests of `resolveFetchedKinds` run with no PDF and no model.

### 4. The read keeps what it found on the document

The model reader returns an answer object `{ documentType, matchedDocumentId }` in place of a string. `fetchedProductReader` fills `matchedDocumentId` from `analysis.matched_document_id`, which `analyzeFile` already cleaned with `validate_classification`.

`resolveFetchedKinds` keeps the result of the deciding file:

- on the account entry of the report, for the trace: how it was decided (`file_text` or `model`), the title found, the item id the model named;
- on every document of the account, in a new optional worker-side field of `FetchedDocument` in `documentFetch/types.ts` (for example `productRead: { source, title, matchedDocumentId }`). It is set only when a product was read. It never crosses the runner contract.

### 5. One function chooses the item the read named

A new pure function in `documentFetch/fetchedRows.ts` (for example `readNamedRow(type, doc, clientDocs)`) returns a row or null. `type` is the provider's document type that owns the document after the kind was corrected.

- The candidates are the client's rows that are not retired and not `not_required`, and for which `type.matchesRequiredDocument(row)` is true. This one test covers "names the site" and "is of the kind".
- A read from the text: the candidates whose name holds the title, after spaces are normalised. Exactly one candidate gives that row. None or several give null.
- A read by the model: the candidate whose id is `matchedDocumentId`, else null.

`targetDocIdFor` in `deliver.ts` asks `readNamedRow` first and `fetchedTargetRow` second. `planFetchedRows` is not changed.

Both parts are for every provider with the read. The specs carry the rule in `document-fetch`.

### 6. Product words for Phoenix

`phoenixProductNoun` takes the document, not only the kind:

- `study_fund_annual` → "קרן ההשתלמות";
- `pension_annual` with `productRead` set → "קופת הגמל" (a file of the shared sector that is not a study fund is a provident fund; pension funds sit under the pension sector);
- `pension_annual` without it → "הפנסיה".

The "also found" sentence gets a kind, not a document. It uses the words of the delivery's documents of that kind, each once. The email subject gets "קופת גמל" by the same rule.

### 7. The trace step

No new audit action: the step is the existing `document_fetch.product_read`. Each entry gets how the product was decided, the title found, and the name of the named item (the caller passes the client's list, so `productReadDetail` stays pure). The step summary in `web/src/components/stepSummary.ts` shows these, and labels an entry with no account number by its file name, so two Phoenix lines can be told apart.

### 8. Test data

- One synthetic PDF, `evals/files/phoenix_provident_fund_2025.pdf`, made with the same generator as the other files there. It holds the title "אישור מס עבור קופת גמל להשקעה", the company name "הפניקס פנסיה וגמל בע"מ" and the words "קופת הגמל".
- The test of the PDF text function reads this file. The mock Phoenix fetch (`DOCUMENT_FETCH_MOCK=true`) returns it as one more document tagged `study_fund_annual`, as the real site would tag it.
- The test of the PDF text function also reads the synthetic Harel file that is already in that folder (`harel_provident_fund_2025.pdf`, titled "אישור מס עבור קופת גמל"). The mock Harel fetch already returns it.
- The real files of the two incidents are never committed. One task runs the new code on them by hand.

## Risks / Trade-offs

- [The proof is two Phoenix files and one Harel account, all of 2025] → A file with another layout gives no title and goes to the model read, and then to today's behaviour. The trace line says how each file was decided, so a change of layout is visible.
- [No real Harel study fund file was tested] → If its files hold no title line, the account is read by the model, exactly as today. The only new risk is a title that names the wrong product, and a tax certificate names its own product.
- [Harel now attaches a file to the item the title names] → Only when exactly one live Harel item of the kind holds the words of the title; else today's choice stands.
- [The synthetic PDF stores its letters differently from the real files] → The rule tests both letter orders, and one task checks the two real files.
- [A crafted or broken PDF] → The file comes from the site the client logged in to. The parser runs with code execution off, a page cap, a size cap and a time limit, and every error is caught and counted as "no text".
- [The text of a file from outside is read by code] → It is used for one fixed pattern and one string comparison. It is not sent to a model on this path.
- [The title names no single item: two items hold the same words] → The file goes to the first matching item, as today.
- [The model names a wrong item on the fallback path] → `readNamedRow` accepts only a live item of the same site and kind. The item's own check (`verify_extraction`, `expected_type`) still runs afterwards.
- [The parser writes warnings about fonts to the log] → Its log level is set to errors only.
- [A new dependency in the worker image] → Pure JavaScript, no system package, pinned version.
- [A pension-sector file and a provident fund file get one new item together when the list has no Phoenix item of the kind] → One item per kind is today's rule for created items. Not changed here.

## Migration Plan

- No database migration and no runner image change.
- `npm install` adds one dependency; the worker image is rebuilt by the normal deploy.
- Rollback: remove the flag and the rule from the Phoenix spec, and the rule from the Harel spec. Phoenix then behaves as today, and Harel reads by the model as today. The item rule stays harmless: without a read no item is named.
- The client of the incident is not repaired by code. The provident fund file is on the platform under the study fund item.

## Open Questions

- The Harel word for a provident fund stays "הפנסיה". The same rule as decision 6 fits Harel and can be turned on later.
