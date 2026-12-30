## Why

On 2026-12-30 a Menora Mivtachim download brought the short annual report of a provident fund ("מנורה מבטחים תגמולים ופיצויים"). The download code labelled the file a study fund, because the row sat in the site sector "גמל והשתלמות" and the code maps that sector to a study fund. The delivery then created a study fund item, attached the file to it, and the file check `verify_extraction` refused the file ("הקובץ הוא של קופת גמל, ואילו הפריט ברשימה הוא קרן השתלמות").

The cause is wider than Menora. What a downloaded file is, is decided today in six different ways, one per site, and most of them start from a label of the site (a sector, a product, a card header, a tab). The content of the file is read only for the places somebody already marked as unclear, and a model call is the second reader. The owner cannot see this decision per file: the trace holds one summary step per download, and only for some sites.

The owner's decision (2026-12-30): a file downloaded from a fund site is classified from its own content, by code only, and the classification is one step on the file in the trace, with what code read and what it decided. The files of these sites follow a regulated form, so a small fixed set of marks is enough. The model still reads the content afterwards (`file_content_extraction`), as today.

## What Changes

- **The same two stages on every fund site** (owner, 2026-12-30). Stage one: the download code of the site gets the files. It is written for that site, and it hands over each file with its place, without saying what the file is. Stage two: code classifies every file from its text. The six sites are Altshuler Shaham, Harel, Phoenix, Migdal, Meitav and Menora Mivtachim.
- **The classification rules are written per site.** Each site has its own rules, made of the marks its own files print, and the rules of one site change without touching another. Altshuler Shaham keeps its page-by-page read and its cut of a file of several funds. Harel keeps its account rule. Menora, Migdal and Meitav get rules of their own for the first time, written from their own real files: a Menora fund file prints no tax certificate title, so its rules read the title of the annual report.
- **What is shared is the structure.** Every site's rules answer in the same form (one product, several products to cut, or no answer with a reason), every answer is handled the same way, and every file gets the same trace step.
- **The place on the site decides nothing.** **BREAKING** The sector, product, card or tab of a file is still sent by the download and shown in the trace, and it no longer gives a "first guess" that the delivery uses. A file of the Menora sector "גמל והשתלמות", of the Harel group "פנסיה", of a Meitav card "קרן השתלמות", of the Altshuler tab "גמל" is decided from its text like every other file.
- **No model call for this decision.** **BREAKING** The `file_classification` call on a downloaded file is removed everywhere: for Harel, Phoenix and every unknown place, and for an Altshuler Shaham file with no fund title.
- **A file code does not recognise is kept and attached to no item.** **BREAKING** Today such a file is attached by the site label (for Altshuler Shaham: by its tab), or left out. It is now stored with the client's files, its step is a warning that names the marks code looked for, no list item changes because of it, and the texts to the client do not count it. This is how a missing mark is found. A file whose cut fails is handled the same way.
- **One trace step per file, `classify_fetched_file`, the same for every site.** It sits in the block of the file, before the `File Content Extraction` call. It shows the inputs (the site, the place on the site, the name of the row, the marks found in the text, the product of each page) and the outputs (the product or the parts, the document type, the list item the file went to and whether the delivery created it). It replaces the summary step `document_fetch.product_read` and the Altshuler step `document_fetch.file_split`. A file cut from a larger file has the step too.
- **A file that leaves the delivery is still in the trace.** A file decided as life insurance with no savings, or as a product the client's list has no type for, is not stored, as today. Its `classify_fetched_file` step is written in the main list, with the reason.
- **The Harel account rule stays, by content.** A Harel file with no mark of its own takes the product of another file with the same account number in the same download.

Not in this change:

- Which list item a classified file goes to, and how a new item is named. Each site keeps its own filing rule, as today: Altshuler Shaham files by fund product, the other five sites by their two document kinds.
- How each site is searched and which rows are taken. That stays tailored to each site.
- The tax authority download (Form 106). The site names each file by its own link, and one list item takes all of them.
- Which rows a site download takes. Every download stays as wide as it is today.
- The check and the reading of a file after it is attached (`file_content_extraction`, `verify_extraction`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-fetch`: what a downloaded file is, is always decided by code from the text of the file; the place on the site and the model call no longer decide; a file code does not recognise is kept and attached to no item; the trace holds one classification step per file.
- `harel-fetch`: the product read of the shared group (code, then a model call, then "study fund as before") is replaced by the shared classification; the account rule stays; the group "פנסיה" is read like every other group.
- `phoenix-fetch`: the two product reads (shared sector, pension sector), their model calls and their "as before" fallbacks are replaced by the shared classification.
- `menora-fetch`: the sector of a row no longer gives the kind of its file (the case of 2026-12-30).

`migdal-fetch` and `meitav-fetch` get no delta. Their rules say that a product label and a card header "only give the first guess" of what a file is, and they point to the shared requirement of `document-fetch` for the decision. That shared requirement now says the guess is never used.

Three more deltas follow the rules of Altshuler Shaham, which reached `openspec/specs/` when `altshuler-file-split-by-fund` was archived (2026-12-30, by the owner's choice with its production check left undone):

- `altshuler-fetch`: the rule "A file that code cannot read is read by a model call or filed as before" is removed; the page read and the trace step point to the shared rules.
- `file-splitting`: the files cut from a downloaded file are shown on the `classify_fetched_file` step.
- `document-fetch`, the rule "A downloaded file cut by code keeps its original and gives one file per part": a failed cut leaves the file with no item.

## Impact

- **Worker, delivery of a download**: `src/agents/declarationOfCapital/documentFetch/` — a new folder `classifiers/` with one file of rules per site and the shared answer type; `deliver.ts` (one path for the six sites up to the choice of the list item); `fetchedKinds.ts` (replaced), `fetchedProductReader.ts` (removed); `productOfText.ts`, `fundProductTitle.ts` and `fundPages.ts` become mark readers the site rules use; `fundParts.ts` (the cut stays; its model read goes away); `providers.ts` (each provider names its classifier; the per-type read flags `productReadFromFile`, `productFromText`, `productReadKinds`, `productReadForManagersInsurance` go away; `fundPartsFromFile` stays only as the filing rule of Altshuler Shaham); `fetchedRows.ts`, `types.ts`.
- **Runner**: no behaviour change. `src/browserRunner/{altshulerShaham,menora,migdal,meitav,phoenix,harel}.ts` keep sending the place and the old kind; the worker shows the place and ignores the kind. No runner image rebuild and no `RUNNER_PROTOCOL_VERSION` bump.
- **Trace**: new audit action `classify_fetched_file` and its step modal (`src/audit/audit.ts`, the step catalogue, `web/src/` step modal and `web/src/i18n.tsx`); the chips of the files cut from a file move to this step (`web/src/components/Timeline.tsx`); `document_fetch.product_read` and `document_fetch.file_split` are no longer written (old steps stay readable).
- **Order of work**: the open change `altshuler-file-split-by-fund` is archived before this one is built. Its one open task is the owner's check on production.
- **Planner input**: the line of a downloaded file that is attached to no item says that the platform downloaded it and did not recognise it.
- **LLM cost**: fewer `file_classification` calls (none for downloaded files).
- **Tests**: `tests/fetchedKinds.test.ts`, `tests/productOfText.test.ts`, `tests/fundProductTitle.test.ts`, the delivery tests of each site, and new tests with the text of real files of every site and product.
- **Docs**: `docs/pipeline.md` (the delivery steps), `docs/agents.md` where it describes the product read, the Notion pages of the fund sites.
- **Annual report agent**: its downloads use the same classification. A managers insurance file is no document of its list and leaves the delivery (today a Phoenix file of that kind is attached to the pension item).
- **Risk**: the owner's folder of saved downloads (read 2026-12-30) holds 22 files with the capital declaration certificate, of all six sites, and today's text marks decide every one of them as its real product. The Menora provident fund file of the case was then taken from production: today's whole-file marks give no answer for it, and its annual report title names a provident fund. The folder has no study fund file of Menora, no provident fund or study fund file of Migdal, no provident fund file of Meitav, and no managers insurance or risk policy file. A file of these kinds can end as "not recognised" until one is read. The tasks put that reading first.
