## MODIFIED Requirements

### Requirement: Phoenix documents are selected by sector and report name across every page
After login the platform SHALL open the personal area's reports list ("דוחות ומסמכים" → "דוחות"). Before it reads the rows, it SHALL narrow the list with the site's year filter (the group "שנה" of the filter panel): it SHALL choose the tax year, and no other year. It SHALL then walk every page of the narrowed list with the list's page-bar controls. It SHALL never use the site's sector filter or type filter.

When the tax year is not among the years the filter shows, the platform SHALL first click the link "הצגת שנים נוספות" of the year group, and SHALL then look for the year again. After the choice, the platform SHALL confirm that the filter marks the tax year as chosen and that the list stands on its first page, before it reads a row.

The filter SHALL only make the list shorter. It SHALL never decide that a row is taken: the rule below is applied to every row of every walked page, as before.

When the filter cannot be used, the platform SHALL walk every page of the full list, as before this change. This applies when the page has no year group, when the filter does not offer the tax year also after the link was clicked, when the choice is not marked as chosen, or when the list does not stand on its first page after the choice. Before the full walk the platform SHALL make sure the year filter stands on "כל השנים". A download SHALL NOT fail only because the filter could not be used. When the tax year was clicked and the filter cannot be put back on "כל השנים", the download SHALL fail with an error that says so, because the list on the page is then not known.

When the list of the tax year was walked and no row was taken, the platform SHALL put the filter back on "כל השנים" and SHALL walk every page of the full list, before the download ends with "no documents on the site". It is not known if the filter goes by the year a report is about or by the date it was published (an annual report of a year is published in the year after it), so an empty list under the tax year is not proof that the site holds no document of that year.

The walk SHALL NOT stop after the first page because of the way the page bar marks the current page: the site marks it with bold text inside the page button, and the walk SHALL read the current page from that mark. From every row it SHALL read the report name and the תחום (sector) column. A row SHALL be taken when its report name contains the tax year as a four-digit string, does not contain "רבעון", and is not the name of a detailed report, whatever its sector is, with one exception: a row whose sector names health or dental insurance (it holds "בריאות" or "שיניים") SHALL be skipped and logged. The sector SHALL only give the first guess of what the row is: `pension_annual` when the sector contains "פנסיה", `study_fund_annual` when it contains "השתלמות". A row of any other sector (seen on the site: "ביטוח כללי") has no first guess: it SHALL be downloaded, and what its file is, is decided from the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states. A report name is the name of a detailed report when it holds the word "מפורט" or the word "מלא" as a whole word (seen on the site: "דוח מפורט לשנת <year>", "דוח שנתי מלא <year>"); such a row SHALL be skipped and SHALL never be downloaded. A name worded in any other way SHALL NOT be dropped by this check.

The row's date column SHALL NOT be used for the year decision. Every taken row SHALL be downloaded, including rows with identical names (a client may hold several policies with the same report name). Every kind SHALL always be taken (the session's document set is every kind).

#### Scenario: Study fund and pension for 2024
- **WHEN** the tax year is 2024 and the list holds "דוח שנתי מלא 2024" and "דוח שנתי מקוצר ואישור מס 2024" under גמל והשתלמות plus "דוח מפורט לשנת 2024" and "דוח מקוצר לשנת 2024" under חיים/פנסיה
- **THEN** "דוח שנתי מקוצר ואישור מס 2024" is downloaded and tagged `study_fund_annual`, "דוח מקוצר לשנת 2024" is downloaded and tagged `pension_annual`, and the two detailed reports are not downloaded

#### Scenario: Quarterly reports are skipped
- **WHEN** the tax year is 2023 and the חיים/פנסיה sector lists "דוח מפורט לשנת 2023", "דוח מקוצר לשנת 2023", "אישור מס ביטוח חיים מקוצר לשנת 2023" and "דוח רבעון ראשון לשנת 2023"
- **THEN** "דוח מקוצר לשנת 2023" and "אישור מס ביטוח חיים מקוצר לשנת 2023" are downloaded as `pension_annual`, and the detailed report and the quarterly report are not

#### Scenario: A row of a sector the platform has no word for
- **WHEN** the tax year is 2025 and the list holds "דוח שנתי 2025" under the sector "ביטוח כללי" and "דוח מקוצר לשנת 2025" under חיים/פנסיה
- **THEN** both rows are downloaded, the second is tagged `pension_annual`, and what the first file is, is decided from the file

#### Scenario: A row of the health sector
- **WHEN** the tax year is 2025 and the list holds "דוח שנתי 2025" under a sector that holds "בריאות"
- **THEN** the row is not downloaded and is logged as left out

#### Scenario: Only the detailed report exists for one sector
- **WHEN** the tax year is 2024, the חיים/פנסיה sector lists only "דוח מפורט לשנת 2024" for the year, and the גמל והשתלמות sector lists "דוח שנתי מקוצר ואישור מס 2024"
- **THEN** the study-fund report is delivered, nothing is delivered for the pension, and the session does not fail

#### Scenario: Year comes from the name, not the date
- **WHEN** a row is dated 15.03.2025 and named "דוח שנתי מקוצר ואישור מס 2024" and the tax year is 2024
- **THEN** the row is taken; a row dated 31.12.2024 whose name says 2023 is not

