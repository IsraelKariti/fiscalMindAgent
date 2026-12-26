## Why

The owner's rule (2026-12-25): for a pension fund and for managers insurance, a website download brings one file only, the short annual report ("דוח שנתי מקוצר"). The rule covers both kinds of pension fund, פנסיה מקיפה and פנסיה משלימה (the files also print it as "כללית"), and ביטוח מנהלים.

The short report is enough. On 2026-12-25 code read all 59 files the agent downloaded on production from the six sites. In every short pension report, the paragraph the accountant needs, "אישור מס להצהרת הון", is inside the short report itself:

- Altshuler Shaham, Meitav, Migdal, Phoenix: the last page of the short report.
- Menora Mivtachim: page 2.
- Harel: the bottom of page 2.

Today four sites already bring only the short pension report: Altshuler Shaham, Meitav, Migdal and Menora Mivtachim. Two sites bring more:

- **Harel.** The "פנסיה" round downloads every row of the year except the full report "דוחות תקופתיים". A separate row "אישור מס דוח שנתי מקוצר" would be downloaded too.
- **Phoenix.** The sector of pension on the site is "חיים/פנסיה". The download takes every row of that sector whose name holds the tax year, except quarterly and detailed reports. A real download (2026-12-01) brought "דוח מקוצר לשנת 2025" and also "אישור מס פנסיה לשנת 2025". That second file is one page, and it is a copy of the last page of the short report.

Three more faults stand between the rule and a correct result:

- **Managers insurance is filed as a pension fund.** Phoenix lists managers insurance in the same sector, "חיים/פנסיה": a second "דוח מקוצר לשנת <year>" and a row "אישור מס ביטוח חיים מקוצר לשנת <year>" (the owner's screenshots of 2026-12-25). The download marks every row of the sector as a pension fund, so the files go to the pension fund item. The list has a type for managers insurance, and no download fills it.
- **A long Phoenix list is read on page 1 only.** On 2026-12-24 the client's list had 11 pages and the pension rows were not on page 1. The download read page 1 and stopped, so no pension file came.
- **Two pension funds at one company.** Migdal and Menora Mivtachim give one short report per fund, and that works. Meitav downloads a row name only once, so the report of a second pension card is skipped. In the worker, both files are "pension", no code reads "מקיפה" or "משלימה", and when two list items fit the file goes to the first.

## What Changes

**The download takes only the short report**

- New shared rule: in a download of a pension fund or of managers insurance, only a row that the site names as a short report is downloaded. A separate tax certificate row is not downloaded. The detailed report stays excluded as today.
- Harel, the "פנסיה" round: only rows whose report type is a short report ("דוח תקופתי מקוצר"). The "גמל והשתלמות" round does not change.
- Phoenix, the sector "חיים/פנסיה": only rows whose name is a short report ("דוח מקוצר לשנת <year>"). The rows "אישור מס פנסיה לשנת <year>" and "אישור מס ביטוח חיים מקוצר לשנת <year>" are skipped. The sector "גמל והשתלמות" does not change.
- Altshuler Shaham, Meitav, Migdal, Menora Mivtachim: no change, they already follow the rule.
- Bug fix: the Phoenix download reads every page of the list, as its specification already says.

**Managers insurance on Phoenix goes to its own item**

- For every file from the sector "חיים/פנסיה", code reads the text of the file and decides the product, with no model call: a pension fund, managers insurance (a policy with savings), or life insurance with no savings.
- A managers insurance file is filed under the client's Phoenix managers insurance item. When the list has no such item, code creates it, as it does today for a study fund that was not on the list.
- A file of life insurance with no savings is not needed for a capital declaration. It is not attached to any item.
- A waiting Phoenix managers insurance item also makes the Phoenix download offerable.
- When code cannot decide, the existing `file_classification` call reads the file. When that gives no answer either, the file is handled as today.

**Two pension funds at one company**

- Meitav: every pension card gives its own short report, also when two cards list the same report name.
- On every site except Altshuler Shaham (it gives one file for the whole pension tab): code reads the name of the fund from the file. When the list holds two pension fund items of the same company, and one of them names the supplementary fund ("משלימה" or "כללית"), each file goes to the item of its own fund. In every other case the item is chosen as today.

**Not in this change**

- Provident fund and study fund downloads. On Harel their tax paragraph is only in the separate tax certificate file, so that file stays.
- Managers insurance on Harel, Migdal, Menora Mivtachim, Meitav and Altshuler Shaham. No code looks for it there, and where each site lists it was never seen. It needs a look at each site with the owner's own account first.
- Managers insurance for the annual report agent. Its list has no managers insurance type, so its clients get the Phoenix files as today.
- Splitting one pension item into two items. When the list has one pension item for a company, both reports are attached to it, as today.
- Repair of files that were filed before this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-fetch`: a pension or managers insurance download takes only the short annual report; a file of a pension fund goes to the item of its own fund when the list holds two.
- `harel-fetch`: the "פנסיה" round takes only short report rows.
- `phoenix-fetch`: the sector "חיים/פנסיה" gives only short report rows; the product of each of its files is read from the file; managers insurance has its own document type, item and client words.
- `meitav-fetch`: every pension card gives its own short report.

## Impact

- Download code: `src/browserRunner/reportNames.ts`, `harel.ts`, `phoenix.ts` (row choice and the page bar), `meitav.ts`.
- Worker: `src/agents/declarationOfCapital/documentFetch/providers.ts` (Phoenix document types and client words), `fetchedKinds.ts`, `fetchedRows.ts`, `deliver.ts`, and one new file for the text rule of the pension sector.
- Trace: the existing step `document_fetch.product_read` also shows the Phoenix "חיים/פנסיה" files, with the product and the line that decided it.
- No database migration, no new model call, no change to the planner prompt texts other than the Phoenix download block naming managers insurance.
- The runner image changes, so `RUNNER_PROTOCOL_VERSION` is raised.
- Tests: new unit tests with synthetic text and synthetic PDF files. No real client file enters the repository.
- Docs and Notion: `docs/pipeline.md`, the site pages of Phoenix, Harel and Meitav, the hub, the challenges page, and the pension table.
