## Context

How a step picture is taken today:

- Every site file of `src/browserRunner/` calls `debugShot(page, name)` (`launch.ts`) at each step. It records one item: a full-page screenshot, the page text of every frame, a full page copy and a record (`stepEvidence.ts`).
- The worker pulls the items and stores them for 14 days. The admin opens them in the gallery of a session. Nothing in this change touches that part.

The lists of each reports page, as the code and the saved pages show them:

- Altshuler Shaham (`altshulerShaham.ts · selectYear`): one year list per tab, an Angular Material list (`mat-select`). The code opens it only when the chosen year is not the tax year.
- Harel (`harel.ts · fetchSectorRound`): three lists inside the frame `#quarter-reports`: `#madorCurrentValue` (section), `#repType` (period), `#repYear` (year). All three are plain `<select>` elements. The browser draws their open state itself.
- Migdal (`migdal.ts · runRound`): `select#selectApprovalType`, `select#selectApprovalProducts` (the site reloads it for each report type), `select#selectYear` (it appears after the first search). Plain `<select>` elements.
- Phoenix (`phoenix.ts`): no dropdown. A side panel `app-mail-filter` holds three groups with buttons of the role `radio`. The panel is three `app-mail-filter` elements, one per group. On the saved page of 2026-12-24 all three groups show their choices: "תחום" four, "סוג" three ("כל הסוגים", "דוחות", "אישורי מס"), "שנה" four ("כל השנים", 2026, 2025, 2024). A link "הצגת שנים נוספות" shows older years. (The first reading of that page looked at the first element only, and took the other two groups for closed; corrected 2026-12-26.) The code clicks none of them today.
- Menora Mivtachim (`menora.ts · openSelect`): three pickers. The code opens each one (`[role=listbox]`) and clicks a choice in it.
- Meitav (`meitav.ts`): one year list, an MUI Autocomplete (`input#selectYear`, options in `#selectYear-listbox`). The code opens it to read the years.

## Goals / Non-Goals

**Goals:**

- One step picture per list of the reports page, with the options showing, on every login to the six fund sites.
- No change to which documents are downloaded.
- The download never fails because of a picture.

**Non-Goals:**

- A new screen, a new table or a new field of the step record.
- Pictures of login screens, or of the tax authority site.
- Reading the options as data for the download code. The page text of the step already holds them.

## Decisions

### 1. Three ways to make the options show, by the kind of list

- **A list the code already opens** (Menora Mivtachim, Meitav, and Altshuler Shaham when the year must be changed): the code calls `debugShot` while the list is open, before it clicks its choice. No new click.
- **A list the code does not need to open** (Altshuler Shaham when the tax year is already chosen; the "show more years" link of Phoenix, and a Phoenix group that shows no choice): the code opens it, calls `debugShot`, and closes it with the Escape key (Altshuler Shaham) or leaves the groups open (Phoenix: an open group picks nothing).
- **A plain `<select>`** (Harel, Migdal): see decision 2.

Alternative considered: save the options as text only. Rejected: the owner asked for pictures, and the page text of every step already holds the options.

### 2. A plain `<select>` is shown as an open list box for the picture

A new file `src/browserRunner/optionShots.ts` holds one function, `shotSelectOptions(page, select, name)`:

- It reads the number of options and the current value.
- It sets two things on the element, in the page: the attribute `size` to the number of options (40 at most), and an inline style that fixes the element at the place of the closed list and above the page (`position: fixed` with the top, left and width of the closed list, `z-index`, `height: auto`, every rule `!important`). The local check showed why: with `position: relative` a parent that hides its overflow cut the open list after three options. A `<select>` with a `size` draws every option inside the page, as an open list box. This is the browser's own drawing of the real options.
- It calls `debugShot(page, name)`.
- In a `finally` block it puts back the old `size` attribute and the old `style` attribute, and checks that the value is the one it read.

Setting an attribute fires no `change` event, so the site runs no search and the value stays. The function takes a `Locator`, so it works the same for a list inside the frame of Harel (`reports.locator('#repYear')`).

Every error inside the function is caught and logged. Only the putting back runs always.

Alternative considered: draw a box with the option texts over the page. Rejected: it is the code's drawing, not the site's, and the owner wants to see the site.

Alternative considered: a screenshot of the element only. Rejected: a step item is a full-page screenshot with its page text, and the gallery shows that. One kind of item keeps the gallery simple.

### 3. Where each picture is taken

- Harel: once, after `waitForReportsApp` and before the first round: section, period, year.
- Migdal: the report type list once after the reports page loads; the product list inside `runRound`, after `waitForProductOptions`, once per report type; the year list the first time it is visible.
- Altshuler Shaham: inside `selectYear`, right after the list is opened. `selectYear` now opens the list also when the tax year is already chosen, takes the picture, and closes it with Escape.
- Phoenix: once, after the reports list shows and before the first page is read. The code clicks the "show more years" link when it is visible, and the title of a group that shows no choice, then calls `debugShot` once. It reads the rows before and after and logs a difference.
- Menora Mivtachim: after each of the three `openSelect` calls.
- Meitav: where the code opens the year list to read the years.

Step names hold "options" and the list: for example `harel-07a-options-section`, `migdal-06b-options-product-1`, `phoenix-06a-options-filters`, `as-06a-options-year-pension`.

### 4. No pause is added, and the pictures do not count as a step of the flow

Each picture adds the time of one `debugShot`. The longest flow (Migdal) gets up to five more. The session limit is ten minutes, and the downloads stay first: a picture is never retried.

## Risks / Trade-offs

- [A site notices a change of its page (the `size` attribute), or the extra clicks on Phoenix] → The change is inside the page only and sends nothing to the site. The Phoenix clicks open groups and pick nothing. The first real login of each site is an owner check (tasks 5.1 to 5.3).
- [The open list box of Harel is cut by the frame it sits in] → The style lifts the element, but a frame can still cut it. The owner check of Harel looks at this. The page text of the step holds every option in any case.
- [Angular draws the Migdal list again while its options show, and the attribute is lost] → The picture is then of a closed list. Nothing else changes. The owner check of Migdal looks at this.
- [A Phoenix group that shows no choice does not open by a click on its title] → No closed group was ever seen, so its markup is not known. The code tries, logs a failure, and takes the picture of what shows.
- [More storage per login] → One to five more items per login, kept 14 days like the others.

## Open Questions

- None that block the work. The three owner checks tell whether a picture of a real site looks right.
