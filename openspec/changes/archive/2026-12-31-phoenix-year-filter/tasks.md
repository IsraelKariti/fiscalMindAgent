## 1. The years of a filter group (pure code)

- [x] 1.1 Add `phoenixYearsOf(labels)` to `src/browserRunner/phoenix.ts`: the years among the labels of a filter group (a label of exactly four digits; "כל השנים" gives none); verify with new cases in `tests/phoenixSelect.test.ts`
- [x] 1.2 Run `npm run typecheck` and the test file `tests/phoenixSelect.test.ts`; both pass

## 2. The page code

- [x] 2.1 Move the page loop of `downloadDocuments` into one function that walks the list as it stands and returns the documents it took, with a label for the step names; a list with no row is an empty walk; verify that the existing tests and `npm run typecheck` still pass
- [x] 2.2 Make the part of `downloadDocuments` after the reports page is open an exported function, so a script can run it on a page it loaded itself; verify with `npm run typecheck`
- [x] 2.3 Add the read of the three filter groups (title and the label of every choice), done once after `shotPhoenixFilters`, and note them with `noteSiteLists` as "תחום", "סוג", "שנה"; verify in task 3.2 that the returned documents carry the three lists
- [x] 2.4 Add the year choice: find the year group by its four-digit radios, click "הצגת שנים נוספות" when the tax year is not offered, click the radio of the tax year, wait for `aria-checked="true"` and for stable rows, and bring the list to page 1; return "not usable" with the reason in every other case; verify in task 3.2
- [x] 2.5 Wire the download: choose the tax year, take the picture `phoenix-06b-year-<year>`, walk its list with page pictures named `phoenix-07-year-<year>-page-<n>-done`; when the filter is not usable, or the list of the tax year gave no row, walk the full list with today's step names, after "כל השנים" is clicked and confirmed whenever the tax year was clicked; fail with a clear error when "כל השנים" cannot be confirmed; verify in task 3.2
- [x] 2.6 Log the pages of the tax year list, the taken rows and the dropped rows with their reason; log a warning with the reason when the full list is walked; make the `NoDocumentsOnSiteError` text say what was walked; verify in task 3.2 by reading the script output

## 3. Local check on a synthetic page

- [x] 3.1 Write `scripts/phoenixYearFilterCheck.ts`: it builds a synthetic reports page with the structure of the saved production page (three `app-mail-filter` radio groups, older years behind "הצגת שנים נוספות", rows per year, 8 rows per page, the bold mark on the current page, a download control that saves a small PDF) and runs the exported download function on it with Playwright's local Chrome; no named function inside `evaluate`; verify that the script starts and opens the page
- [x] 3.2 Run the script for these cases and verify that each prints the expected taken rows: (a) the tax year is shown and its list holds the reports, on more than one page; (b) the tax year is behind the link; (c) the page has no year group, so the full list of several pages is walked; (d) the filter does not offer the tax year; (e) the choice does not take, so "כל השנים" is chosen and the full walk takes each row once; (f) the filter goes by the publishing date, so the list of the tax year gives nothing and the full walk finds the reports; (g) "כל השנים" cannot be confirmed, so the download fails with the error
- [x] 3.3 Run the whole test suite and `npm run typecheck`; both pass

## 4. Documentation

- [x] 4.1 Update the Phoenix paragraph of `docs/agents.md` and point 5 of the header comment of `src/browserRunner/phoenix.ts`: the year filter is used, the section and type filters are not; verify that neither text still says "never the site's filters"
- [x] 4.2 Update the Phoenix site page in Notion and its card on the hub (read `STYLE.md` first): the step of the year choice and the fallback to the full list; verify by reading the page after the edit

## 5. Deploy and live check (owner)

- [ ] 5.1 Deploy the worker and the runner image together to the sandbox, then to production; verify that a Phoenix login passes the runner version check
- [ ] 5.2 With a real Phoenix account (choose the tax year from the Notion page "החשבונות שלי באתרי הקופות"), run one download; in the session gallery verify the picture of the year choice and of each page; in the worker log read whether the annual rows were taken under the tax year or only in the full walk, and compare the taken rows with the full list on the site by hand
- [ ] 5.3 Write in `design.md` (Open Questions) how the year filter decides, as task 5.2 showed, and tell the owner the result
