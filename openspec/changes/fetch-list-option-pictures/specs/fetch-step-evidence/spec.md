## ADDED Requirements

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
