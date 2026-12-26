## Why

The owner's rule (2026-12-25): a website download brings every file of the tax year, and drops a file only when it is a quarterly report or the detailed report. The code must not choose files by a name on the site. A search by an exact name misses a relevant document the moment the site uses another name.

The reason: the agent must also bring managers insurance (ביטוח מנהלים) when the client has it, and both pension funds (פנסיה מקיפה and פנסיה משלימה) when the client has both.

Today every site is searched by names, and each of them misses documents because of it (read from the code and from the saved pages of real downloads, 2026-12-25):

- **Migdal.** The code searches one report type, "דוח שנתי מקוצר", with two products, "פנסיה" and "השתלמות". The site offers twelve report types; the owner decided (2026-12-26) that only the short report is searched. No life insurance product is searched.
- **Harel.** The code searches two sections by name, "גמל והשתלמות" and "פנסיה". The site has seven: "הכל", "שיניים", "גמל והשתלמות", "פוליסות בריאות", "פוליסות חיים", "פנסיה", "פוליסות בריאות קבוצתיות". Managers insurance sits in "פוליסות חיים" and never comes.
- **Menora Mivtachim.** The code ticks two sectors by name, "פנסיה" and "גמל והשתלמות", and one report type. The sector "ביטוח חיים" is never ticked.
- **Phoenix.** The code takes a row only when its sector holds "פנסיה" or "השתלמות". A row of any other sector is dropped. Also, a long list is read on page 1 only (2026-12-24: 11 pages, no pension file came).
- **Meitav.** The code takes only a row named "דוח שנתי …", only from a card whose header holds "פנסיה", "גמל" or "השתלמות", and downloads a row name once, so the report of a second pension card is skipped.
- **Altshuler Shaham.** The code opens two tabs by name, "פנסיה" and "גמל", and clicks one report by its exact name.

When everything is downloaded, the worker gets files the site's place does not explain. Three things are missing there:

- No code decides what a file is when its place on the site says nothing.
- No download fills the managers insurance item of the list (type `life_insurance_savings`).
- Both pension fund files are "pension". No code reads "מקיפה" or "משלימה", and when two list items fit, the file goes to the first.

## What Changes

**The rule of the download**

- The download asks each site for everything it holds for the tax year.
- A document is dropped only for one of four reasons: another year, a quarterly or monthly report, the detailed report, or a health or dental insurance section.
- A name on the site (a section, a product, a report type, a report) is never required to hold a given word. A name is used only to drop for one of the four reasons, and as a first guess of what the file is.
- A filter the code needs and cannot set fails the download loudly. It never quietly downloads less.
- The fourth reason, health and dental insurance, is an addition to the owner's words. Such reports hold medical details and are no document of the accountant.

**Per site**

- Harel: a third search, in the section "פוליסות חיים", next to "גמל והשתלמות" and "פנסיה" (owner, 2026-12-26: the sections are picked by name, the "all sections" choice is not used). In each search every row is downloaded except the full report.
- Menora Mivtachim: the one report type it takes today, "שנתי מקוצר / אישור מס והצהרת הון", and a third sector by name, "ביטוח חיים", next to "פנסיה" and "גמל והשתלמות" (owner, 2026-12-26). Still one filter. Every row of the tax year gives its own file: a row is never skipped because another row has the same title.
- Migdal: the one report type it takes today, "דוח שנתי מקוצר", with every product the list offers except health. The owner decided (2026-12-26): the report types "הצהרת הון" and "אישור מס" are not searched.
- Migdal: every row of the tax year gives its own file. A row is never skipped because another row has the same title.
- Migdal: the options of the lists of its reports page (report type, product, year) are written on a step of the conversation, so the products a client's account showed stay after the step pictures are deleted.
- Meitav: the step pictures of its reports page hold every card (the code scrolls through the cards first) and are kept for good; the cleanup after 14 days skips them. The cards of the page, with the name of every report of each card, are also written on a step of the conversation.
- Phoenix: a row of any sector is taken, except health and dental. The row must still be of the tax year: the report name holds the year. Bug fix: the download reads every page of the list.
- Meitav: every card, every row of the year that is not quarterly and not detailed. Every row gives its own file: a row is never skipped because another row has the same title, in another card or in the same card.
- Altshuler Shaham: every tab the page shows, every report of the year that is not quarterly and not detailed. Two reports with the same name are both downloaded. Every tab is opened whatever the client declared: a client who declared a study fund only also gets the pension file, and the pension fund is added to the list.

**All six fund sites keep only the files with the capital declaration certificate (owner, 2026-12-26)**

