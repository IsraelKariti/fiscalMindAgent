## MODIFIED Requirements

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

### Requirement: Phoenix documents are selected by sector and report name across every page
After login the platform SHALL open the personal area's reports list ("דוחות ומסמכים" → "דוחות") and SHALL walk every page using the list's page-bar controls only, never the site's sector, type or year filters. The walk SHALL NOT stop after the first page because of the way the page bar marks the current page: the site marks it with bold text inside the page button, and the walk SHALL read the current page from that mark. From every row it SHALL read the report name and the תחום (sector) column. A row SHALL be taken for `pension_annual` when its sector contains "פנסיה", and for `study_fund_annual` when its sector contains "השתלמות", in both cases only when the report name contains the tax year as a four-digit string, does not contain "רבעון", and is not the name of a detailed report. A report name is the name of a detailed report when it holds the word "מפורט" or the word "מלא" as a whole word (seen on the site: "דוח מפורט לשנת <year>", "דוח שנתי מלא <year>"); such a row SHALL be skipped and SHALL never be downloaded. A name worded in any other way SHALL NOT be dropped by this check.

A row whose sector contains "פנסיה" SHALL be taken only when its report name is also the name of a short annual report: the name holds the word "מקוצר" and does not open with the words "אישור מס" (seen on the site: "דוח מקוצר לשנת <year>"). The stand-alone tax certificate rows of that sector ("אישור מס פנסיה לשנת <year>", "אישור מס ביטוח חיים מקוצר לשנת <year>") and a row of that sector with any other wording SHALL be skipped, logged with their names, and never downloaded. This check SHALL NOT apply to a row whose sector contains "השתלמות".

The row's date column SHALL NOT be used for the year decision. Every taken row SHALL be downloaded, including rows with identical names (a client may hold several policies with the same report name). Every kind SHALL always be taken (the session's document set is every kind).

#### Scenario: Study fund and pension for 2024
- **WHEN** the tax year is 2024 and the list holds "דוח שנתי מלא 2024" and "דוח שנתי מקוצר ואישור מס 2024" under גמל והשתלמות plus "דוח מפורט לשנת 2024" and "דוח מקוצר לשנת 2024" under חיים/פנסיה
- **THEN** "דוח שנתי מקוצר ואישור מס 2024" is downloaded and tagged `study_fund_annual`, "דוח מקוצר לשנת 2024" is downloaded and tagged `pension_annual`, and the two detailed reports are not downloaded

#### Scenario: Quarterly reports are skipped
- **WHEN** the tax year is 2023 and the חיים/פנסיה sector lists "דוח מפורט לשנת 2023", "דוח מקוצר לשנת 2023", "אישור מס ביטוח חיים מקוצר לשנת 2023" and "דוח רבעון ראשון לשנת 2023"
- **THEN** only "דוח מקוצר לשנת 2023" is downloaded, and the detailed report, the tax certificate row and the quarterly report are not

#### Scenario: A pension fund and managers insurance in one sector
- **WHEN** the tax year is 2025 and the חיים/פנסיה sector lists "אישור מס פנסיה לשנת 2025", "אישור מס ביטוח חיים מקוצר לשנת 2025", "דוח מפורט לשנת 2025" twice and "דוח מקוצר לשנת 2025" twice
- **THEN** the two rows "דוח מקוצר לשנת 2025" are downloaded, two files in all, and the other four rows are not downloaded

#### Scenario: Only the detailed report exists for one sector
- **WHEN** the tax year is 2024, the חיים/פנסיה sector lists only "דוח מפורט לשנת 2024" for the year, and the גמל והשתלמות sector lists "דוח שנתי מקוצר ואישור מס 2024"
- **THEN** the study-fund report is delivered, nothing is delivered for the pension, and the session does not fail

#### Scenario: Year comes from the name, not the date
- **WHEN** a row is dated 15.03.2025 and named "דוח שנתי מקוצר ואישור מס 2024" and the tax year is 2024
- **THEN** the row is taken; a row dated 31.12.2024 whose name says 2023 is not

