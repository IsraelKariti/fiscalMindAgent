# phoenix-fetch Specification

## Purpose

Governs the Phoenix (הפניקס) document-fetch provider: how the platform logs in to the Phoenix personal area on the client's behalf, which of the client's documents it takes for a tax year, and what the client and accountant receive.

## Requirements

### Requirement: Phoenix fetch offers pension and study-fund annual documents in one login
The platform SHALL register a fetch provider with id `phoenix` and site name "הפניקס" that offers three document types: `pension_annual`, `study_fund_annual` and a managers insurance type. A required-document row SHALL count as the Phoenix managers insurance document when its name mentions Phoenix (הפניקס / פניקס / Phoenix, any case) and managers insurance or a savings policy (ביטוח מנהלים or פוליס). It SHALL count as the Phoenix pension document when its name mentions Phoenix and a pension or provident fund (פנסיה or גמל), and names neither a study fund nor managers insurance; it SHALL count as the Phoenix study-fund document when its name mentions Phoenix and קרן השתלמות / השתלמות. The fetch SHALL be offerable when at least one of the three kinds has a pending row. Unlike Altshuler Shaham, the client's consent is to the fetch itself, not per document type: one login SHALL always take every kind for the tax year, whatever the checklist holds, and the agent's prompt block for Phoenix SHALL say so (no per-document choice; the document-keys field is ignored for Phoenix).

#### Scenario: Pending Phoenix study fund makes the fetch offerable
- **WHEN** a client with a resolvable national id and a WhatsApp number has a pending required document named "אישור יתרת קרן השתלמות ליום 31.12.2025 — הפניקס"
- **THEN** the Phoenix provider is available, the agent's prompt carries a Phoenix block listing the study-fund type as pending, and the agent may offer the fetch instead of asking for an upload

#### Scenario: Pending Phoenix managers insurance makes the fetch offerable
- **WHEN** a client with a resolvable national id and a WhatsApp number has one pending Phoenix item, named "אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — הפניקס"
- **THEN** the Phoenix provider is available, the agent's prompt carries a Phoenix block listing the managers insurance type as pending, and the agent may offer the fetch instead of asking for an upload

#### Scenario: Both Phoenix documents pending
- **WHEN** the client has pending Phoenix pension and study-fund rows and agrees to the fetch
- **THEN** one login session fetches both types and both checklist rows are satisfied by the delivered files

#### Scenario: Only the pension is on the list
- **WHEN** the client has a pending Phoenix pension row and no Phoenix study-fund row, and agrees to the fetch
- **THEN** the session's document set is still every kind, and the site's study-fund annual documents for the year are downloaded as well

#### Scenario: Non-Phoenix documents are untouched
- **WHEN** the only pending study-fund row names Harel
- **THEN** the Phoenix provider is not available and no Phoenix block is added to the prompt

### Requirement: Phoenix login uses the client's national id and WhatsApp number with an SMS code
The Phoenix login SHALL be performed with the client's national id (identity type ת.ז) and the client's WhatsApp number in local 05X form, and SHALL request the one-time code by SMS to that number. The provider's code channel SHALL be reported as SMS, so the agent tells the client to look for an SMS. When the site rejects the code and still shows the code screen, the platform SHALL treat it as a rejected code and let the client send a new one; when the personal area does not load within the wait, the login SHALL fail with the canned login-failed message.

The Phoenix login SHALL run through the outbound proxy configured for the `phoenix` provider (an Israeli ISP address, see `fetch-egress-proxy`), because the Phoenix login script is not served to the platform's own Azure address. When no proxy is configured for Phoenix, the session SHALL still be attempted directly, and its evidence SHALL show the direct route, so a login that fails because the login form never appeared can be read as an egress problem rather than a selector problem.

#### Scenario: Code is sent by SMS
- **WHEN** the worker starts a Phoenix login for a client who agreed
- **THEN** the site sends the code by SMS to the client's WhatsApp number and the client receives the canned "the code was just sent by SMS from הפניקס" message

#### Scenario: Wrong code can be retried
- **WHEN** the client forwards a wrong code and the site keeps the code screen up
- **THEN** the client receives the canned rejected-code message and may send another code within the session's wait

#### Scenario: Login form appears through the proxy
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` points at a working Israeli ISP proxy and the worker starts a Phoenix login from production
- **THEN** the login page loads its form script, the ID field appears, the credentials are typed and the SMS code is requested, all through the proxy's single exit address

#### Scenario: No proxy configured in production
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` is not set and the worker starts a Phoenix login from production
- **THEN** the login fails with the canned login-failed message as before, and the session's evidence summary shows the route as direct, with the login-failed step recording the 404 of the login script in its network log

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

