## Why

The Phoenix website download files a provident fund report (קופת גמל, also קופת גמל להשקעה) as a second study fund report. Nobody reads that file, and the agent then asks the client to send the report it already holds.

Seen in production on 2026-12-24 (client `b948c310-c581-406a-a7f5-d00b8fd2d631`, fetch session `6e4bcb3e-8925-449c-ab85-1db46e4e599f`):

- The client's list held three Phoenix items: a study fund, a pension fund and a קופת גמל להשקעה.
- The download brought 2 files. Both are named "דוח שנתי מקוצר ואישור מס 2025". Both sit on the site under the sector "גמל והשתלמות".
- The confirmation said: "הצלחתי למשוך 2 דוחות שנתיים של קרן ההשתלמות שלך מהפניקס".
- Both files were attached to the study fund item.
- The `file_content_extraction` call read the first file and approved the item. The second file was never opened.
- The planner then wrote: "מהמשיכה הגיעו רק דוחות של קרן ההשתלמות, ולא של קרן הפנסיה ושל קופת הגמל להשקעה", and asked the client to download them herself.

The cause: the Phoenix reports list has one sector, "גמל והשתלמות", for study funds and provident funds. The download marks every file of that sector as a study fund (`phoenixKindOfSector` in `src/browserRunner/phoenix.ts`). A row of the list shows a date, a report name and the sector, and none of them names the product.

Harel had the same fault, and the change `harel-provident-fund-kind` (2026-12-20) fixed it there with a model call. The owner asked for a fix in code, with no model, so the result is always the same, for Phoenix and for Harel.

A test on 2026-12-24 showed that code can do it. Both real Phoenix files of the incident were read as text with three tools (`pdftotext`, `pypdf`, and `pdfjs-dist` in Node). Each file has one title line that names its product:

- File 1: "אישור מס עבור קרן השתלמות:".
- File 2: "אישור מס עבור קופת גמל להשקעה:".

The single word "גמל" does not tell the files apart. It appears 6 times in the study fund file, in the company name "הפניקס פנסיה וגמל בע"מ" and in the words "קופת הגמל".

The same test ran on the three real Harel files of the incident of 2026-12-15 (one provident fund account, 167211295):

- The tax certificate file holds the same kind of title: "אישור מס עבור קופת גמל:".
- The short report file holds no such title. Its heading is "דוח שנתי בקופת הגמל הראל קופת גמל לשנת 2025".
- The full report file holds no such title. Its heading names three products: "דוח שנתי מפורט בקופת גמל, בקרן השתלמות ובקופת גמל להשקעה". This file is no longer downloaded.

So for Harel the title decides the account, not each file: one file of the account holds it.

## What Changes

- For every Phoenix file that comes from the "גמל והשתלמות" sector, code reads the text of the file and finds the title line of the tax certificate ("אישור מס עבור …"). The product named in that title decides the kind of the file, before the item is chosen. No model is called.
- A file whose title names a provident fund is handled as the Phoenix pension / provident kind. A file whose title names a study fund is handled as today.
- The same title also chooses the list item, in code: the file goes to the Phoenix item of its kind whose name holds the product of the title ("קופת גמל להשקעה"). This matters when the list holds two items of one kind at the same company (a pension fund and a קופת גמל להשקעה).
- Harel gets the same code read. Harel gives an account number per file, so the title found in one file of an account decides every file of that account.
- Only when code finds no title (the file has no text, the title is missing, or two titles disagree), the platform reads the product with the existing `file_classification` call, as Harel does today. The item that call names is then used in the same way.
- When neither way gives a product, the file is handled as today. The delivery never fails because of this read.
- The client texts of the delivery name the real product: a provident fund file is called "קופת הגמל", not "קרן ההשתלמות" and not "הפנסיה".
- The trace gets the same step as for Harel (`document_fetch.product_read`). It shows, per file, which product was decided, how it was decided (the text of the file, or a model call), and which list item was named.

Not in this change:

- The Phoenix sector "חיים/פנסיה". Its files stay the pension / provident kind without a read.
- A text read for Menora and Altshuler Shaham. Each site needs its own test on real files first.
- The Harel wording. A Harel provident fund keeps the word "הפנסיה".
- Two files that are both study funds and sit on one item. The check still stops at the first file that passes.
- A repair of the client of the incident. The second file stays on the study fund item.
- The download itself. The runner and its protocol do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `phoenix-fetch`: new requirements. The product of a file from the "גמל והשתלמות" sector is decided by code from the title line in the file, with a model read only when no title is found; the file is filed under the item of that product; the trace shows the read. One changed requirement: the client texts name a provident fund as "קופת הגמל".
- `document-fetch`: one new requirement. A downloaded file whose product was read goes to the list item the read named.
- `harel-fetch`: three changed requirements. The product of an account is decided by code from the title line in its files, with a model read only when no file of the account holds a title; the rule for an account that cannot be read follows; the product-read step also names the list item and says how the product was decided.

## Impact

- New dependency: `pdfjs-dist` (the PDF reader of Mozilla, pure JavaScript, tested at 4.10.38 on Node 22). It runs in the worker. The existing reader of the project (`src/agents/shared/fileText.ts`, no library) returns no Hebrew letters from these files, so it cannot find the title.
- `src/agents/declarationOfCapital/documentFetch/`: `providers.ts` (Phoenix turns the read on; Phoenix and Harel get the title rule; the Phoenix product words), `fetchedKinds.ts` (code read first, model read second), `fetchedProductReader.ts` (the model read also returns the item), `fetchedRows.ts` (the item choice), `deliver.ts`, `types.ts` (one worker-side field).
- One new shared file that returns the text of a PDF.
- `src/agents/declarationOfCapital/analyzeFile.ts` is called as is. No prompt or schema change.
- `web/src/components/stepSummary.ts`: the step line also shows the item and how the product was decided.
- Tests: `tests/fetchedKinds.test.ts`, `tests/fetchedRows.test.ts`, `tests/harelSpec.test.ts`, `tests/stepSummary.test.ts`, and new test files for the PDF text, the title rule and the Phoenix wording in the `npm test` list.
- `docs/agents.md` and `docs/pipeline.md`.
- Cost: no model call for a Phoenix file with a title line, and none for a Harel account with a title line in one of its files. Harel pays one call per account today.
- The proof covers two Phoenix files and three Harel files of one account, all of 2025. No real Harel study fund file was tested. A file with another layout falls back to the model call.
- No database migration. No runner image change.
