## Context

See `proposal.md` for the case of 2026-12-30 and the owner's decisions of that day: classification by code from the content; the same structure on all six fund sites, Altshuler Shaham included (first get the files, then classify them by code); and inside that structure, download code and classification rules that are written per site.

How the delivery of a download decides what a file is today (`src/agents/declarationOfCapital/documentFetch/`, below `DF/`). There are two code paths in `DF/deliver.ts`, chosen by the provider:

**Five sites (Harel, Phoenix, Migdal, Meitav, Menora Mivtachim).**

- The runner gives every file a kind from its place on the site: `menoraKindOf` (sector), `migdalKindOfProduct` (product label), `meitavKindOf` (card header), `phoenixKindOfSector`, the Harel search. The place is also sent as text (`siteGroup`).
- `resolveFetchedKinds` (`DF/fetchedKinds.ts`) reads the content only for the document types a provider marked `productReadFromFile`: the shared group of Harel and Phoenix, the Phoenix pension sector, and the kind `other`. Every other file keeps the runner's kind unread. Menora has no such mark on its "גמל והשתלמות" sector, so `study_fund_annual` stood.
- The read has three text rules, chosen by the place: `fundProductOfTitle` (`DF/fundProductTitle.ts`), `pensionSectorKindOfText` and `kindOfFileText` (`DF/providers.ts`, both on `productOfText` in `DF/productOfText.ts`). They read the whole file as one text. When code gives nothing, `fetchedProductReader` makes one `file_classification` call. When that gives nothing too, the file keeps the runner's kind, or is left out when the kind is `other`.
- The trace gets one summary step per download, `document_fetch.product_read`, on the session. It is written before the files are stored, so it cannot sit in a file's block.

**Altshuler Shaham** (`fundPartsFromFile`, built by the open change `altshuler-file-split-by-fund`).

- `readFundDelivery` reads every file page by page (`DF/fundPages.ts` · `fundPartsOfPages`): the title of an annual report and the title of a tax certificate name the fund product of a page, out of four products (`DF/fundProduct.ts`). A file of two or more products is cut into one child file per product (`DF/fundParts.ts` · `cutFetchedByFund`, `deliver.ts` · `storeFundParts`).
- A file with no title gets one `file_classification` call (`readUntitledByModel`). A file with no answer, a page with two products, a file of more than 40 pages and a failed cut are all filed whole by the tab the file came from.
- The trace gets one step per downloaded file, `document_fetch.file_split`, on the file, with the product of each page and chips of the files cut from it.

So the two paths already share the main idea (code reads titles), and differ in everything else: whole file against page by page, three products against four, two fallbacks (a model, the site label), two step shapes.

Facts the design relies on:

- A step sits in the block of a file when its target is that file (`targetType: 'document_file'`), and the file is one of the client's files (`web/src/components/fileBlocks.ts`, `stepLink.ts` · `stepFileIdOf`; server twin `src/api/stepFile.ts`). Such a step opens the window with the file next to it (`StepDetailModal`, `DocumentPane`) with no extra wiring. The window already shows `detail.result`, `detail.reason` and a list `detail.checks` of `{key, passed, note, observed, expected}`.
- The chips of the files cut from a file are drawn only for the steps `validate_file_split` and `document_fetch.file_split` with `detail.cut === true` (`web/src/components/Timeline.tsx`).
- The confirmation to the client is sent before the files are stored, because the file rows hang on its message. So the decision must be made before the confirmation, and its step written after the store.
- `client_files.message_id` may be null.
- The marks of `productOfText` were read on real Phoenix files (2026-12-25), the tax certificate title on real Phoenix and Harel files (2026-12-24), and the two page titles on real Altshuler Shaham files (2026-12-25). On 2026-12-30 the readers of today were run on the owner's folder of saved downloads (51 PDFs of the six sites, 22 of them with the capital declaration certificate). Every one of the 22 was decided as its real product: pension fund files of Menora (4), Migdal (3), Meitav (3), Harel (1), Phoenix (1) and Altshuler Shaham (1); study fund files of Harel (5), Phoenix (2) and Meitav (1); provident fund files of Harel (2); an investment provident fund file of Phoenix (1); the Altshuler Shaham file of three funds (cut into the same three parts). Two findings shape the rules per site: the 2025 pension fund files of Menora, Phoenix and Harel print no title code reads, only the line "שם קרן הפנסיה"; and the whole-file read gives no answer for the Altshuler Shaham file of three funds, which only the page read can decide.
- The provident fund file of the case of 2026-12-30 was taken from production and read the same day. It has four pages. The first three print the annual report title "דוח שנתי לעמית בקופת הגמל"; the certificate page prints no title "אישור מס עבור". So the whole-file marks of today give no answer for it, and only the annual report title decides it. The rules of Menora cannot be a copy of the rules of Phoenix.
- The rules of Altshuler Shaham are not in `openspec/specs/`: `altshuler-file-split-by-fund` is built (22 of 23 tasks) and not archived.

