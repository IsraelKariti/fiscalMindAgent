## Context

See `proposal.md` for the reason. What the code and the saved page of the production download (session 6e4bcb3e, 2026-12-24) show:

- `src/browserRunner/phoenix.ts` · `downloadDocuments` opens `/mails/reports`, takes the picture of the filter panel (`shotPhoenixFilters`), and then walks the full list with the page bar: `readRows` → `choosePhoenixRows` → download → `flipToNextPage`. 8 rows per page. The list is loaded once; paging is done in the browser.
- The filter panel is three `app-mail-filter` elements, one per group. Each choice is a `button[role="radio"]`, and the chosen one has `aria-checked="true"`. Seen on the saved page:
  - תחום: "כל התחומים" (chosen), "חיים/פנסיה", "ביטוח בריאות", "גמל והשתלמות"
  - סוג: "כל הסוגים" (chosen), "דוחות", "אישורי מס"
  - שנה: "כל השנים" (chosen), 2026, 2025, 2024, and under them a `div` with the text "הצגת שנים נוספות"
- `shotPhoenixFilters` already opens a closed group and clicks "הצגת שנים נוספות" for its picture, and never clicks a choice.
- Not known: if the year filter goes by the year a report is about or by its publishing date; if a choice moves the list back to page 1; what the page shows for a year with no row. No live session was available to check.
- `siteLists` (the lists of the page, sent with the download answer and written on the trace) exists since `pension-all-year-files`; Migdal and Meitav fill it. Phoenix does not yet.

## Goals / Non-Goals

**Goals:**
- Read the rows of the tax year only, with the site's year filter.
- Never lose a download because of the filter: any doubt ends in the full walk of today.
- Leave enough in the logs of the first real downloads to learn how the filter decides.

**Non-Goals:**
- Choosing any year other than the tax year.
- Using the section filter or the type filter.
- Changing which rows are taken, how files are filtered by content, or how files are filed.
- Repairing the client of session 6e4bcb3e (the missing pension file and the provident fund file under the study fund item).
- The other five sites.

## Decisions

**1. The tax year only (owner, 2026-12-26).**
The download chooses the tax year in the year filter and no other year. A plan that also chose the next year was proposed and not approved.
- What this leaves open: the filter may go by publishing date. The row "דוח שנתי מקוצר ואישור מס 2025" is dated 15.03.2026, so such a filter would show it under 2026 and not under 2025. Decision 2 covers the case where the tax year list then gives nothing. The case it does not cover is in Risks.

**2. An empty result under the tax year is followed by the full walk.**
When the walk of the tax year list takes no row, the filter is put back on "כל השנים" and the full list is walked, before the download says "no documents on the site". Without this, a filter that goes by publishing date would end every download with a false "no documents" message to the client. The cost is time only, and only when nothing was found. No file is taken twice, because nothing was taken.
- Alternative, trust the empty list: one walk less, and a false "no documents" if the filter goes by publishing date. Rejected until a real download shows how the filter decides.

**3. The filter narrows, the name rule decides.**
`choosePhoenixRows` is not changed and runs on every row of every walked page. So a wrong guess about the filter can only show too few rows, never take a wrong row.

**4. The years a group offers is a pure function.**
`phoenixYearsOf(labels)` turns the labels of a filter group into numbers (a label that is exactly four digits; "כל השנים" is not a year). The year group is the group for which it returns at least one year. Tested in `tests/phoenixSelect.test.ts`.

**5. Finding the year group and making the choice.**
- The year group is the `app-mail-filter` that holds at least one radio whose label is four digits. The title "שנה" is not used to find it: the labels are what the code needs.
- When the tax year is not offered and the link "הצגת שנים נוספות" shows in the year group, click it once and read the years again. `shotPhoenixFilters` has usually clicked it already; then the years are simply there.
- The choice is a click on the radio of the tax year, then a wait (up to 10 s) until that radio has `aria-checked="true"`, then a short wait until two reads of the rows give the same rows.
- After the choice, read the page bar. No bar, or a bar on page 1, is fine. A bar on another page: click the number button "1" once and read again. Still not page 1 → the filter is not usable.
- Every "not usable" answer comes before a row is read, so no file has to be dropped.

**6. One walk function, used two ways.**
The loop of `downloadDocuments` moves into one function that walks the list as it stands and returns the documents it took. It is called for the list of the tax year, and for the full walk. It takes a label for the step names (`year-2025` or none). A filtered list with no row is an empty walk, not an error: the wait for the first row happens once, before the filter is touched.

**7. Going back to the full list.**
Before a full walk that follows a click on the tax year (the choice did not take, the list is not on page 1, or the tax year list gave nothing), "כל השנים" is clicked and confirmed by `aria-checked="true"`. When it cannot be confirmed, the download fails with a clear error. Walking a list in an unknown state could quietly miss rows, which is the failure of 2026-12-24. When the tax year was never clicked, the filter is not touched.

**8. Step names and the trace.**
- `phoenix-06a-options-filters` stays first, as today.
- `phoenix-06b-year-<year>` after the choice.
- `phoenix-07-year-<year>-page-<n>-done` for the pages of the tax year list; `phoenix-07-page-<n>-done` for a full walk, as today.
- The three groups are read once, after the picture of the panel (so the older years are in), and noted with `noteSiteLists` as the lists "תחום", "סוג", "שנה". No change to the answer format, so `RUNNER_PROTOCOL_VERSION` stays.
- The `NoDocumentsOnSiteError` text says what was walked.

**9. Checking the page code without a real account.**
The unit tests cannot click a page. A new script `scripts/phoenixYearFilterCheck.ts` builds a small synthetic reports page (three radio groups, older years behind the link, rows per year, 8 rows per page, the bold mark on the current page, a download control that saves a tiny PDF) and runs the same download function on it with the local Chrome of Playwright. For this, the part of `downloadDocuments` after the page is open becomes its own exported function, so the script can call it on a page it loaded itself.
- The synthetic page copies the structure seen on the saved production page. It proves the code against that structure, not against the live site. The live check stays an owner task.

## Risks / Trade-offs

- [The filter goes by publishing date, and the tax year list holds a taken row of its own (for example a tax certificate published in December) while the annual report sits under the next year] → the download delivers the first file and never sees the annual report. Not covered, by the owner's decision to choose the tax year only. The first real download (task 5.2) shows under which year the annual rows sit; if they sit under the next year, the owner decides again.
- [The live site behaves differently from the saved page, for example the choice loads slowly or the radio is not marked] → every such case ends in the full walk, which is today's behaviour; the reason is logged as a warning.
- [A site change removes the radios] → the full walk runs, and the warning in the log says the year group was not found.

## Migration Plan

Deploy the worker and the runner image together (`deploy.yml` does this). No data to migrate. Rollback: deploy the previous commit; the full walk is the old behaviour and has no stored state.

## Open Questions

- Does the year filter go by the year of the report or by the publishing date? The first real download answers it in the log.
