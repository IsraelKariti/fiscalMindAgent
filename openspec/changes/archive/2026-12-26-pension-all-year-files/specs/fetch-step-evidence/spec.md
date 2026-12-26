## MODIFIED Requirements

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

## ADDED Requirements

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