## Goals / Non-Goals

**Goals:**

- One structure for the six sites: the delivery calls the classifier of the site at one place, gets an answer of one type, and handles it in one way.
- The rules themselves are per site: one file of rules per site, which a person can read and change without reading another site.
- The decision of each file, and of each file cut from it, is one step of one form on the file.
- A missing mark shows as a warning the owner can open, with the file next to it.

**Non-Goals:**

- No change to the runner, to the runner protocol, or to which rows a download takes.
- No change to which list item a classified file goes to, or to the name of an item the delivery creates. Altshuler Shaham files by the four fund products (`fundPartTargetRow`, `planFundPartRows`); the other five sites file by their two document kinds (`fetchedTargetRow`, `planFetchedRows`). This stays per site.
- No one list of marks for all sites, and no cut of a file on a site whose rules do not ask for it. The owner's rule: the structure is shared, the rules are per site.
- No new screen. The step uses the existing step window.
- No stored text of a file in a step.

## Decisions

### D1. One classifier per site, behind one contract

A new folder `DF/classifiers/`:

- `types.ts`: the contract. A classifier is a pure function `classify(files)`. It gets every file of the download as text (`{ pages: string[], pageCount, accountNumber }` — no place, no row name, no runner kind, so a rule cannot read them). It returns one answer per file: `{ product }`, `{ parts: [{ product, pages }] }`, or `{ noAnswer: reason }` with the reason one of `no_text`, `no_mark`, `two_products_on_a_page`, `two_products`, `too_many_pages`. Each answer also carries the marks of that site with found / not found, the title read for each page when the site reads pages, and, for a product taken from another file, the index of that file.
- One file per site: `altshulerShaham.ts`, `harel.ts`, `phoenix.ts`, `menoraMivtachim.ts`, `migdal.ts`, `meitav.ts`. Each holds the list of marks of its site (a stable key, the words, the product, and a comment with the date of the real file the mark was read on) and its `classify`. The first version of each is the one the shared requirement in `specs/document-fetch/spec.md` lists.
- `marks/`: the mark readers the site files use: the tax certificate title, the annual report title, the pension fund line, the insurance marks, the three readings of a line (`lineReadings`). They are today's code of `productOfText.ts`, `fundProductTitle.ts` and `fundPages.ts`, moved. A reader finds a mark; it decides nothing. A site file chooses which readers it uses and how it puts them together.
- Each provider in `DF/providers.ts` names its classifier (`classifyFiles`). A provider with none (the tax authority) is not classified.

No site file calls the rules of another site, so each can change alone (the shared requirement, scenario "The rules of one site change alone"). The files of Menora, Migdal and Meitav are written from their own real files: Menora reads the annual report title and the pension fund line, Meitav and Migdal read both titles and the pension fund line.

`fundKindsOfPages` (used by the file check `fund_kind_matches_item`) stays on the title readers of `marks/`, so the check reads titles the same way.

The cases of `tests/fundProductTitle.test.ts`, `tests/productOfText.test.ts` and `tests/fundPages.test.ts` move to one test file per site and must still pass, except the cases this change means to alter (listed at the top of each test file).

Why a contract with no place in it: the owner's first decision is that the label of the site never decides. A type that does not carry the label makes that a fact of the code, not a habit.

Alternatives considered:

- One list of marks and one read for all six sites (the first version of this design). Rejected by the owner: the files of each site differ, and the rules should be tailored. It also had a risk of its own: a title wording proven on one site could misread a file of another.
- Keep today's three text rules and add a flag for Menora. Rejected: the place would still choose the rule.

### D2. One driver runs the classifier and handles its answers

`DF/classifyFetchedFiles.ts` · `classifyFetchedFiles(spec, docs, readPages, cut, profile)` replaces both `resolveFetchedKinds` and `readFundDelivery`. It is the same for every site:

- it reads the page texts of every file and calls the site's `classify` once;
- a file with parts is cut with the existing cutter (`DF/pdfPages.ts` · `cutPdfPages`, through `cutFetchedByFund`); a cut that throws makes the file not recognised (`cut_failed`);
- it maps each product to the provider's document type through `catalogTypeKey` and the profile's `fetchTypeKey`, sets the fund product on the file (`fundProduct`), and marks a file as left out when the provider has no type for the product.

