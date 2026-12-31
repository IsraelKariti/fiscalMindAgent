## Why

The Phoenix download reads the reports list of every year, page after page. On production (2026-12-24, session 6e4bcb3e) the list had 11 pages, the walk stopped after page 1, and the pension report of 2025 was never seen. The page walk is fixed since, but the download still reads about 88 rows to find the few rows of one year. The site has a year filter that shows only the rows of one year. The owner decided on 2026-12-26 to use it: the link "הצגת שנים נוספות" can be assumed to be there, and the date column is not read anyway.

## What Changes

- After the reports list opens, the download chooses the tax year in the site's year filter, and then walks the pages of the filtered list only. It chooses the tax year and no other year (owner, 2026-12-26).
- When the tax year is not among the years the filter shows, the download first clicks the link "הצגת שנים נוספות".
- The rule that takes a row stays as it is: the report name holds the tax year, and the row is no quarterly report, no detailed report and no health row. The filter only makes the list shorter. It never decides that a row is taken.
- When the filter cannot be used (no year group on the page, the tax year is not offered, or the choice does not take), the download walks every page of the full list, as it does today. A download never fails only because of the filter.
- When the list of the tax year gives no row to take, the download walks the full list before it says "no documents on the site". Nobody has checked yet if the filter goes by the year of the report or by the date it was published (an annual report of 2025 is published in March 2026), so an empty list under the tax year is not yet proof that the site holds nothing.
- The year choice leaves a step picture, and the page pictures carry the year in their name.
- The three filter lists of the page (section, type, year) are written on the trace step of the delivery, where they stay after the pictures are deleted. The section list shows which sectors the client has on the site.
- The "no documents on the site" error says what was walked.
- **BREAKING** for the rule of 2026-11-24 "the walk uses the page bar only, never the site's filters": the year filter is now used. The section filter and the type filter are still never used.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `phoenix-fetch`: the requirement "Phoenix documents are selected by sector and report name across every page" changes: the list is narrowed to the tax year with the site's year filter before it is walked, with a fallback to the full walk. A new requirement states what a download leaves behind about its year choice (step pictures, the filter lists in the trace, the error text).

## Impact

- `src/browserRunner/phoenix.ts`: the year choice, the walk of the filtered list, the fallback, the step pictures, the site lists. The pure part (the years a filter group offers) is tested in `tests/phoenixSelect.test.ts`.
- A new local script that runs the download code on a synthetic reports page (no real account needed).
- The runner image changes, so the worker and the runner image deploy together, as `deploy.yml` already does. The answer format of the runner does not change (`siteLists` exists since `pension-all-year-files`).
- `docs/agents.md` (the Phoenix paragraph), the header comment of `phoenix.ts`, and the Phoenix site page in Notion.
- `pension-all-year-files` is archived (2026-12-26); this change edits the selection requirement as that change left it.
- No database change, no prompt change, no change for the other five sites.
