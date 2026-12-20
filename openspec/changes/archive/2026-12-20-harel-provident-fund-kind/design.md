## Context

See proposal.md for the incident and the motivation.

How a Harel file reaches its item today:

- The runner (`src/browserRunner/harel.ts`) runs one filter round per kind. The round of the "גמל והשתלמות" group tags every row `study_fund_annual`; the round of the "פנסיה" group tags `pension_annual`.
- The table of the reports page has these columns: תחום, שנה, סוג דוח, ת"ז, שם מבוטח, פוליסה/חשבון, צפייה. None of them names the product. The report names ("דוחות תקופתיים", "אישור מס דוח שנתי מקוצר", "דוח תקופתי מקוצר") are the same for both products.
- The worker's delivery (`documentFetch/deliver.ts`) trusts the kind. `planFetchedRows` creates or settles an item for a kind the list lacks, `fetchedTargetRow` picks the item of a kind the list has, and the Harel wording names the product from the kind.
- A fetched file is stored with analysis status `not_needed`. No model call reads it before the item is chosen. The first call that reads it is `file_content_extraction`, after the item is already chosen.

Constraints:

- The worker never touches a browser; the runner never calls a model. They talk over an HTTP contract guarded by `RUNNER_PROTOCOL_VERSION`.
- `docs/pipeline.md`: every decision of the flow is one named, single-purpose function.
- The requirement "Fetched files are exempt from content analysis" (`document-fetch`) stays as it is.

## Goals / Non-Goals

**Goals:**

- A Harel file from the shared group gets the kind of its real product before any item is chosen, so every later step (item choice, item creation, wording, check) works unchanged.
- No regression: when the product cannot be read, the result is exactly today's result.
- The read is visible in the trace.

**Non-Goals:**

- No change to the `file_classification` prompt, schema or model.
- No change to how a fetched file is stored: its analysis status stays `not_needed` and the answer of the read is not stored on the file.
- No new kind and no new catalog type. A provident fund uses the existing `pension_annual` kind and the catalog type `pension_provident`.

## Decisions

### 1. The product is read from the file with the existing `file_classification` call

The delivery calls `analyzeFile` (the `file_classification` stage) on a downloaded file and reads only `document_type` from the answer. The client's own catalog is used (`profileOfClient(client)`), so the answer is a type key of that client's agent type.

Why: the file is the only place that prints the product, and the platform already has a tested call whose job is "which catalog type is this file". The later `file_content_extraction` call read this same file correctly in the incident ("קופת גמל … לא קרן השתלמות"), so a model reads this reliably.

Alternatives considered:

- Read the product from the reports table. Not possible: the table has no such column.
- Read the PDF text in code and match words. Needs a new PDF text library, Hebrew text extraction is not proven on these files, and we have no word list proven on a real Harel study fund file.
- Read the product from another page of the Harel personal area. Unknown page; needs a live login with a client's code to explore, and adds a second fragile page to the download.
- Let the check fail and move the file afterwards. The wrong item is already created and the client already got a wrong confirmation.

### 2. The kind is corrected in the worker, before the items are chosen

A new function `resolveFetchedKinds` (new file `documentFetch/fetchedKinds.ts`) runs at the start of `deliver`, before `planFetchedRows` and before the WhatsApp confirmation. It returns the same documents with corrected `kind` values, and a report for the trace. Everything after it is unchanged.

The decision logic is pure and takes the reading call as a parameter, so tests run it with a fake reader and no model.

Mapping from the answer to a kind: for each document type of the provider, `profile.fetchTypeKey(type.catalogTypeKey)` equal to the answer's `document_type` gives `type.key`. For Harel: `pension_provident` → `pension_annual`, `study_fund` → `study_fund_annual`. Any other answer gives no product.

Why in the worker: the runner has no model access by design, and the kind must be right before the first item decision.

### 3. A provider says which of its kinds needs the read

`FetchDocumentType` gets an optional flag (for example `productReadFromFile: true`). The Harel spec sets it on `study_fund_annual` only. `resolveFetchedKinds` reads documents whose kind has the flag and skips the rest. A provider with no flag behaves exactly as today.

Why: the "פנסיה" group needs no read, and the other sites stay untouched until a later change turns the flag on for them.

### 4. One decision per account, with as few calls as possible

Documents with the flag are grouped by account number. For each account the files are read one by one, in download order, until one answer maps to a kind of the provider. That kind is given to every file of the account. Usually this is one call per account.

When no file of the account gives a kind, or a call throws, the account keeps the kind the runner gave (`study_fund_annual`) and the report marks it as not read. Errors are caught per call and logged; they never leave `resolveFetchedKinds`.

Accounts are read one after another, not in parallel. A client has few accounts, and a simple order keeps the trace readable.

### 5. The runner returns the account number as its own field

`FetchedDocument` gets an optional `accountNumber` on both sides (`browserRunner/providerTypes.ts`, `documentFetch/types.ts`), and the worker's response schema in `fetchClient.ts` accepts it (digits and common separators, length-capped, nullable). `harel.ts` fills it from the row's "פוליסה/חשבון" cell. `RUNNER_PROTOCOL_VERSION` goes up by one.

A document with no account number is its own group of one.

Alternative considered: parse the account from the title the runner already builds ("… — חשבון 167211295"). Rejected: it ties the worker to a display text.

### 6. The trace step

`deliver` records one audit row, action `document_fetch.product_read`, target = the fetch session, when at least one document had the flag. Detail: the provider, and per account `{ accountNumber, decidedBy (file name or null), documentType (the answer or null), kind, read: true | false }`. It is recorded before the delivery row, so the trace reads in time order.

Each reading call is logged in `llm_calls` with the client and the file name, purpose `file_classification`.

## Risks / Trade-offs

- [The reading call is logged without a file id, because the file row does not exist yet when the read runs] → The call still carries the client and the file name, and the new step names the file. Saving the files first would mean reordering the delivery; not worth it for this.
- [The delivery waits for the reading calls before the WhatsApp confirmation] → One call per account, a few seconds. The one-time code step is already over at this point, so nothing times out.
- [The model answers a wrong type] → The item's own check (`verify_extraction`) still runs on the file afterwards and fails `expected_type`, as today. The damage is never worse than today.
- [The model reads a provident fund file as a study fund, or the reverse, on a file that prints both words] → Decision per account with the first definite answer; the tax certificate and the annual reports of one account all print the same product. A new eval case covers the Harel provident fund certificate.
- [An old runner image answers without `accountNumber`] → The protocol version check already refuses a mismatched image. If the field is still missing, each file is its own group, which only costs more calls.
- [Extra cost] → One `file_classification` call per account of the shared group, on a download that already costs several model calls.

## Migration Plan

- No database migration.
- The runner image is rebuilt by the deploy flow; the protocol version bump makes a stale image fail loudly instead of silently.
- Rollback: remove the flag from the Harel spec. The read stops and the behavior is today's.
- Items that past downloads created wrongly are not repaired.

## Open Questions

- The word for a provident fund in the client messages stays "הפנסיה" (the pension kind's word). A better word can be chosen later without touching this design.