#### Scenario: Matching rows on later pages
- **WHEN** the matching rows sit on page 3 of 9
- **THEN** the walk reaches them by pressing the page bar's next control until the current page is the last page shown, and they are downloaded

#### Scenario: A list of 11 pages with the pension rows after page 1
- **WHEN** the page bar shows the pages 1 to 11, marks the current page with bold text and with no border, and the rows of the חיים/פנסיה sector for the tax year sit on page 4
- **THEN** the walk reads all 11 pages, and the short report rows of page 4 are downloaded

#### Scenario: No matching row anywhere
- **WHEN** the login worked, every page was walked, and no row of either kind matched the tax year, or every row that carried the year was a detailed report, a quarterly report, or a pension sector row that is not a short report
- **THEN** the session ends with the "no documents on the site" outcome and the client receives the canned Phoenix no-documents message, and the agent is told not to retry blindly

### Requirement: The product of a Phoenix file in the shared sector is read from the file
The Phoenix reports list shows study funds (קרן השתלמות) and provident funds (קופת גמל, קופת גמל להשקעה) under one sector, "גמל והשתלמות", and a row names no product. For every file downloaded from that sector, the platform SHALL decide the product from the content of the file, before it chooses the list item of the file and before it writes the confirmation to the client. The platform SHALL NOT decide the product from the sector alone.

Code SHALL decide the product first, with no model call. It reads the text of the file and takes the title of the tax certificate: the words that follow "אישור מס עבור" on that line. A title that holds "השתלמות" SHALL decide a study fund. A title that holds "גמל" and not "השתלמות" SHALL decide a provident fund. Words outside that title SHALL NOT decide the product: the company name "הפניקס פנסיה וגמל" and the words "קופת הגמל" appear in a study fund file too. The same file SHALL always give the same answer.

Code SHALL give no answer when the file has no readable text, when it holds no such title, when the title names neither product, or when two such titles in the file name different products. Only then the platform SHALL read the product with a file classification call.

The product SHALL be decided for each file on its own: the site shows no account number per row, so two files of that sector are never assumed to be one account.

Files downloaded from a sector that contains "פנסיה" SHALL NOT be read by this title rule. Their product is read as the requirement "The product of a Phoenix file of the pension sector is read from the file" states.

#### Scenario: A study fund and a provident fund under the same report name
- **WHEN** the download brings two files from the "גמל והשתלמות" sector, both named "דוח שנתי מקוצר ואישור מס 2025", the first holds the title "אישור מס עבור קרן השתלמות" and the second holds the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** the first file is handled as the Phoenix study fund kind and the second as the Phoenix pension / provident kind, and no model call is made for this decision

#### Scenario: The word גמל outside the title
- **WHEN** a file holds the title "אישור מס עבור קרן השתלמות", the company name "הפניקס פנסיה וגמל בע"מ" and the words "קופת הגמל"
- **THEN** the file is handled as the study fund kind

#### Scenario: Two study funds
- **WHEN** the download brings two files from the "גמל והשתלמות" sector and both hold the title "אישור מס עבור קרן השתלמות"
- **THEN** both files are handled as the study fund kind, as before this change

#### Scenario: Only a provident fund
- **WHEN** the download brings one file from the "גמל והשתלמות" sector and it holds the title "אישור מס עבור קופת גמל"
- **THEN** the file is handled as the pension / provident kind and nothing is handled as a study fund

#### Scenario: A file with no title line
- **WHEN** a file of the "גמל והשתלמות" sector holds readable text and no line with "אישור מס עבור"
- **THEN** the product of that file is read with a file classification call, and the answer of that call decides the kind

#### Scenario: A file with no readable text
- **WHEN** a file of the "גמל והשתלמות" sector is a scanned image with no text, or its text cannot be read
- **THEN** the product of that file is read with a file classification call