### Requirement: A fetched kind with no Phoenix row creates its own checklist row
When the delivery of a Phoenix session holds files of a kind for which the client has no Phoenix row of that kind (pension: catalog type "pension or provident fund"; study fund: catalog type "study fund") in any status other than retired or not needed, code SHALL create that row without any planner proposal or client words: the client's catalog row of that type is settled as needed when it is still open or marked as not needed, otherwise a new item is added under it. The row's name SHALL be the catalog name of the type for the tax year with "— הפניקס" appended (for example "אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס"). All fetched files of that kind SHALL be attached to the row, the row marked received, and the files verified like any fetched document. The row's evidence SHALL name the fetch session, the provider and the first attached file; the documents tab SHALL show that the row was created from a document the platform fetched from הפניקס; the audit trail SHALL record the creation. When the client already has a Phoenix row of that kind, the files SHALL be attached to it as today and no row is created.

The WhatsApp confirmation SHALL add, after the fetched-what sentence, one sentence per created kind telling the client that this document was also found at הפניקס and added to the list. The follow-up reply after verification SHALL report it like any received document.

#### Scenario: Study fund found that was not on the list
- **WHEN** the client has a pending Phoenix pension row, no study-fund item at all (the study-fund catalog row is still open), and the fetch downloads two study-fund documents and one pension document for the year
- **THEN** the pension document is attached to the pension row; the study-fund catalog row is settled as needed with the name "אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס", both study-fund files are attached to it and it is marked received; the confirmation says the study fund was also found at הפניקס and added to the list; the documents tab shows the row was created from a fetched document

#### Scenario: Study fund settled as not needed from the questionnaire
- **WHEN** the client answered the questionnaire that they have no study fund, and the Phoenix fetch finds study-fund documents for the year
- **THEN** the study-fund row is settled as needed with the Phoenix name and the files attached, as in the first scenario

#### Scenario: Study fund of another company already on the list
- **WHEN** the list already holds the pending item "קרן השתלמות — אלטשולר שחם" and the Phoenix fetch finds study-fund documents
- **THEN** a new item "אישור יתרת קרן השתלמות ליום 31.12.2024 — הפניקס" is added next to it with the files attached; the Altshuler item is untouched

#### Scenario: Phoenix row already exists
- **WHEN** the list holds a pending Phoenix study-fund row and the fetch finds study-fund documents
- **THEN** the files are attached to that row and no row is created

#### Scenario: Nothing extra found
- **WHEN** the fetch finds only the kind that is on the list
- **THEN** no row is created and the confirmation carries no "also found" sentence

### Requirement: Phoenix downloads carry the on-site report name
Each downloaded file SHALL be the PDF the site itself serves for that row, with its on-site report name kept as the document title. The file label stored with the document SHALL be the report name followed by "הפניקס" and the tax year. The WhatsApp confirmation and the email SHALL name the products fetched and list the report names when more than one file was fetched.

The product words SHALL follow the product decided for each file, not the sector alone: "קרן ההשתלמות" for a study fund file, "קופת הגמל" for a file of the "גמל והשתלמות" sector that was read as a provident fund, and "הפנסיה" for a file of a pension sector. The sentence that tells the client a document was also found at הפניקס and added to the list SHALL use the same words.

#### Scenario: Two study-fund files delivered
- **WHEN** the client holds two study funds at Phoenix and two rows named "דוח שנתי מקוצר ואישור מס 2024" are delivered for the study fund
- **THEN** both files are labelled "דוח שנתי מקוצר ואישור מס 2024 — הפניקס 2024", the WhatsApp line says the study-fund documents were fetched from הפניקס, and the email lists both names

#### Scenario: A study fund file and a provident fund file delivered
- **WHEN** the download brings one study fund file and one file read as a provident fund, both from the "גמל והשתלמות" sector
- **THEN** the WhatsApp confirmation says that 2 annual reports of "קרן ההשתלמות וקופת הגמל" were fetched from הפניקס, and it does not say that 2 study fund reports were fetched

#### Scenario: Only a provident fund file delivered
- **WHEN** the download brings only a file read as a provident fund
- **THEN** the WhatsApp confirmation, the email subject and the email body name "קופת הגמל" and do not name a study fund

#### Scenario: A file whose product could not be read
- **WHEN** neither read gives a product for a file of the "גמל והשתלמות" sector
- **THEN** the client texts name it as a study fund, as before this change

### Requirement: Phoenix shows as built on the site-access screen
The admin site-access screen SHALL show the Phoenix pension and Phoenix study-fund cards as built once the provider is registered, with no catalog change.

#### Scenario: Built badge
- **WHEN** an admin opens the site-access screen after the change
- **THEN** the הפניקס card under pension and the הפניקס card under study funds both carry the built badge

