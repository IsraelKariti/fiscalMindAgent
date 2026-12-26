## MODIFIED Requirements

### Requirement: Migdal fetch offers pension and study-fund annual documents in one login
The platform SHALL register a fetch provider with id `migdal` and site name "מגדל" that offers three document types: `pension_annual`, `study_fund_annual` and a managers insurance type. A required-document row SHALL count as the Migdal managers insurance document when its name mentions Migdal (מגדל / Migdal, any case) and managers insurance or a savings policy (ביטוח מנהלים or פוליס). It SHALL count as the Migdal pension document when its name mentions Migdal (מגדל / מקפת / Migdal, any case) and a pension or provident fund (פנסיה, גמל or מקפת), and names neither a study fund nor managers insurance; it SHALL count as the Migdal study-fund document when its name mentions Migdal and קרן השתלמות / השתלמות. The fetch SHALL be offerable when at least one of the three kinds has a pending row. The client's consent is to the fetch itself, not per document type: one login SHALL always search everything the site holds for the tax year, whatever the checklist holds, and the agent's prompt block for Migdal SHALL say so (the document-keys field is ignored for Migdal).

#### Scenario: Pending Migdal pension makes the fetch offerable
- **WHEN** a client with a resolvable national id and a WhatsApp number has a pending required document named "אישור יתרה בקופת גמל / קרן פנסיה ליום 31.12.2025 — מגדל מקפת"
- **THEN** the Migdal provider is available, the agent's prompt carries a Migdal block listing the pension type as pending, and the agent may offer the fetch instead of asking for an upload

#### Scenario: Only the study fund is on the list
- **WHEN** the client has a pending Migdal study-fund row and no Migdal pension row, and agrees to the fetch
- **THEN** the session's document set is still every kind, and the site's pension annual documents for the year are downloaded as well

#### Scenario: Pending Migdal managers insurance makes the fetch offerable
- **WHEN** a client with a resolvable national id has one pending Migdal item, named "אישור להצהרת הון — ביטוח מנהלים / פוליסת חיסכון ליום 31.12.2025 — מגדל"
- **THEN** the Migdal provider is available, and the agent's prompt carries a Migdal block listing the managers insurance type as pending

#### Scenario: Non-Migdal documents are untouched
- **WHEN** the only pending study-fund row names Harel
- **THEN** the Migdal provider is not available and no Migdal block is added to the prompt

## REMOVED Requirements

### Requirement: Migdal documents are taken per report type and product with the site's own filters
**Reason**: The requirement names two fixed searches by their labels ("דוח שנתי מקוצר" with "פנסיה", then with "השתלמות") and forbids every other report type. A document under another product is never found: every life insurance product was never searched. The owner decided (2026-12-26) to keep the one report type and to search every product except health.
**Migration**: The requirement "Migdal documents are taken for the short annual report, with every product except health" replaces it. The year rule and the title check move there unchanged. The report type stays "דוח שנתי מקוצר"; the report types "אישור מס" and "הצהרת הון" stay not searched.

## ADDED Requirements

### Requirement: Migdal documents are taken for the short annual report, with every product except health
After login the platform SHALL open the reports page "הדוחות והאישורים שלי". The page has a report type dropdown, a product dropdown that reloads for each report type, and a year dropdown. Seen on the site (2026-11-24), the report types: "אישור על ניכוי מס במקור", "דוח עזר ל161", "דוח פירוט זכויות פנסיה", "אישור מס", "הצהרת הון", "דוח שנתי", "דוח שנתי מקוצר", "דוח רבעוני", "דוח פירוט בגין חוב", "דוח ערכי פדיון", "דוח פירוט הפקדות ותשלומים", "פירוט הפקדות לפי סיווג תשלומים". The products seen: "כל המוצרים", "פנסיה", "בריאות", "השתלמות", and for some report types the names of the account's own products.