#### Scenario: Two titles that disagree
- **WHEN** one file holds the title "אישור מס עבור קרן השתלמות" and also the title "אישור מס עבור קופת גמל להשקעה"
- **THEN** code gives no answer for that file, and its product is read with a file classification call

#### Scenario: A file of the pension sector
- **WHEN** a file comes from the "חיים/פנסיה" sector
- **THEN** the title rule of the "גמל והשתלמות" sector is not applied to it, and its product is read by the rule of the pension sector

## ADDED Requirements

### Requirement: The product of a Phoenix file of the pension sector is read from the file
The Phoenix reports list shows three products under one sector, "חיים/פנסיה": a pension fund, managers insurance (a life insurance policy with savings), and life insurance with no savings. A row names no product, and two products can list a row with the same name ("דוח מקוצר לשנת <year>"). For every file downloaded from a sector that contains "פנסיה", the platform SHALL decide the product from the content of the file, before it chooses the list item of the file and before it writes the confirmation to the client.

Code SHALL decide the product first, with no model call, from the text of the file. Every line SHALL be tested as it was read, with its words in the opposite order, and with its letters in the opposite order: the files of this sector come with the words of every line in the opposite order. The decision, in this order:

- A file that holds the words "ללא מרכיב חיסכון", or that holds the title "אישור מס על תשלום פרמיה" and not the title "אישור מס להצהרת הון", SHALL be decided as life insurance with no savings.
- A file that holds a line naming the insurance company ("שם חברת הביטוח") and the paragraph title "אישור מס להצהרת הון", and no line naming a pension fund, SHALL be decided as managers insurance.
- A file that holds a line naming a pension fund ("שם קרן הפנסיה") or the annual report title of a pension fund ("דוח שנתי לעמית בקרן הפנסיה"), and no line naming an insurance company, SHALL be decided as a pension fund.

Code SHALL give no answer when the file has no readable text, when it holds none of these marks, or when it holds the marks of a pension fund and of an insurance company together. Only then the platform SHALL read the product with a file classification call: an answer that names the managers insurance type SHALL decide managers insurance, and an answer that names the pension and provident fund type SHALL decide a pension fund. When that call gives no such answer, or fails, the file SHALL be handled as a pension fund, as before this change. The download SHALL NOT fail because of this read.

The product SHALL be decided for each file on its own. The same file SHALL always give the same answer from code.

This read SHALL run only for a client of an agent type whose document list has a managers insurance type (today: the capital declaration agent). For a client of any other agent type (today: the annual report agent), every file of the sector SHALL be handled as a pension fund file, as before this change, and no file SHALL be left out.

#### Scenario: A client of the annual report agent
- **WHEN** a Phoenix download for a client of the annual report agent brings a pension fund file and a managers insurance file from the "חיים/פנסיה" sector
- **THEN** both files are handled as the pension / provident kind, as before this change

#### Scenario: A pension fund and managers insurance under the same report name
- **WHEN** the download brings two files from the "חיים/פנסיה" sector, both named "דוח מקוצר לשנת 2025", the first holds the line "שם קרן הפנסיה: הפניקס פנסיה מקיפה" and the second holds the line "שם חברת הביטוח: הפניקס חברה לביטוח בע"מ" and the title "אישור מס להצהרת הון"
- **THEN** the first file is handled as a pension fund and the second as managers insurance, and no model call is made for this decision

#### Scenario: The words of every line come in the opposite order
- **WHEN** the text of a pension fund file holds the line "מקיפה פנסיה הפניקס :הפנסיה קרן שם"
- **THEN** the file is decided as a pension fund

#### Scenario: Life insurance with no savings
- **WHEN** a file of the sector holds the title "דו"ח שנתי למבוטח בביטוח חיים/אבדן כושר עבודה (ללא מרכיב חיסכון)"
- **THEN** the file is decided as life insurance with no savings

#### Scenario: A file with no mark
- **WHEN** a file of the sector holds readable text and none of the marks
- **THEN** the product of that file is read with a file classification call, and the answer of that call decides the product