### Requirement: A Phoenix provident fund file is filed under the provident fund item
A file that the read decided is a provident fund SHALL follow every rule of the Phoenix pension / provident kind: it is attached to a live Phoenix pension or provident fund item of the client when the list has one; otherwise an item of the catalog type "קופת גמל / פנסיה" is created or settled as needed with "— הפניקס" in its name, as for any fetched kind the list lacks. The platform SHALL NOT attach the file to a study fund item, and SHALL NOT create or settle a study fund item for a download that brought no study fund file. The file is then checked against the requirements of its own item, so a provident fund file is opened and checked even when a study fund file of the same download passed its check.

When code decided the product from the title, the title SHALL also name the list item: the live Phoenix item of the file's kind whose name holds the product words of the title (for example "קופת גמל להשקעה"). The title names an item only when exactly one such item exists. When no item or several items hold these words, the title names no item, and the file is attached by the rule that holds without it.

#### Scenario: The list holds a study fund item and a provident fund item
- **WHEN** the client has a pending Phoenix study fund item and a pending item "אישור מס להצהרת הון — קופת גמל להשקעה בהפניקס ליום 31.12.2025", and the download brings one study fund file and one provident fund file
- **THEN** the study fund file is attached to the study fund item, the provident fund file is attached to the קופת גמל להשקעה item, both items are marked received, and each file is checked for its own item

#### Scenario: The list also holds a Phoenix pension fund item
- **WHEN** the client has a pending Phoenix pension fund item and a pending Phoenix קופת גמל להשקעה item, and a downloaded file holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the file is attached to the קופת גמל להשקעה item, and the pension fund item gets no file from this download

#### Scenario: Two items hold the words of the title
- **WHEN** the client has two live Phoenix items whose names both hold "קופת גמל להשקעה", and a downloaded file holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the title names no item, and the file is attached by the rule that holds without it

#### Scenario: The follow-up does not ask for the provident fund report again
- **WHEN** a study fund file and a provident fund file of one download are each attached to their own item and both pass their checks
- **THEN** the planner sees both items as approved, and its reply does not ask the client to send the קופת גמל להשקעה report

#### Scenario: The list holds no Phoenix provident fund item
- **WHEN** the client has no live Phoenix pension or provident fund item, and the download brings a provident fund file from the "גמל והשתלמות" sector
- **THEN** an item of the type "קופת גמל / פנסיה" named with "— הפניקס" is created or settled as needed, the file is attached to it, and the confirmation tells the client it was found at הפניקס and added to the list

#### Scenario: The client said they have no study fund
- **WHEN** the client's study fund item is marked not needed, and the download brings only a provident fund file from the "גמל והשתלמות" sector
- **THEN** the study fund item stays not needed

### Requirement: Phoenix keeps only the files that hold the capital declaration certificate
Phoenix is a site that keeps only capital declaration files, as the shared requirement "A site that keeps only capital declaration files drops every other downloaded file" states (owner, 2026-12-26). Every file of a Phoenix download SHALL pass that rule first, before its product is read, before it is stored, and before its list item is chosen.

The download itself SHALL still take only the rows of the tax year (owner, 2026-12-26): the report name holds the tax year as a four-digit string, as the selection requirement states. A row of another year SHALL NOT be downloaded, so no file of another year reaches this rule.

What the rule does with the files seen on the site:

- A short report of a pension fund, of managers insurance, of a study fund, of a provident fund and of an investment provident fund holds the words, and SHALL be kept.
- A report of life insurance with no savings does not hold the words, and SHALL be dropped. It is never stored.
- A file of a sector that is no savings product (seen on the site: "ביטוח כללי") does not hold the words, and SHALL be dropped. No model reads it.
- The one-page file of the row "אישור מס פנסיה לשנת <year>" holds the words, and SHALL be kept next to the short report of the same fund. The two files have different bytes, so neither is a copy of the other, and the pension fund item gets both.

What every kept file is, SHALL then be decided from the text of the file, whatever its sector is, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states.

#### Scenario: A pension fund, managers insurance and a risk policy
- **WHEN** a Phoenix download brings three files from the "חיים/פנסיה" sector: a pension fund short report, a managers insurance short report and a report of life insurance with no savings
- **THEN** the first two files are kept and each goes to its own item, and the third file is dropped and is not stored

#### Scenario: A car insurance file
- **WHEN** a Phoenix download brings a file from the "ביטוח כללי" sector whose text does not hold the words
- **THEN** the file is dropped with the reason "words not found", and no model reads it

#### Scenario: The words come with the words of the line reversed
- **WHEN** the text of a "חיים/פנסיה" file gives the line as "הון: להצהרת מס אישור"
- **THEN** the file is kept

#### Scenario: The short report and the one-page tax certificate
- **WHEN** a Phoenix download brings "דוח מקוצר לשנת 2025" and "אישור מס פנסיה לשנת 2025" of the same pension fund, and both hold the words
- **THEN** both files are kept and both are attached to the pension fund item

#### Scenario: A row of another year
- **WHEN** the tax year is 2025 and the list holds "דוח מקוצר לשנת 2024"
- **THEN** that row is not downloaded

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