- Nobody has seen what the site lists for a client with two pension funds. So the download takes every report, and code then reads every file.
- A file is kept only when its text holds the words "אישור מס להצהרת הון". Code tries each line as read, with the words reversed, and with the letters reversed. No model is called.
- Every other file is dropped: it is not stored, not attached, not read by a model, and not counted. A file with no readable text is dropped too.
- A new trace step lists every downloaded file with "kept" or "dropped" and the reason.
- On Phoenix this drops a life insurance policy with no savings and a file of "ביטוח כללי". The one-page tax certificate of a pension fund holds the words, so it is kept next to the short report.
- The rule runs only for a client of the capital declaration agent.
- On Harel this drops the short reports of a study fund and of a provident fund: Harel prints the certificate in a separate tax certificate file, and only that file is kept. **BREAKING** for the accountant: a Harel study fund item gets one file where it got several.
- The rule is a switch per site. The owner switched it on for all six fund sites, one by one (2026-12-26).

**What a file is, is decided from the file**

- When the place of a file names a pension fund or a study fund, the file is handled as today.
- When the place says nothing the code knows, code reads the text of the file and decides by the titles the reports print. No model is called for that.
- When code finds no title, the existing `file_classification` call reads the file.
- A file that is no document of the list is left out: a life insurance policy with no savings, a list of deposits, a car insurance policy. It is attached to no item and is not kept.

**Managers insurance**

- Phoenix, Harel, Menora Mivtachim and Migdal get a third document type: managers insurance. A waiting managers insurance item of one of these companies makes its download offerable.
- A managers insurance file is filed under the client's managers insurance item of that company. When the list has no such item, code creates it, as it does today for a study fund that was not on the list.
- The texts to the client name the product "ביטוח המנהלים".

**Two pension funds at one company**

- Code reads the name of the fund from the file. When the list holds two pension fund items of the same company, and one of them names the supplementary fund ("משלימה" or "כללית"), each file goes to the item of its own fund. In every other case the item is chosen as today.

**Not in this change**

- Managers insurance for the annual report agent. Its list has no managers insurance type, so such a file is left out there.
- The area "הפקת אישורים" of Meitav, and the Meitav Trade area. They are other pages, and they were never opened.
- The area "דוחות תקופתיים – פסגות" of the Altshuler Shaham reports page. The owner chose to leave it out.
- Keeping a dropped file for a later look. The owner chose to discard it.
- Splitting one pension item into two items. When the list has one pension item for a company, every file of both funds is attached to it, as today.
- Repair of files that were filed before this change.
- The plan `pension-short-report-only`. It was never built. The owner had it archived on 2026-12-26 without its rules being copied into the main specs, because this plan states the opposite rule.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-fetch`: the shared rule on what a download drops; what a file is, is decided from the file; managers insurance as a product; a file that is no document of the list is left out; the trace; the Altshuler Shaham tabs; a site can keep only the files that hold the capital declaration certificate, with its own trace step; a pension fund file goes to the item of its own fund.
- `phoenix-fetch`: a row of any sector is taken; only the files that hold the capital declaration certificate are kept; every page of the list is read; a third document type; the product of a "חיים/פנסיה" file is read from the file.
- `harel-fetch`: a third search, in the section "פוליסות חיים"; only the files that hold the capital declaration certificate are kept; a third document type.
- `menora-fetch`: the same one report type, with a third sector by name, "ביטוח חיים"; only the files that hold the capital declaration certificate are kept; a third document type.
- `migdal-fetch`: the same one report type, with every product except health; only the files that hold the capital declaration certificate are kept; a third document type.
- `meitav-fetch`: every card and every row except the excluded ones; every row gives its own file, whatever its title.
- `fetch-step-evidence`: the evidence of the Meitav reports page is kept for good; every card of that page is in a step picture.

## Impact

- Download code: all six files of `src/browserRunner/` for the sites, and the shared name rules in `reportNames.ts`.
- Worker: `src/agents/declarationOfCapital/documentFetch/providers.ts`, `fetchedKinds.ts`, `fetchedRows.ts`, `deliver.ts`, `types.ts`, and two new files for the text rules.
- A download brings more files. Seen so far: Harel adds the rows of "פוליסות חיים", Phoenix adds the rows of the other sections, Menora adds the rows of the sector "ביטוח חיים", Migdal searches every product where it searched two.
- A Migdal download can take a little longer: one search per product the account holds (two or three with the lists seen) where it ran two, each with the waits of a human pace.
- More `file_classification` calls: one for every file whose place and text both say nothing. This is the app's existing paid stage. No new stage is added.
- An item can get several files (a short report, a tax certificate, a capital declaration paper). The file check reads them in order, as it does today for Harel.
- One new trace step for a filtered download, `document_fetch.files_filtered`, with its Hebrew text in the step modal.
- No database migration.
- The runner image changes, so `RUNNER_PROTOCOL_VERSION` is raised.
- Tests: new unit tests with hand-written text and synthetic PDF files. No real client file enters the repository.
- Docs and Notion: `docs/pipeline.md`, the six site pages, the hub, the challenges page, and the pension table.
