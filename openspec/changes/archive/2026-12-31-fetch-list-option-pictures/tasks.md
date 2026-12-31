## 1. The helper for a plain list

- [x] 1.1 Create `src/browserRunner/optionShots.ts` with `shotSelectOptions(page, select, name)` (design.md, decision 2): show the options with the `size` attribute and a lifting style, call `debugShot`, put the attribute and the style back in a `finally` block, check the value, catch and log every error; verify with task 1.2
- [x] 1.2 Write a script in the scratch folder (not in the repository) that opens a local HTML page with one `<select>` of seven options in the page and one inside a frame, runs `shotSelectOptions` on both with a local browser, and saves the two screenshots; verify by looking at the screenshots that all seven options show, and by reading the page after the call that `size`, `style` and the value are as before
- [x] 1.3 Add a pure function for the number of options to show (the number of options, 40 at most, never under 2) and a test file `tests/optionShots.test.ts`, added to the `npm test` list in `package.json`; verify the test passes

## 2. Harel and Migdal: plain lists

- [x] 2.1 In `src/browserRunner/harel.ts`, after `waitForReportsApp` and before the first round, call `shotSelectOptions` for `#madorCurrentValue`, `#repType` and `#repYear` inside the frame, with the step names `harel-07a-options-section`, `harel-07b-options-period`, `harel-07c-options-year`; verify with `npm run typecheck` and by reading that no `selectOption` and no search runs between the three calls
- [x] 2.2 In `src/browserRunner/migdal.ts`, call `shotSelectOptions` for the report type list once after the reports page loads, for the product list in `runRound` after `waitForProductOptions` (once per report type), and for the year list the first time it is visible; verify with `npm run typecheck` and by reading that a round with a product the list does not offer still gets its product picture

## 3. Sites whose list the code opens

- [x] 3.1 In `src/browserRunner/altshulerShaham.ts`, change `selectYear` to open the year list also when the tax year is already chosen, call `debugShot` with the name `as-06a-options-year-<tab key>` while it is open, and close it with Escape when no choice is needed; verify with `npm run typecheck` and by reading that the return value of `selectYear` is the same as before for the three cases (year chosen, year picked, year not offered)
- [x] 3.2 In `src/browserRunner/menora.ts`, call `debugShot` after each of the three `openSelect` calls (report type, sector, year), before the click on the choice; verify with `npm run typecheck`
- [x] 3.3 In `src/browserRunner/meitav.ts`, call `debugShot` where the year list is open for reading the years; verify with `npm run typecheck`

## 4. Phoenix: the filter panel

- [x] 4.1 In `src/browserRunner/phoenix.ts`, after the reports list shows and before the first page is read, click "הצגת שנים נוספות" when it is visible, open a group of `app-mail-filter` that shows no choice by a click on its title, and call `debugShot` once with the name `phoenix-06a-options-filters`; every click is in a try block and a failure is logged; no button of the role `radio` is clicked; verify with `npm run typecheck` and by reading the code that no `[role=radio]` is clicked
- [x] 4.2 Read the rows of the first page before and after the new code in a local run against a local copy of the filter panel (the same elements, classes and roles as the saved page of 2026-12-24, with invented rows and no client data); verify the same rows are read, that no choice was clicked, and by looking at the picture that the three groups and the older years show

## 5. Checks on real sites (owner)

- [ ] 5.1 After the next real Harel login, open the session gallery; verify three option pictures, each showing every option, and that the documents were downloaded as before
- [ ] 5.2 After the next real Migdal login, open the session gallery; verify the report type, product and year pictures, and that the documents were downloaded as before
- [ ] 5.3 After the next real login to Altshuler Shaham, Phoenix, Menora Mivtachim and Meitav, open each session gallery; verify the option pictures, and on Phoenix that the list of reports was read as before

## 6. Close

- [x] 6.1 Update the comment block of the flow in each of the six site files with the new option steps; verify by reading that the comment and the code say the same
- [x] 6.2 Run `npm run typecheck` and `npm test`; verify both pass
- [ ] 6.3 Add the first real option pictures of each site to its Notion page, in the card "איך הקוד מסנן ובוחר אילו קבצים להוריד", with every personal detail covered (`STYLE.md`); verify each picture by looking at it before the upload