The owner decided (2026-12-26) that the download searches one report type, picked by its exact label: "דוח שנתי מקוצר". The platform SHALL NOT search any other report type. So the full report "דוח שנתי", the quarterly report "דוח רבעוני", "הצהרת הון" and "אישור מס" are never selected. A dropdown with no "דוח שנתי מקוצר" option SHALL fail the download with a clear error, as today. A dropdown with no "הצהרת הון" option or no "אישור מס" option SHALL NOT fail the download and needs no log line: these types are not looked for.

For the report type it searches, the platform SHALL run one search for every product the product dropdown offers, except the placeholder, the "all products" choice, and a product that names health or dental insurance (it holds "בריאות" or "שיניים"). It SHALL NOT pick a product because its name holds a given word: a product with a new name SHALL be searched. The product list differs from client to client, so a product nobody mapped (managers insurance, a provident fund) arrives this way. When the product dropdown offers no product to search, no search runs and the download SHALL fail with a clear error.

The product label SHALL only give the first guess of what the rows of a search are: `study_fund_annual` when it holds "השתלמות", `pension_annual` when it holds "פנסיה" or "מקפת". The rows of any other product have no first guess, and what each file is, is decided from the file, as the shared requirement "What a downloaded file is, is decided from the file when its place does not say" states.

The year SHALL be picked as follows. When the tax year is an option of the year dropdown, that option SHALL be selected. When it is not an option and the dropdown offers "כל השנים", "כל השנים" SHALL be selected. When the dropdown offers neither, or the report type shows no year dropdown, the search SHALL end with nothing. A missing year SHALL never fail the fetch and SHALL never cause another year's document to be downloaded.

A search answered with "לא מצאנו נתונים לתצוגה" SHALL append nothing. Otherwise the rows the list shows SHALL be downloaded, subject to the title check, which is the same for every search: only a row whose on-site title carries the tax year as a four-digit number SHALL be taken, wherever in the title the year stands; a title where those four digits are part of a longer number does not carry the year; every other row SHALL be skipped and logged. Every row that passes the title check SHALL give its own file: the platform SHALL NOT drop a row because another row carries the same title, in the same search or in another search of the login (owner, 2026-12-26). When two rows give the same file, the second one is dropped after the download as a copy, by its content, as the requirement "Migdal keeps only the files that hold the capital declaration certificate" states. A list with a single result (the site then shows no results count) SHALL be read like any other list.

On every login the platform SHALL log every label of the report type dropdown, and every label of the product dropdown of the report type it searches, with the products it left out and the reason.

A search that fails SHALL fail the download, as before this change. When the login worked and no search delivered a document, the session SHALL end with the "no documents on the site" outcome.

#### Scenario: Full and short pension reports for 2024
- **WHEN** the tax year is 2024, the "דוח שנתי מקוצר" / "פנסיה" search lists "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2024", and the site also holds "דוח שנתי לעמית- מקפת אישית - לשנת 2024" under the report type "דוח שנתי"
- **THEN** the short report is downloaded and tagged `pension_annual`, it attaches to the client's Migdal pension row, and the full report is not downloaded

#### Scenario: One report type of the twelve
- **WHEN** the report type dropdown offers the twelve types seen on the site
- **THEN** "דוח שנתי מקוצר" is searched, and no other type is selected: not "הצהרת הון", not "אישור מס", not "דוח שנתי"

#### Scenario: A dropdown without the two types that are not searched
- **WHEN** the report type dropdown offers "דוח שנתי" and "דוח שנתי מקוצר" and neither "הצהרת הון" nor "אישור מס"
- **THEN** "דוח שנתי מקוצר" is searched and the download does not fail

#### Scenario: A dropdown without the short report
- **WHEN** the report type dropdown offers "דוח שנתי", "הצהרת הון" and "אישור מס" and no "דוח שנתי מקוצר"
- **THEN** the download fails with an error that names the labels the dropdown offers, and nothing is searched