#### Scenario: Marks of two products in one file
- **WHEN** one file holds a line naming a pension fund and a line naming an insurance company
- **THEN** code gives no answer for that file, and its product is read with a file classification call

#### Scenario: Neither read gives an answer
- **WHEN** a file of the sector is a scanned image with no text, and the file classification call names no type
- **THEN** the file is handled as a pension fund, as before this change, and the delivery goes on

### Requirement: A Phoenix managers insurance file is filed under the managers insurance item
A file of a Phoenix download that was decided to be managers insurance SHALL be attached to the client's live Phoenix managers insurance item, and never to a pension fund item or a provident fund item. When the list holds several live Phoenix managers insurance items, the file SHALL go to the item the platform chooses for a kind with several items, as it does for the other kinds.

When the client has no Phoenix managers insurance item in any status other than retired or not needed, code SHALL create the item without any planner proposal or client words, as it does for a study fund that was not on the list: the client's catalog row of the managers insurance type is settled as needed when it is still open or marked as not needed, otherwise a new item is added under it. The item's name SHALL be the catalog name of the type for the tax year with "— הפניקס" appended.

The texts to the client and to the accountant SHALL name the product as managers insurance ("ביטוח המנהלים"), not as a pension. When an item was created, the WhatsApp confirmation SHALL say that this document was also found at הפניקס and added to the list.

#### Scenario: A pension fund item and a managers insurance item
- **WHEN** the client's list holds a pending Phoenix pension fund item and a pending Phoenix managers insurance item, and the download brings one pension fund file and one managers insurance file
- **THEN** the pension fund file is attached to the pension fund item, the managers insurance file is attached to the managers insurance item, and each item gets its file check

#### Scenario: Managers insurance that was not on the list
- **WHEN** the client's list holds a pending Phoenix pension fund item and no managers insurance item at all, and the download brings a pension fund file and a managers insurance file
- **THEN** a managers insurance item named with "— הפניקס" is created with the file attached, the pension fund item gets only the pension fund file, and the confirmation says that managers insurance was also found at הפניקס and added to the list

#### Scenario: Only managers insurance at Phoenix
- **WHEN** the client's only Phoenix item is a pending managers insurance item, and the download brings one managers insurance file
- **THEN** the file is attached to that item, no pension fund item is created, and the confirmation names managers insurance

### Requirement: A Phoenix life insurance file with no savings is left out
A file of a Phoenix download that code decided to be life insurance with no savings is not a document of a capital declaration. The platform SHALL NOT attach it to any item, SHALL NOT create an item for it, and SHALL NOT count it in the texts to the client and to the accountant. The other files of the download SHALL be delivered as usual. When every file of a download was left out this way, the session SHALL end with the existing "no documents on the site" outcome.

#### Scenario: A pension fund and a risk policy
- **WHEN** the download brings a pension fund file and a file decided as life insurance with no savings
- **THEN** the pension fund file is attached to the pension fund item, the other file is attached to no item, and the confirmation counts one document

#### Scenario: Only a risk policy
- **WHEN** the only file of the download is decided as life insurance with no savings
- **THEN** no item changes, and the session ends with the "no documents on the site" outcome

### Requirement: The trace shows the product read of a Phoenix pension sector file
The trace step that shows the product read of a Phoenix download SHALL also list every file of the "חיים/פנסיה" sector: the file name, the product that was decided (pension fund, managers insurance, life insurance with no savings), whether code or a file classification call decided it, the line of the file that decided it, and what happened to the file (attached to which item, or left out). The step SHALL hold no personal detail of the client: of a deciding line, only the words that name the product are kept.

#### Scenario: Two files of the pension sector
- **WHEN** a download brings a pension fund file and a managers insurance file from the "חיים/פנסיה" sector
- **THEN** the trace step lists both files, each with its product, with "decided by code", and with the item it was attached to

#### Scenario: A file that was left out
- **WHEN** a file is decided as life insurance with no savings
- **THEN** the trace step lists the file with that product and says it was left out