It makes no model call and never throws: a classifier that throws gives `no_text` for its files. It returns, per downloaded file: the answer of the classifier, the outcome (`classified`, `cut`, `left_out` with the reason, `not_recognised` with the reason), where the product came from (`own_marks`, `account`), and the parts.

The account rule of Harel is inside `classifiers/harel.ts`, not in the driver: it is a rule of that site.

### D3. The runner's kind is ignored, and the runner is not changed

The worker no longer reads `doc.kind` of a file of the six sites before the classification sets it. `doc.siteGroup` is shown in the step. The runner keeps sending both.

Why not remove the kind in the runner: it would need a runner image rebuild and a `RUNNER_PROTOCOL_VERSION` bump for no change the owner can see, and the tax authority still uses the field.

The provider flags `productReadFromFile`, `productFromText`, `productReadKinds` and `productReadForManagersInsurance` are removed from `FetchDocumentType`. The document type `other` stays in each provider only as the key the runner is sent. `fundPartsFromFile` stays on the Altshuler Shaham provider, and from now on it chooses only the filing rule (see Non-Goals), not how a file is read.

### D4. A file code does not recognise is stored with no item (owner confirmed, 2026-12-30)

The file is stored with `analysis_status: 'not_needed'`, hangs on the confirmation message when there is one and on no message otherwise, and is linked to no document. It is left out of the confirmation, of the email and of the verification batch.

For Altshuler Shaham this replaces four endings that file the whole file by its tab today: no title and no model answer, a page with two products, more than 40 pages with several products, and a failed cut.

Alternatives considered:

- A `file_classification` call as the last reader (today's behaviour). Rejected by the owner's words: no model for this decision. It also hides a missing mark, because the download still works.
- The site's label as the last reader. Rejected: it is the cause of the case of 2026-12-30.
- Leave the file out unstored, like a risk policy. Rejected: the owner could not open the file to see which mark is missing.

The price: until the marks cover a site, a file of that site can end with no item, and the agent asks the client to send the document by hand. See Risks.

The planner line of such a file is a new branch of `formatFileAnalysis` (`src/agents/declarationOfCapital/prompt.ts`): a file with the status `not_needed` and no document.

### D5. The step `classify_fetched_file`

- New `AuditAction` `classify_fetched_file` in `src/audit/audit.ts`. The trace treats a step as a check when its name starts with `validate_` or `verify_`, or when it carries a boolean `detail.result` (`web/src/components/stepGlyph.ts` · `stepKind`). This step carries `detail.result`.
- Written by `deliver.ts` after the files are stored, one per stored file: a whole file, the original of a cut file, and each file cut from it. `targetType: 'document_file'`, `targetId` = the file. For a file that is left out: `targetType: 'document_fetch_session'`, written where `document_fetch.product_read` is written today.
- `actorType: 'system'`. Severity `warning` when the file was not recognised, else `info`.
- `detail` of a downloaded file: `clientName`, `provider`, `filename`, `place` (the site's text), `rowName`, `result` (true when a product was decided or the file was cut), `reason` (one line), `pageCount`, `pages` (per page: product, title kind, product words), `product`, `kind`, `documentType`, `decidedFrom` (`own_marks` | `account`), `decidedBy` (file name, for `account`), `outcome`, `leftOut`, `cut` (boolean), `parts` (product, pages, item, created), `item` (name), `created`, and `checks`: one entry per mark of the rules of that site, `key` = the mark key, `passed` = found, `observed` = the fixed words of the mark.
- `detail` of a file cut from another: the same keys, with `cutFrom` (the original's name and the pages) and `decidedFrom: 'cut'`, and no `checks`.
- No `detail.tool` key: a step with it and a planner run leaves the file's block.
- `DF/fetchedClassificationDetail.ts` builds the detail, so its shape is unit-tested with no database. It replaces `productReadDetail` and `fileSplitDetail`.
- The step window gets a summary mapping in `web/src/components/stepSummary.ts` and Hebrew labels in `web/src/i18n.tsx` (`stepActionLabels`, `stepFieldLabels`, and one label per mark key in `gateCheckLabels`). `Timeline.tsx` draws the chips of the cut files on this step when `detail.cut === true`.

`document_fetch.product_read` and `document_fetch.file_split` stay in the `AuditAction` union and in the step window, for the steps of older downloads. They are no longer written.

Why the marks are `checks`: the window already draws a list of checks with ✓ / ✗ and the observed text, next to the file. This gives the "inputs and outputs" view with no new component.

### D6. One order inside `deliver.ts`, for the six sites

1. `keepCapitalDeclarationFiles` (unchanged), its step `document_fetch.files_filtered` (unchanged).
2. `classifyFetchedFiles`.
3. Steps of the files that are left out.
4. When no file is `classified` or `cut`: store the files that are not recognised (no message), write their steps, then throw `NoDocumentsOnSiteError` with a text that says how many files were downloaded and that none was recognised.
5. Pension fund of the file, row plans, confirmation, store (a file the classifier answered with parts is stored as an original with the status `split` and its children), steps of the stored files, linking, item creation, verification batch, email, delivery step. The files that are not recognised are stored in the same store loop and get their step there.

Only step 5's choice of the list item and its row plans still branch on `fundPartsFromFile` (Non-Goals). `fetchedRows.ts` · `readNamedRow` keeps naming an item from the title words; its branch for the item a model call matched is removed, and so is `modelNamedFundRow`.

### D7. A tool to read one file by hand

`scripts/classifyFetchedPdf.ts` (`npm run classify-fetched -- <site> <file.pdf> [more files]`): runs the classifier of the named site on local PDFs and prints the marks found, the title of each page when the site reads pages, and the answer, with the same function the delivery uses. The owner and the tasks below use it to read real files of every site before the place is switched off, and later to try a file whose step was a warning.

### D8. The Altshuler Shaham change is archived first, and three deltas follow it

`openspec validate` reads a changed requirement against `openspec/specs/`. The requirements of Altshuler Shaham are not there yet. So:

1. `altshuler-file-split-by-fund` is archived (its one open task is the owner's production check; the owner decides whether to run it first or to archive as it is).
2. This change then gets three more deltas, written with `/opsx:update` before any code: `altshuler-fetch` (remove "A file that code cannot read is read by a model call or filed as before"; change "The fund product of every page is read by code from its title" and "The trace shows how each downloaded Altshuler file was read and filed" so that they point to the shared rules), `file-splitting` (change "The files cut from a downloaded file are shown on the step that cut them": the step is `classify_fetched_file`), and `document-fetch` (change "A downloaded file cut by code keeps its original and gives one file per part": every site, and a failed cut leaves the file with no item).

The delta of `document-fetch` in this change already carries the paragraph that change adds to "Fetched files are exempt from content analysis" (the status `split` of a cut original), so archiving this change after it loses nothing.

Alternative considered: edit the delta specs of `altshuler-file-split-by-fund` in place. Rejected: that change is built, and its specs describe what the code does today.

## Risks / Trade-offs

- [The marks do not cover the files of Menora, Migdal or Meitav, and their downloads end with files of no item] → Task group 1 reads real files of each site and product with the tool of D7 before any behaviour changes, and adds the marks they show. The owner's folder of saved downloads is read first (Context). What it lacks is asked from the owner: a provident fund and a study fund file of Menora and of Migdal, a provident fund file of Meitav, a managers insurance file and a risk policy file. A site with no real file of a product is listed in the task as not covered, for the owner.
- [A file holds marks of two products and ends as not recognised, where today the place settled it] → The step lists both marks, so the conflict is visible. The fix is a narrower mark, not the place.
- [Altshuler Shaham: a file that was filed by its tab today (no title, or a failed cut) now ends with no item] → Wanted by the owner's decision. It was filed under a guessed item before.
- [Harel: the short report of an account has no mark and its tax certificate has] → The account rule stays, inside the rules of Harel (D1).
- [Six rule files hold much the same text] → Wanted: the owner asked for rules per site. The mark readers are shared code; only the choice and the order of marks is copied, and each copy is expected to drift as real files are read.
- [The Harel group "פנסיה" and every place of Menora, Migdal and Meitav were never read by code before; their files were filed by the place] → The saved pension fund files of all four are decided right by the pension fund line (Context). The fund files of Menora and Migdal are the ones still unread.
- [A download in which nothing is recognised tells the client "no annual reports were found"] → Accepted: the next step for the client is the same (the office checks, or the client sends the file). The failure step names the real cause for the owner.
- [The annual report agent: a Phoenix managers insurance file was attached to the pension item, and is now left out] → This is the behaviour the shared rule already states for a list with no managers insurance type. The file never passed the check of a pension item.
- [Two filing rules stay in the code] → Named in Non-Goals and in the proposal, so that the next change starts from a known point.

## Migration Plan

- No database migration and no data backfill. Old steps and old files stay as they are.
- Order: archive `altshuler-file-split-by-fund`, add the three deltas of D8, then build.
- One worker deploy. The runner image is not rebuilt.
- Rollback: revert the commits. Files stored with no item stay in the client's files; they are harmless and visible.
