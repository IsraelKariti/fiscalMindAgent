## Why

The reports page of every fund site has lists of choices: a year list, a section list, a report type list, a product list. The download code picks one choice in each list. What the other choices are is not saved as a picture.

- A step picture is taken with the lists closed. So the picture shows the chosen value only.
- On Harel and Migdal the lists are drawn by the browser itself, outside the page. A picture of the page never shows such a list open.
- On 2026-12-26 the owner asked which sections the Harel list offers. The answer came from the saved page text of one login, not from a picture. That is how "פוליסות חיים" was found, a section the code never searched.
- The owner decides, site by site, which choices the download uses. The owner needs to see the choices of each list, for each client, the way the site shows them.

## What Changes

- On every login to a fund site, the download saves one step picture for each list of choices of the reports page, taken while the options of that list show.
- The pictures are normal step pictures: they appear in the session's gallery in the admin screen, next to the other steps, and are kept for the same time.
- Altshuler Shaham: the year list of each tab the download opens.
- Harel: the section list, the period list, the year list.
- Migdal: the report type list, the product list (for each report type the download searches), the year list.
- Phoenix: the filter panel with its three groups open: section, type, year.
- Menora Mivtachim: the report type list, the sector list, the year list.
- Meitav: the year list.
- To take a picture the code never picks an option. After the picture the list holds the same value as before.
- A picture that cannot be taken never fails the download.

**Not in this change**

- The tax authority site.
- Any change to which documents are downloaded. That is the change `pension-all-year-files`.
- A new admin screen. The existing gallery shows the new pictures.
- The login screens. Their lists (for example the phone prefix list of Meitav) are not lists of the reports page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `fetch-step-evidence`: every list of choices of a reports page gets a step picture with its options showing.

## Impact

- Download code: `src/browserRunner/altshulerShaham.ts`, `harel.ts`, `migdal.ts`, `phoenix.ts`, `menora.ts`, `meitav.ts`, and one new helper file in `src/browserRunner/`.
- No change to the worker, to the database, to the admin screens, or to the protocol between the worker and the browser program.
- A login saves more step pictures: one to five more per site. Each step also saves the page text and a full page copy, so the storage of a session grows.
- A login takes a little longer: a few seconds per picture.
- On Phoenix the code clicks one "show more years" link that it does not click today (and the title of a filter group, only when that group shows no choice). On Altshuler Shaham and Meitav the code opens the year list also when the wanted year is already chosen.
- The browser program image must be rebuilt. The deploy flow does this on every production deploy.