#### Scenario: Two pension funds
- **WHEN** the tax year is 2025 and the "דוח שנתי מקוצר" / "פנסיה" search lists "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2025" and "דוח שנתי מקוצר לעמית -מקפת משלימה - לשנת 2025"
- **THEN** both reports are downloaded and tagged `pension_annual`

#### Scenario: Two rows with the same title
- **WHEN** the tax year is 2024 and a search lists two rows with the same title, which carries "2024"
- **THEN** both rows are downloaded, two files in all

#### Scenario: A product with a new name
- **WHEN** the product dropdown for "דוח שנתי מקוצר" offers "כל המוצרים", "פנסיה", "בריאות" and "ביטוח חיים"
- **THEN** "דוח שנתי מקוצר" is searched with "פנסיה" and with "ביטוח חיים", what each file of "ביטוח חיים" is, is decided from the file, and "בריאות" and "כל המוצרים" are never searched

#### Scenario: Study fund not held
- **WHEN** the product dropdown for "דוח שנתי מקוצר" offers "פנסיה" and "בריאות" but not "השתלמות"
- **THEN** nothing is delivered for the study fund and the pension document is still delivered

#### Scenario: A document that is not of a year
- **WHEN** the "דוח שנתי מקוצר" / "פנסיה" search lists a document whose title carries no year
- **THEN** the row is skipped and logged

#### Scenario: Year the site does not list
- **WHEN** the tax year is 2016, the year dropdown offers "כל השנים" and 2019 to 2026, and the "דוח שנתי מקוצר" / "פנסיה" search with "כל השנים" lists "דוח שנתי מקוצר לעמית -מקפת אישית - לשנת 2016"
- **THEN** the search is run with "כל השנים", that document is downloaded and tagged `pension_annual`, and the fetch does not fail

#### Scenario: All-years list holds other years
- **WHEN** the tax year is 2016 and a search run with "כל השנים" lists reports titled "לשנת 2020", "לשנת 2017" and "לשנת 2016"
- **THEN** only the report titled "לשנת 2016" is downloaded and the others are skipped

#### Scenario: The digits are part of a longer number
- **WHEN** the tax year is 2016 and a listed title holds "120165" and no other number
- **THEN** that row is skipped

#### Scenario: Single result
- **WHEN** a search finds exactly one report and the page shows "תהליך הפקת האישור הסתיים בהצלחה" with one row and no results count
- **THEN** that row is read and downloaded like a row of a longer list

#### Scenario: A search fails
- **WHEN** the search of "דוח שנתי מקוצר" / "פנסיה" delivered a file, and the search of "דוח שנתי מקוצר" / "השתלמות" fails with a site error
- **THEN** the download fails, as before this change

#### Scenario: No documents in any search
- **WHEN** the login worked and every search answered "לא מצאנו נתונים לתצוגה", or held no row for the tax year
- **THEN** the session ends with the "no documents on the site" outcome and the client receives the canned Migdal no-documents message, and the agent is told not to retry blindly

### Requirement: Migdal keeps only the files that hold the capital declaration certificate
Migdal is a site that keeps only capital declaration files, as the shared requirement "A site that keeps only capital declaration files drops every other downloaded file" states (owner, 2026-12-26). Every file of a Migdal download SHALL pass that rule first, before its product is read, before it is stored, and before its list item is chosen.

What the rule does with the files seen on the site:

- The short report of a pension fund holds the words on its last page, and SHALL be kept. A client with two pension funds gets both files.
- The short report of any other product (a study fund, a life insurance product) was never run through the rule. It SHALL be kept when it holds the words and dropped when it does not, like any other file.

#### Scenario: Two pension funds
- **WHEN** a Migdal download brings the short reports of "מקפת אישית" and "מקפת משלימה", and both hold the words
- **THEN** both files are kept

#### Scenario: A short report with no capital declaration paragraph
- **WHEN** the search of "דוח שנתי מקוצר" with a life insurance product brings a file whose text does not hold the words
- **THEN** the file is dropped with the reason "words not found" and is not stored
