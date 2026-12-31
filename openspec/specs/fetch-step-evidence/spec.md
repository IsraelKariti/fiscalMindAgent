# fetch-step-evidence Specification

## Purpose

What the platform records at every step of a website fetch run on a client's behalf (screenshot, page HTML, full page snapshot, page log), how long it keeps that evidence, and how an admin reaches it afterwards — so a site the operator can only ever see through a live client session can still be studied after the session is gone.

## Requirements

### Requirement: Every fetch step leaves evidence
At every step of a website fetch (the points where a provider today saves a dev-only debug screenshot: page loaded, credentials filled, code screen, code filled, logged in, reports page, filters set, results, and the moment of a failure), the browser runner SHALL record a step evidence item consisting of:
- a full-page screenshot (PNG) of the page as it is at that moment;
- the serialized HTML of the page as it is at that moment, for the main frame and for every child frame the runner can read (the live DOM, not the originally downloaded source);
- a complete snapshot of the page with its resources (MHTML), so the page can be opened offline in a browser as it looked;
- a step record (JSON) holding the step name, the ordinal of the step within the session, the time, the page URL and title, the URL of every frame, the browser console messages and the failed or error (status 400 or above) HTTP responses observed since the previous step.

Evidence SHALL be recorded for successful steps and failed steps alike, in production and locally. Recording evidence SHALL never fail the step: when one part cannot be captured (page closed, capture timed out, part over its size limit) the other parts SHALL still be recorded and the record SHALL say which part is missing and why.

#### Scenario: Successful login leaves evidence
- **WHEN** a Menora fetch logs in, reaches the reports page and downloads a report without error
- **THEN** the session's evidence holds one item per step the provider passed (login page, credentials filled, code screen, code filled, logged in, reports page, filters, results), each with a screenshot, HTML, snapshot and record

#### Scenario: Failed step leaves evidence of the failure
- **WHEN** the year list on a site does not offer the requested year and the download step fails
- **THEN** the evidence holds the items of every step before the failure plus a final item named after the failing stage, taken at the moment of the failure, and the record of that item carries the error text

#### Scenario: One part cannot be captured
- **WHEN** the snapshot capture of a step times out while the screenshot succeeds
- **THEN** the step item is recorded with its screenshot, HTML and record, the record names the snapshot as missing with the reason, and the fetch continues unaffected

### Requirement: Evidence survives the runner
The evidence SHALL be moved out of the runner into the platform's own storage before the runner's container or browser goes away: after every step the worker SHALL pull the items recorded since its previous pull, and after a failed step it SHALL pull before closing the session or deleting the container. Evidence SHALL be stored per session, so everything of one session is found from the session id alone, and SHALL be readable without any database row pointing at it. Pulling or storing evidence SHALL never change the outcome of the fetch; a pull that fails SHALL be logged and the fetch SHALL proceed.

#### Scenario: Failure right after login
- **WHEN** the login step fails in production (the container is deleted on failure)
- **THEN** the evidence of the login page, the filled form and the failure moment is in platform storage before the container is deleted

#### Scenario: Download completes
- **WHEN** the download step completes and the runner closes the browser
- **THEN** every item recorded during the download step is in platform storage

#### Scenario: Evidence pull fails
- **WHEN** the worker cannot reach the runner's evidence route after a successful code submission
- **THEN** the session continues to the download step, the delivery happens as usual and the missing pull is logged

### Requirement: Evidence is kept for a retention window
The platform SHALL keep a session's evidence for a configurable number of days (`DOCUMENT_FETCH_DEBUG_RETENTION_DAYS`), defaulting to 14, and the existing daily cleanup SHALL delete only evidence older than that window. Evidence of successful sessions SHALL be kept for the same window as evidence of failed sessions. The kill-switch exemption of the cleanup SHALL still apply.

One exception (owner, 2026-12-26): the evidence of the steps of the Meitav reports page SHALL be kept for good, and the daily cleanup SHALL never delete it. These are the steps whose name starts with `meitav-06` or `meitav-07`: the reports page, the open year list, the cards of the tax year, and the extra pictures of those cards. Every part of such a step is kept: the picture, the HTML copy, the snapshot and the record. The owner reads them later to learn which cards an account shows. The other steps of a Meitav session (the login screen, the code screen, a failed step) show the typed id number and the one-time code, and SHALL age out with the window like every other step. The cleanup SHALL decide from the name of the stored file alone.

#### Scenario: Old evidence removed
- **WHEN** the daily cleanup runs and a session's evidence is 15 days old with the default retention
- **THEN** that session's evidence is deleted and a session's evidence from 10 days ago is kept

#### Scenario: Successful session kept
- **WHEN** a session delivered its documents 10 days ago
- **THEN** its evidence is still available

#### Scenario: The Meitav reports page after the window
- **WHEN** the daily cleanup runs and a Meitav session is 60 days old
- **THEN** the evidence of its steps `meitav-06-reports-page`, `meitav-06a-options-year` and `meitav-07-year-2025` is still stored and opens in the session's gallery, and the evidence of its login steps is deleted