#### Scenario: The year filter shows the tax year
- **WHEN** the tax year is 2025, the year group shows "כל השנים", 2026, 2025 and 2024, and the list under 2025 holds "דוח שנתי מקוצר ואישור מס 2025" and "דוח מקוצר לשנת 2025"
- **THEN** 2025 is chosen, every page of its list is walked, the two reports are downloaded, no other year is chosen, and no page of the full list is walked

#### Scenario: The tax year is behind the link
- **WHEN** the tax year is 2022 and the year group shows 2026, 2025, 2024 and the link "הצגת שנים נוספות"
- **THEN** the link is clicked, 2022 is chosen and every page of its list is walked

#### Scenario: The filter does not offer the tax year
- **WHEN** the tax year is 2019 and the year group does not offer 2019, also after the link was clicked
- **THEN** every page of the full list is walked, as before this change

#### Scenario: The page has no year group
- **WHEN** the reports list opens and the filter panel holds no group of years
- **THEN** every page of the full list is walked, as before this change, and the reason is logged

#### Scenario: The choice does not take
- **WHEN** the tax year is 2025 and after the click on 2025 the filter does not mark 2025 as chosen
- **THEN** the filter is put back on "כל השנים", every page of the full list is walked, and each matching row is downloaded once

#### Scenario: The filter cannot be put back
- **WHEN** the tax year was clicked, the choice did not take, and "כל השנים" is not marked as chosen after it was clicked
- **THEN** the download fails with an error that names the year filter, and no file is delivered

#### Scenario: The list of the tax year gives nothing
- **WHEN** the tax year is 2025, the list under 2025 holds only quarterly reports of 2025 and the annual reports of 2024, and the full list also holds "דוח שנתי מקוצר ואישור מס 2025" dated 15.03.2026
- **THEN** nothing is taken under 2025, the filter is put back on "כל השנים", every page of the full list is walked, and the report of 2025 is downloaded

#### Scenario: Matching rows on later pages
- **WHEN** 2025 is chosen, its list has 3 pages, and the matching rows sit on page 3
- **THEN** the walk reaches them by pressing the page bar's next control until the current page is the last page shown, and they are downloaded

#### Scenario: A list of 11 pages with the pension rows after page 1
- **WHEN** the year filter could not be used, the page bar of the full list shows the pages 1 to 11, marks the current page with bold text and with no border, and the rows of the חיים/פנסיה sector for the tax year sit on page 4
- **THEN** the walk reads all 11 pages, and the short report rows of page 4 are downloaded

#### Scenario: No matching row anywhere
- **WHEN** the login worked, the list of the tax year gave no row to take, every page of the full list was then walked, and no row matched the tax year, or every row that carried the year was a detailed or a quarterly report
- **THEN** the session ends with the "no documents on the site" outcome and the client receives the canned Phoenix no-documents message, and the agent is told not to retry blindly

## ADDED Requirements

### Requirement: A Phoenix download shows which year it chose and which lists the page offered
A Phoenix download SHALL leave behind what it did with the year filter, so a later reader can tell which rows it saw.

The year choice SHALL leave one step evidence item, taken after the choice, with the tax year marked in the filter and the first page of its list showing. The name of that step SHALL hold the year. The step item of each walked page of the filtered list SHALL hold the year and the page number in its name. The pages of a full walk SHALL keep the step names they have today. The item of the filter panel with every option showing (capability `fetch-step-evidence`) SHALL still be recorded first, before the year is chosen.

The three lists of the filter panel (section, type, year) SHALL be sent with the download answer, each with the label of every option in the order of the site, and SHALL be written on the trace of the conversation as the shared requirement "The lists a site showed stay in the trace" states. The year list SHALL hold the older years too, when the link "הצגת שנים נוספות" was clicked.

The log of the download SHALL say how many pages the list of the tax year had, which rows were taken and which rows were left out with the reason. When the full list is walked, the log SHALL say why: the filter could not be used (with the reason), or the list of the tax year gave no row.

When a download ends with "no documents on the site", its error SHALL say what was walked: the list of the tax year and then the full list, or the full list alone.

#### Scenario: The tax year chosen
- **WHEN** a download of the tax year 2025 chooses 2025 and its list has two pages
- **THEN** the session's evidence holds the item of the filter panel, then an item for the choice of 2025, then an item for each of the two pages, and each of the last three names holds 2025

#### Scenario: The lists in the trace
- **WHEN** a download reads the section list "כל התחומים", "חיים/פנסיה", "ביטוח בריאות", "גמל והשתלמות" and brings two files
- **THEN** the trace step that holds the site lists shows a line for the section list with the four options, a line for the type list and a line for the year list

#### Scenario: Nothing found
- **WHEN** a download of the tax year 2025 chooses 2025, takes no row, walks the full list and takes no row
- **THEN** the error of the download says that the list of 2025 and then the full list were walked, and that no document of 2025 was listed

#### Scenario: A full walk
- **WHEN** the page has no year group and the full list of 11 pages is walked
- **THEN** the log says that the year filter was not found, and the page items carry the names they have today