#### Scenario: The reports page of another site
- **WHEN** the daily cleanup runs and a Migdal session is 60 days old
- **THEN** all its evidence is deleted, the reports page included

### Requirement: Admins can open a session's evidence gallery
An admin SHALL be able to open the evidence gallery of a fetch session: the steps of the session in order, each showing its screenshot, and for each step a way to view the HTML copy, download the HTML copy, download the snapshot and view the step record (URL, title, time, console messages, error responses, missing parts). A step whose evidence is incomplete SHALL still appear with what was captured. A session with no evidence (older than the retention window, a session that never reached a login, or evidence never pulled) SHALL show a short "no evidence kept" note.

The gallery SHALL be reachable from the site-access screen (the last access of each built card links to its session's gallery) and from any trace step whose target is the fetch session (see `conversation-trace`). The gallery SHALL be visible only to an admin; an accountant's session, a staff viewer and the monday embed SHALL NOT reach it or its data.

#### Scenario: Admin opens the gallery of a failed session
- **WHEN** an admin opens the gallery of a session that failed at the download step
- **THEN** the admin sees each step's screenshot in order, ending with the failure screenshot, and can open the HTML copy and the record of the step where the year list was read

#### Scenario: Gallery from the site-access card
- **WHEN** an admin presses the last-access line of the Menora pension card
- **THEN** the gallery of that session opens

#### Scenario: Session without evidence
- **WHEN** an admin opens the gallery of a session that expired before any login
- **THEN** the gallery shows "no evidence kept" and nothing else

#### Scenario: Non-admin requests the gallery data
- **WHEN** a signed-in accountant requests the evidence list or any evidence file of a session
- **THEN** the request is refused like every other admin route and no bytes are sent

### Requirement: Evidence files are served safely
Evidence SHALL be streamed through the server under the admin's session; no public or signed storage link SHALL be issued. The screenshot SHALL be served inline as an image. The HTML copy SHALL be viewable only inside a sandbox: the server SHALL send it with a content-security-policy that sandboxes the document and forbids script execution, so nothing from the external site can run on the platform's origin; the HTML copy and the snapshot SHALL also be downloadable as files. Every evidence response SHALL forbid content-type sniffing. The server SHALL answer "not found" for an evidence path that is not one of the session's recorded items.

#### Scenario: HTML copy viewed in the gallery
- **WHEN** an admin views a step's HTML copy
- **THEN** it is shown inside a sandboxed frame with scripts disabled, and no script from the copied page runs

#### Scenario: Snapshot download
- **WHEN** an admin downloads a step's snapshot
- **THEN** the browser saves an `.mhtml` file that opens offline as the page looked

#### Scenario: Path outside the session
- **WHEN** a request names an evidence file of another session or a path with directory traversal
- **THEN** the server answers "not found" and sends no bytes

### Requirement: The mock fetch leaves synthetic evidence
When the platform runs with the mock fetch (`DOCUMENT_FETCH_MOCK=true`), each mock session SHALL leave a small synthetic evidence set (at least two steps with a screenshot, an HTML copy and a record) so the gallery can be checked locally without a browser.

#### Scenario: Mock session gallery
- **WHEN** an admin opens the gallery of a mock session that delivered its mock documents
- **THEN** the gallery shows the synthetic steps with their screenshots and records

### Requirement: Every card of a reports page is in a step picture
The Meitav reports page shows one card per product, and an account with many products has cards below the first screen. The step pictures of the reports page (`meitav-06-reports-page`) and of the cards of the tax year (`meitav-07-year-<year>`) SHALL hold every card of the page.

Before such a picture the code SHALL scroll to the last card, and again while new cards keep appearing, so a page that builds its lower cards only on scroll builds them all. Then it SHALL go back to the top and record the step picture of the whole page. For every card that picture does not hold (a page that scrolls inside a frame of its own is only as high as the window), the code SHALL scroll to the card and record one more step picture, named `<step name>-part-<N>`; a card that an earlier extra picture already holds whole gets no picture of its own. At most 12 extra pictures are recorded per step.

The scrolling SHALL pick nothing and click nothing. A failure of the scrolling SHALL NOT fail the download: the first picture is recorded in any case, and the failure is logged.

#### Scenario: A long page
- **WHEN** the reports page holds six cards in three rows and the page itself is as long as its cards
- **THEN** the code scrolls to the last card, goes back to the top, and one step picture holds all six cards

#### Scenario: A page that builds cards on scroll
- **WHEN** the page shows four cards and two more appear after the code scrolls to the fourth
- **THEN** the code scrolls again to the new last card, and the step picture holds six cards

#### Scenario: A page that scrolls inside a frame
- **WHEN** the picture of the whole page holds the first two cards only, and the four other cards stand two by two below them
- **THEN** two extra pictures are recorded, `…-part-1` and `…-part-2`, and together with the first picture they hold all six cards

#### Scenario: The scrolling fails
- **WHEN** the code cannot scroll to the last card
- **THEN** the step picture is still recorded, a warning is logged, and the download goes on

### Requirement: Every list of choices of a reports page gets a step picture with its options showing
The reports page of a fund site has lists of choices that narrow the documents: a dropdown, a picker, or a group of choices in a filter panel. On every login, for each such list, the browser runner SHALL record one step evidence item taken while the options of that list show on the page. The item SHALL be a normal step evidence item: the same parts (screenshot, HTML, snapshot, record), the same storage, the same retention, and the same place in the session's evidence gallery. The name of the step SHALL hold the word "options" and the name of the list, so the item is told apart from the other steps.

The lists, per site:

- Altshuler Shaham: the year list, once for each tab the download opens.
- Harel: the section list, the period list and the year list.
- Migdal: the report type list; the product list, once for each report type the download searches (the site loads another product list for each report type); the year list, once, the first time it shows.
- Phoenix: the three groups of the filter panel (section, type, year), with the older years showing when the panel hides them behind a "show more years" link. One item MAY hold all three groups.
- Menora Mivtachim: the report type list, the sector list and the year list.
- Meitav: the year list.

A list that a site adds to its reports page later SHALL get an item too, when the download code is changed to use that list.

To take the picture the runner SHALL NOT pick an option, and SHALL NOT start a search. After the picture, every list SHALL hold the value it held before, and the page SHALL show the same documents as before. The runner SHALL close a list it opened only for the picture.

Taking the picture SHALL never fail the download and SHALL never change which documents are downloaded. When the options of a list cannot be shown (the list is missing, it does not open, the capture fails), the runner SHALL log the list and the reason, and the download SHALL go on.

This requirement covers the six fund sites. It does not cover the tax authority site, and it does not cover a list of a login screen.

#### Scenario: Harel login
- **WHEN** a Harel download reaches the reports page
- **THEN** the session's evidence holds three more items, one for the section list, one for the period list and one for the year list, and each screenshot shows every option of its list

#### Scenario: Migdal product list per report type
- **WHEN** a Migdal download searches two report types
- **THEN** the evidence holds one item for the report type list, one item for the product list of each of the two report types, and one item for the year list

#### Scenario: Altshuler Shaham year list when the year is already chosen
- **WHEN** an Altshuler Shaham tab opens with the tax year already chosen in the year list
- **THEN** the year list is opened, the item is recorded with every year showing, the list is closed with no choice made, and the download of that tab goes on

#### Scenario: Phoenix filter panel
- **WHEN** a Phoenix download reaches the reports list, the three groups show their choices, and the year group shows three years and the link "הצגת שנים נוספות"
- **THEN** the link is clicked, the item is recorded with the options of all three groups and the older years showing, no option is picked, and the list of reports is the same as before

#### Scenario: A Phoenix filter group that shows no choice
- **WHEN** a Phoenix download reaches the reports list and one group of the panel shows its title and no choice
- **THEN** that group is opened by a click on its title, the item is recorded, and no option is picked

#### Scenario: A list does not open
- **WHEN** the year list of a Menora Mivtachim login does not open within the wait
- **THEN** the reason is logged, no item is recorded for that list, and the download goes on as it does today

#### Scenario: The value of a list after the picture
- **WHEN** the section list of Harel holds "הכל" before its picture is taken
- **THEN** it holds "הכל" after the picture, and no search ran in between

### Requirement: A list the browser draws outside the page is shown inside the page for its picture
Some sites use a list that the browser itself draws when it is opened (seen: the three lists of Harel, the three lists of Migdal). A screenshot of the page never shows such a list open. For such a list the runner SHALL show its options inside the page for the moment of the picture: every option of the list, in the order of the list, as one open list in the place of the closed one. The runner SHALL then record the step evidence item, and SHALL put the list back exactly as it was: closed, with the same value, and with no trace of the change in the page.

The picture SHALL show the real options of the real list as the page holds them. The runner SHALL NOT draw the options itself, and SHALL NOT take them from another source.

A list with more options than fit in the picture SHALL show its first 40 options, and the record of the step SHALL be recorded as usual: the HTML part of the item holds every option.

#### Scenario: The section list of Harel
- **WHEN** the section list of Harel holds seven options
- **THEN** the screenshot of its item shows the seven options as an open list in the place of the closed list, and after the picture the list is closed again with the value it held

#### Scenario: A list inside a frame
- **WHEN** the list sits in a frame inside the page, as the three lists of Harel do
- **THEN** its options are shown inside that frame, and the full-page screenshot of the item shows them

#### Scenario: Putting the list back fails
- **WHEN** the list cannot be put back as it was
- **THEN** the reason is logged and the download goes on: a list whose options still show takes a choice the same way as a closed one
