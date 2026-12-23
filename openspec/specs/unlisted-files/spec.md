# unlisted-files Specification

## Purpose
How the capital-declaration agent treats a received file that belongs to no item already agreed with the client: the file stays unattached, the agent asks the client about it, and a list item is created only on the client's own quoted words — after which the waiting file is attached to the new item and verified in the same turn. One exception: a self-evident file (a report of a known institution in the client's or spouse's name, read with high confidence) creates its own item without a question.

## Requirements

### Requirement: The file check matches a file only to items agreed with the client
The file classifier SHALL be offered as match candidates only the list items a file can satisfy: items that were agreed with the client as needed, in any state of collection (waiting, claimed, received, approved). Items that are still an open question, items settled as not needed, and items that were replaced SHALL NOT be offered, and a match to one of them SHALL be dropped by `validate_classification` like any id the classifier was not shown. The classifier SHALL still name the file's document type from the closed list of types, and the file's paper from the closed list of papers (the `document-papers` capability), whether or not any item was matched. The classifier's instructions SHALL state that an item names a specific institution, account or asset, and that a file of another bank, fund, insurer, company or asset is not a match for it, even when the document type is the same; and that an item of a type with papers stands for one paper, and a file of another paper of the same asset is not a match for it.

#### Scenario: Type never discussed
- **WHEN** the client sends a pension fund report and the pension item of the list is still an open question
- **THEN** the file's analysis names the type "pension" and says it matches no document, and the pension item stays an open question

#### Scenario: Another fund of a type already settled
- **WHEN** the list holds an approved item "study fund certificate — Altshuler Shaham" and the client sends a study fund certificate of Harel
- **THEN** the file's analysis says it matches no document

#### Scenario: A resend for an agreed item
- **WHEN** the list holds an approved item for Bank Leumi and the client sends another Bank Leumi balance confirmation
- **THEN** the file may be matched to the Bank Leumi item, as before

#### Scenario: Item settled as not needed
- **WHEN** the client said they have no vehicle, the vehicle item is settled as not needed, and the client later sends a vehicle licence
- **THEN** the file's analysis says it matches no document

#### Scenario: Another paper of the same property
- **WHEN** the list holds the items "חוזה רכישה — דינוביץ 47" and "נספח תשלומים — דינוביץ 47" and the client sends a land registry extract of that property
- **THEN** the file's analysis names the type `real_estate` and the paper `tabu_extract`, and says it matches no document

### Requirement: Code compares the company of the file with the company of the item
For list items of a document type that is always issued by a financial institution (bank balance, securities portfolio, pension or provident fund, study fund, life-insurance savings, mortgage balance), the file classifier SHALL report the name of the company that issued the file as printed on it, and code SHALL compare companies before a file is tied to such an item. Code SHALL hold a table of known banks, investment houses and insurers, each with its Hebrew and English name forms, and SHALL identify the company of the file from the reported issuer and the company of the item from the item's name. `validate_classification` SHALL keep a match to such an item when both companies are identified and are the same company, and also when the file's company is identified but the item names no company the table knows (an item named after a person or a product only, such as "קרן השתלמות ניב") — the file's document type already had to equal the item's type for the match to reach this check. When the companies differ, or when the file's company cannot be identified, the match SHALL be dropped and the file SHALL end as matching no document. The gate SHALL report this as the check `issuer_matches_item`, with the file's issuer as the observed value and the item's company (or that it is not identified) as the expected value; on a drop the note SHALL say whether the companies differ or that the file's company could not be identified; a match kept because the item names no company SHALL be reported as passed with the expected value "not identified" and no note, so the step detail still shows that the comparison was one-sided; the check SHALL be absent when no item was matched or the matched item's type is not institution-bound. The planner SHALL see, in the file's analysis line, the reported issuer and, when a match was dropped by this check, that it was dropped and why.

The same comparison SHALL guard every tie the planner proposes between a file and an institution-bound item (a file paired with an existing item, and a file named for a new item): a tie between two identified, different companies SHALL always be refused; a tie where the file's company cannot be identified SHALL be accepted only when the proposal carries evidence — a stored inbound message of the client and a verbatim quote from it; a tie where the file's company is identified but the item names no company SHALL be accepted when the file's analysed document type equals the item's type, and also when the item is a mortgage balance item and the file's analysed document type is bank balance (a bank account report may show the mortgage of the account; whether this one does is decided by the file check, see `document-extraction`, "A mortgage balance may be read from a bank account report"), and refused otherwise. Items of other document types are not affected by this requirement.

#### Scenario: Different companies
- **WHEN** the classifier matches a file whose issuer is "Harel Pension & Gemel" to the item "אישור להצהרת הון — קרן השתלמות באלטשולר שחם"
- **THEN** the match is dropped, the file ends as matching no document, and `issuer_matches_item` is reported failed with observed "Harel", expected "Altshuler Shaham" and a note that the companies differ

#### Scenario: Same company in two name forms
- **WHEN** the file's issuer is "Bank Leumi le-Israel B.M." and the item is "אישור יתרות בנק לאומי ליום 31.12.2025"
- **THEN** the match is kept and `issuer_matches_item` is reported passed

#### Scenario: Company not in the table
- **WHEN** the file's issuer is a small provident fund that the table does not hold
- **THEN** the match is dropped, the note says the file's company could not be identified, and the planner's next reply asks the client about the file

#### Scenario: Item names no company
- **WHEN** the classifier matches a Harel study fund report to the item "אישור יתרת קרן השתלמות ליום 31.12.2025 — קרן השתלמות ניב", which names a person and no company
- **THEN** the match is kept, `issuer_matches_item` is reported passed with observed "Harel", expected "not identified" and no note, and the file's analysis carries no dropped-match reason

#### Scenario: Item names no company and the types differ
- **WHEN** the classifier matches a Harel pension report to the item "קרן השתלמות ניב", which names no company
- **THEN** the match is dropped by the type check as before, and `issuer_matches_item` is absent

#### Scenario: Type that is not institution-bound
- **WHEN** the classifier matches a vehicle licence to the vehicle item
- **THEN** the company check does not run and `issuer_matches_item` is absent

#### Scenario: Planner pairs a file of another company
- **WHEN** the planner pairs the Harel file with the Altshuler Shaham item, with or without a client quote
- **THEN** the pair is refused, the file stays unattached and the item is not marked received because of it

#### Scenario: Planner pairs a file of an unidentified company on the client's words
- **WHEN** the file's company is not in the table, the client wrote "הקובץ ששלחתי הוא מהקופה שלי בגמל הנדסאים", and the planner pairs the file with that item quoting these words
- **THEN** the pair is accepted

#### Scenario: Planner pairs a file of an unidentified company without a quote
- **WHEN** the same pair carries no evidence
- **THEN** the pair is refused and the file stays unattached

#### Scenario: Planner pairs a file with an item that names no company
- **WHEN** the planner pairs a Harel study fund file (analysed type "study fund") with the item "קרן השתלמות ניב", without a client quote
- **THEN** the pair is accepted, the file is attached and the item is marked received

#### Scenario: Planner pairs a file of another type with an item that names no company
- **WHEN** the planner pairs a Harel pension file (analysed type "pension") with the item "קרן השתלמות ניב"
- **THEN** the pair is refused because the types differ, and the file stays unattached

#### Scenario: Bank report tied to a mortgage item that names no bank
- **WHEN** the planner pairs a file whose analysed type is bank balance and whose issuer is Discount bank with a mortgage item that names no bank
- **THEN** the pair is accepted, the file check runs for the mortgage item, and the item is not refused because the types differ

#### Scenario: Bank report tied to a mortgage item of another bank
- **WHEN** the planner pairs a bank balance file whose issuer is Discount bank with a mortgage item that names Mizrahi Tefahot
- **THEN** the pair is refused because the companies differ, as for every other tie

#### Scenario: Bank report tied to another item that names no company
- **WHEN** the planner pairs a bank balance file with a securities portfolio item that names no company
- **THEN** the pair is refused because the types differ, as before this change

### Requirement: An item that names no company is split per company when files are tied to it
When the planner's cycle ties one or more files to a list item of an institution-bound type (bank balance, securities portfolio, pension or provident fund, study fund, life-insurance savings, mortgage balance) that names no company the institutions table knows, and the company printed on a tied file is recognised as exactly one company of that table, code SHALL give every such file an item that names its company: the item itself SHALL be renamed to its name followed by " — " and the Hebrew table name of the first recognised company (in the order the files are tied), and for every further recognised company one sibling item SHALL be created with the same type, the same description and the same name pattern, in pending status. Each file SHALL be tied to the item of its company; files of the same company share one item. A tied file whose company is not recognised SHALL stay on the original item (renamed or not) and SHALL NOT create an item.

For an item of an employer-bound type (study fund, pension or provident fund), code SHALL then divide the files of each resulting item by employer in the same way: when a tied file reports a cleaned employer (requirement "The file check reports the accounts and policies a file shows") and the item's name does not already contain that employer text, the item SHALL be renamed to its name followed by " — " and the first such employer (in the order the files are tied), and every further different employer SHALL get one sibling item with the same type, the same description and the same name pattern, in pending status; files of one employer share one item, and each file SHALL be tied to the item of its employer. A tied file that reports no employer SHALL stay on the item it was tied to and SHALL NOT create an item. This employer step SHALL run whether or not the company step renamed the item, so an item that already names a company (such as "אישור יתרת קרן השתלמות ליום 31.12.2025 — ניב — מיטב") is divided by employer too; an item that already names an employer keeps a file of that employer and SHALL get a sibling for a file of another employer. Two files SHALL count as the same employer when their cleaned employer texts are equal ignoring case and repeated spaces. The company step SHALL NOT be applied to items of a type that is not institution-bound, and the employer step SHALL NOT be applied to items of a type that is not employer-bound.

The renames and the sibling inserts SHALL happen atomically, before the cycle decides which items are collected, so that each resulting item is collected on its own file and verified against that file alone.

The created items are not planner proposals: they SHALL carry, as their evidence, the id of the file that created them, the issuer printed on it and, for an employer sibling, the cleaned employer, and they SHALL NOT need a client quote. The rule SHALL NOT add an item of a type or for a person the client did not agree to: it only divides an item the client already has among the companies and employers of the files received for it. The names of the renamed and created items SHALL be built from the item's existing name, the institutions table and the cleaned employer only; the model's free text about the file (its description, its summary, the issuer as the model wrote it) SHALL NOT be used. An item of a type that is not institution-bound, and a tie to an item created in the same cycle on the client's words, SHALL NOT be affected. After the company step every resulting item names a company, so a later file of another company matches none of them and is handled as an unmatched file (the agent asks the client); a later file of the same company but another employer matches a company item of that type, and the employer step gives it its own sibling without a question to the client.

The `apply_collections` step SHALL record the split: the renamed item with its old and new name, and every created item with its name, the file that created it and, for an employer sibling, the employer. The audit trail SHALL record the created items like other item creations, with the file-based evidence and whether the company or the employer created them.

#### Scenario: Three companies for one item
- **WHEN** the planner ties three children of one PDF, from Harel, Clal and Migdal, to the item "ביטוח מנהלים ניב", which names no company
- **THEN** the item is renamed "ביטוח מנהלים ניב — הראל" with the Harel file, the items "ביטוח מנהלים ניב — כלל" and "ביטוח מנהלים ניב — מגדל" are created with the Clal and Migdal files, all three are collected and each is verified against its own file

#### Scenario: Several files of one company
- **WHEN** the planner ties three Meitav study fund reports, whose employers are "פרייסמנס בע"מ", "גילת רשתות לווין בע"מ" and "ראנדקום בע"מ", and one Mor report with no printed employer, to the item "קרן השתלמות ניב"
- **THEN** the item is renamed "קרן השתלמות ניב — מיטב — פרייסמנס בע"מ" and holds the first Meitav file, the items "קרן השתלמות ניב — מיטב — גילת רשתות לווין בע"מ" and "קרן השתלמות ניב — מיטב — ראנדקום בע"מ" are created for the other two Meitav files, the item "קרן השתלמות ניב — מור" is created for the Mor file, and each of the four is collected and verified against its own file

#### Scenario: Item that already names the company
- **WHEN** the planner ties the same three Meitav reports to the item "אישור יתרת קרן השתלמות ליום 31.12.2025 — ניב — מיטב"
- **THEN** the company step changes nothing, and the employer step renames the item "אישור יתרת קרן השתלמות ליום 31.12.2025 — ניב — מיטב — פרייסמנס בע"מ" and creates the two sibling items for the other employers

#### Scenario: Files of one company and no employer
- **WHEN** the planner ties two Meitav reports that print no employer to the item "קרן השתלמות ניב"
- **THEN** the item is renamed "קרן השתלמות ניב — מיטב" and holds both files, and no item is created

#### Scenario: One file of one company
- **WHEN** the planner ties one Harel file with no printed employer to the item "קרן השתלמות ניב"
- **THEN** the item is renamed "קרן השתלמות ניב — הראל", no item is created, and the file is attached to it

#### Scenario: One file with an employer
- **WHEN** the planner ties one Harel study fund report whose employer is "אלביט מערכות בע"מ" to the item "קרן השתלמות ניב"
- **THEN** the item is renamed "קרן השתלמות ניב — הראל — אלביט מערכות בע"מ", no item is created, and the file is attached to it

#### Scenario: Employer on a type that is not employer-bound
- **WHEN** the planner ties two Clal executive-insurance files that each print a different employer to the item "ביטוח מנהלים ניב"
- **THEN** the item is renamed "ביטוח מנהלים ניב — כלל" and holds both files, and no employer is added to any name

#### Scenario: A file of an unrecognised company
- **WHEN** the planner ties, on the client's quoted words, a file whose company is not in the institutions table to the item "קרן השתלמות ניב", and no other file is tied to that item
- **THEN** the item keeps its name, no item is created, and the file is attached to it

#### Scenario: Item that names a company
- **WHEN** the planner ties a Meitav report whose employer is "פרייסמנס בע"מ" to the item "קרן השתלמות ניב — מיטב — פרייסמנס בע"מ"
- **THEN** nothing is renamed or created

#### Scenario: A later file of another company
- **WHEN** after the split the client sends a Phoenix executive-insurance file in a new message
- **THEN** the classifier matches it to none of the company-named items, the file ends unmatched, and the agent asks the client about it as today

#### Scenario: A later file of the same company and a new employer
- **WHEN** after the split the client sends a fourth Meitav study fund report whose employer is "טבע בע"מ", and the classifier matches it to "קרן השתלמות ניב — מיטב — פרייסמנס בע"מ"
- **THEN** the match is kept (same company), and the tie creates the item "קרן השתלמות ניב — מיטב — טבע בע"מ" for the file without asking the client

#### Scenario: Trace and audit
- **WHEN** the split of "קרן השתלמות ניב" into the three Meitav items and the Mor item happens
- **THEN** the `apply_collections` step detail lists the rename (old name, new name) and the three created items with their names, the files that created them and, for the two Meitav siblings, their employers; each created item is audited with the file id, the printed issuer and, for the Meitav siblings, the employer as evidence, and the audit row says whether the company or the employer created it

### Requirement: A list item is created only on the client's quoted words
Every planner proposal that makes a list item needed — settling an open question as needed, or adding an item to a type that is already settled — SHALL carry evidence: the id of a stored inbound message of this client and a quote that appears verbatim in that message's text. The decision gate SHALL reject a proposal without evidence, with a message id that is not a stored inbound message of the client, or with a quote that is not found in that message, and the rejection SHALL be reported through the `business_rules` check of `validate_message`. Text from a received file, from a file name, from the online questionnaire or from the agent's own messages SHALL NOT be accepted as evidence. The accepted evidence SHALL be stored with the created items and shown in the step's detail. Items created by the office's own processing of the online questionnaire and items the accountant adds by hand are not planner proposals and are not affected. Three exceptions exist, all decided by code: the per-company and per-employer split of an item (requirement "An item that names no company is split per company when files are tied to it"), which divides an item the client already agreed to and carries the creating file as its evidence; a self-evident file in the client's or spouse's name (requirement "A self-evident file creates its item without a client quote"), which the planner cites instead of a quote and which the gate accepts only from the code-built pool; and a document the platform itself fetched from the client's own login at an external site (openspec `phoenix-fetch`, requirement "A fetched kind with no Phoenix row creates its own checklist row"), which creates the row of its kind at delivery time with the fetch session and file as its evidence.

#### Scenario: File alone
- **WHEN** the client's only new message carried a Harel certificate with no text whose holder name is hidden, and the planner proposes to add a Harel item
- **THEN** the gate rejects the answer because the proposal has no valid evidence, and no item is created

#### Scenario: Client confirms in words
- **WHEN** the client writes "כן, יש לי גם קרן השתלמות בהראל" and the planner adds a Harel item quoting these words with that message's id
- **THEN** the gate accepts the answer and the item is created with the quote stored on it

#### Scenario: Words arrive together with the file
- **WHEN** the client sends the Harel certificate and, in the same turn, the text "מצרף גם את הקרן בהראל ששכחתי להזכיר"
- **THEN** the planner may add the Harel item in that turn, quoting that text

#### Scenario: Quote taken from the file's analysis
- **WHEN** the planner's evidence quote appears in the file's content analysis but in no inbound message text
- **THEN** the gate rejects the answer

#### Scenario: Interview answer
- **WHEN** the client answers the agent's question "how many bank accounts did you have?" with "שניים, לאומי ודיסקונט" and the planner settles the bank item as needed with two items, quoting this answer
- **THEN** the gate accepts the answer, as the interview worked before, now with the quote stored

#### Scenario: File alone splits an agreed item
- **WHEN** the client's only new message carried Harel and Clal executive-insurance files with no text, both tied to the agreed item "ביטוח מנהלים ניב"
- **THEN** no planner proposal is needed: code renames the item for Harel and creates the Clal item with the Clal file as its evidence

#### Scenario: Files alone split an agreed fund by employer
- **WHEN** the client's only new message carried three Meitav study fund reports of three employers with no text, all tied to the agreed item "קרן השתלמות ניב — מיטב"
- **THEN** no planner proposal is needed: code renames the item for the first employer and creates two items for the other employers, each with its file and employer as evidence

#### Scenario: File alone in the client's name
- **WHEN** the client's only new message carried a Phoenix study fund report in his own name, confidence high, and the planner settles the study fund row as needed citing that file
- **THEN** the gate accepts the answer and the item is created with the file as its evidence

#### Scenario: Document the platform fetched itself
- **WHEN** a Phoenix fetch session delivers study-fund documents for a client whose list holds no Phoenix study-fund row
- **THEN** no planner proposal is needed: code creates the Phoenix study-fund row at delivery with the session and file as its evidence

### Requirement: The file check reports the accounts and policies a file shows
For a file whose document type is always issued by a financial institution (bank balance, securities portfolio, pension or provident fund, study fund, life-insurance savings, mortgage balance), the file classifier SHALL report the list of accounts, funds or policies that the file shows. For each one it SHALL report the product as printed on the file, the holder's name as printed or that no name is readable (absent or hidden), and the account or policy number as printed or that none is printed. The classifier SHALL report only what is printed on the file: it SHALL NOT take a holder's name, a number or a count from the file name, from the list of required documents or from a guess. A file of another document type, and a file where no account or policy can be told apart, SHALL report an empty list. The list SHALL hold at most 20 entries; when the file shows more, the analysis SHALL say that the list is partial.

For a file of an employer-bound document type (study fund, pension or provident fund — funds that are opened per employer), the classifier SHALL also report the employer of the fund as printed on the file (the "שם המעסיק" line of a fund report), or that no employer is printed, or that the file shows accounts of two or more different employers (then no employer is reported). The employer SHALL be taken from the file only, never from the file name, the list of required documents or a guess. Code SHALL clean the reported employer before any use: invisible and control characters removed, whitespace collapsed, the platform's name separator (" — ") replaced by a plain dash, at most 60 characters, and at least one letter; an employer that fails this cleaning SHALL count as not printed. For a file of any other document type the employer SHALL be absent.

The planner SHALL see, on the file's analysis line, how many accounts or policies the file shows and, for each, the product, the holder's name (or that it is hidden) and only the last 4 characters of the number (the full number stays in the stored analysis), and, for an employer-bound type, the cleaned employer when one was reported. These texts come from the file, so they SHALL be cleaned like every other text taken from a file before they enter the planner's input, and a quarantined file SHALL show none of them. The list and the employer SHALL NOT change any verdict of `validate_classification`, SHALL NOT tie a file to an item, and SHALL NOT be accepted as evidence for creating a list item. An analysis stored before this requirement existed has no list and no employer; it SHALL keep working and SHALL be shown to the planner without them.

#### Scenario: Two policies with two holders
- **WHEN** a Clal report shows one managers-insurance policy in the name "תמיר ניב" and one in the name "מיכל ניב"
- **THEN** the file's analysis lists two policies, each with its product, holder name and policy number, and the planner's file line says that the file shows 2 policies and names both holders

#### Scenario: Holder name hidden
- **WHEN** a Yelin Lapidot study fund report shows two accounts and the member's name and id are blacked out
- **THEN** the analysis lists two accounts whose holder is marked as hidden, and the planner's file line says so

#### Scenario: File of another type
- **WHEN** the file is a vehicle licence
- **THEN** the analysis reports an empty list and the planner's file line shows no account list

#### Scenario: Name taken from the list instead of the file
- **WHEN** the file prints no holder name and the required-documents list holds an item named "ביטוח מנהלים ניב"
- **THEN** the analysis marks the holder as hidden, not as "ניב"

#### Scenario: Quarantined file
- **WHEN** the file is judged to hold instruction-like text addressed at an AI
- **THEN** the planner sees the quarantine warning only, with no account list

#### Scenario: Analysis stored before the list existed
- **WHEN** the planner cycle runs for a client whose files were analysed before this requirement
- **THEN** the file lines are shown as before, without an account list, and the cycle does not fail

#### Scenario: The list is not evidence
- **WHEN** the planner proposes a new item and its evidence quote appears only in a file's account list
- **THEN** the gate rejects the answer, as for any quote taken from a file's analysis

#### Scenario: Study fund report with an employer
- **WHEN** a Meitav study fund report prints "שם המעסיק: פרייסמנס בע"מ" on its first page and its tax certificate lists three account numbers
- **THEN** the analysis reports the employer "פרייסמנס בע"מ" next to the accounts list, and the planner's file line shows "employer: פרייסמנס בע"מ"

#### Scenario: Report of several employers
- **WHEN** a pension report shows two funds, each with a different employer
- **THEN** the analysis reports no employer

#### Scenario: Employer on a file of another type
- **WHEN** a bank balance certificate mentions the client's employer in a salary line
- **THEN** the analysis reports no employer and the planner's file line shows none

#### Scenario: Employer text that fails cleaning
- **WHEN** the reported employer is longer than 60 characters, or holds only digits and symbols
- **THEN** it counts as not printed: it is not shown to the planner and is not used in any name

### Requirement: The agent asks the client about a file that belongs to no agreed item
When a received file is readable, is not quarantined, matches no document, is not self-evident (requirement "A file in the client's name proves its own list item"), and its content looks relevant to the declaration (an account, fund, policy, asset or liability of the client), the planner's instructions SHALL require the reply to mention the file, to state what was read from it — the company, the kind of document, how many accounts or policies it shows and whose name is on each — and to ask the client to confirm that this is correct and belongs in the declaration. The instructions SHALL forbid asking the client for a fact that the file's analysis already shows (for example "how many policies are there?" or "in whose name is each one?" when the analysis lists them). An open question SHALL be allowed only for a fact the analysis does not show, and the reply SHALL then say that this fact is missing from the file (for example that the holder's name is hidden) and ask only for it. When several such files arrived, the reply SHALL group them into one statement (by company and holder) and end with one confirmation request, instead of one question per file. The instructions SHALL forbid changing the list because of a file that is not self-evident. The file SHALL stay unattached and SHALL keep appearing among the unmatched files of the documents tab until an item is created for it. The confirmation request counts toward the reply's limit of questions. A file that is plainly not a declaration document (for example a cover letter) SHALL NOT trigger the question.

For a self-evident file the instructions SHALL require the opposite: the planner adds the item citing the file, sends no question about it, and the cycle is a `collect` decision; when self-evident and other unmatched files arrive in one turn, the self-evident ones are added in that cycle and the question about the others is written in the follow-up reply after verification.

The client's answer to such a confirmation request is the client's own words: a short confirmation ("כן, נכון") in a stored inbound message SHALL be valid evidence for the items the agent then creates, under the unchanged rule that an item is created only on the client's quoted words.

#### Scenario: Asking about the Harel file
- **WHEN** the planner cycle runs after a Harel certificate whose holder name is hidden arrived with no text and matched no document
- **THEN** the reply mentions that a Harel study fund certificate was received, says the holder's name is hidden, asks whose fund it is, no list item is created, and the file is attached to nothing

#### Scenario: Client says it is not theirs
- **WHEN** the client answers that the file was sent by mistake
- **THEN** no item is created, the file stays unattached, and the agent does not ask about it again

#### Scenario: Stating what was found instead of asking
- **WHEN** three insurance files from Harel, Clal and Migdal matched no document, and each analysis lists two policies, one in the name "תמיר ניב" and one in the name "דנה כהן", a person not on file
- **THEN** the reply says that it sees two policies in each of Harel, Clal and Migdal, one in the client's name and one in the name דנה כהן, and asks whether this is correct and belongs in the declaration — and it does not ask how many policies there are or in whose name they are

#### Scenario: A fact the file does not show
- **WHEN** a Yelin Lapidot study fund file matched no document and its analysis lists two accounts with the holder hidden
- **THEN** the reply says that it sees two study fund accounts in Yelin Lapidot, that the holder's name is hidden in the file, and asks only whose accounts they are

#### Scenario: Many files in one turn
- **WHEN** eleven files of one turn matched no document and none is self-evident
- **THEN** the reply holds one grouped statement of what was found and ends with one confirmation request, not eleven questions

#### Scenario: Short confirmation creates the items
- **WHEN** the client answers the confirmation request with "כן, הכול נכון" and the planner creates the Harel, Clal and Migdal items quoting these words with that message's id and naming the waiting files
- **THEN** the gate accepts the answer, the items are created, and the waiting files are attached and verified in that cycle

#### Scenario: Self-evident and unclear files in one turn
- **WHEN** one turn carried a Phoenix study fund report in the client's name and a Yelin Lapidot report with the holder hidden
- **THEN** the cycle adds the Phoenix item citing its file and collects it with no message, and the follow-up reply after verification reports the Phoenix result and asks whose the Yelin Lapidot accounts are

### Requirement: A file in the client's name proves its own list item
A received file SHALL count as self-evident when code can verify all of the following from the stored analysis and the client's record, without any model judgement at decision time: the file's document type is institution-bound (bank balance, securities portfolio, pension or provident fund, study fund, life-insurance savings, mortgage balance); the analysis is complete, readable and not quarantined, and the file is not a split original; the file is attached to no item and matches no document; the classifier's confidence is high; the issuing company printed on the file is recognised as exactly one company of the institutions table; the file lists at least one account, fund or policy; and every listed holder name is printed (none hidden) and names the client or the spouse on file by first and last name (sharing at least two name tokens with that person's name on file, in any order; a surname alone is not enough). When a holder is close to both, the closer name wins and the client wins a tie. A file where any of these fails SHALL NOT count as self-evident and SHALL be handled as an unmatched file under the existing requirements (the agent states what it found and asks the client).

The planner's analysis line of a self-evident file SHALL say so, in words that name the matched person ("in the client's name" / "in the spouse's name") and that the file may be added without asking. A file that is not self-evident SHALL carry no such marker. The marker is code's own text, never file text.

#### Scenario: Study fund report in the client's name
- **WHEN** the client "שי מלמוד" sends a Phoenix study fund annual report that lists one account, holder "מלמוד שי", employer "אלעד מערכות תוכנה", confidence high, and the study fund row was settled as not needed from the questionnaire
- **THEN** the file counts as self-evident and its analysis line says it is in the client's name and may be added without asking

#### Scenario: Holder hidden
- **WHEN** a Yelin Lapidot study fund report lists two accounts whose holder is blacked out
- **THEN** the file is not self-evident, its line carries no marker, and the agent asks whose accounts they are as today

#### Scenario: Holder is a third person
- **WHEN** a Clal report lists one policy in the name "דנה כהן", and neither the client nor the spouse on file is named Cohen
- **THEN** the file is not self-evident and the agent asks about it as today

#### Scenario: Same surname only
- **WHEN** the client is "ישראל ישראלי", no spouse is on file, and a Harel report lists one policy in the name "רונית ישראלי"
- **THEN** the file is not self-evident (a surname alone does not name the client) and the agent asks about it as today

#### Scenario: Spouse on file
- **WHEN** the spouse on file is "מיכל ניב" and a Harel pension report lists one fund in the name "ניב מיכל"
- **THEN** the file counts as self-evident in the spouse's name

#### Scenario: Company not recognised
- **WHEN** a study fund report of a small fund that the institutions table does not hold is in the client's name
- **THEN** the file is not self-evident and the agent asks about it as today

#### Scenario: Type that is not institution-bound
- **WHEN** the client sends a vehicle licence in his name for a vehicle not on the list
- **THEN** the file is not self-evident and the agent asks about it as today

#### Scenario: Confidence not high
- **WHEN** the classifier read a bank balance in the client's name with medium confidence
- **THEN** the file is not self-evident

### Requirement: A self-evident file creates its item without a client quote
A planner proposal that settles the catalog row of the file's type as needed, or that adds an item under an already-settled row of that type, MAY cite a self-evident file instead of a client quote. The decision gate SHALL accept the citation only when the cited file is in the code-built pool of self-evident files of this client and its document type equals the type of the row being settled or anchored; it SHALL reject, through the `business_rules` check of `validate_message`, a citation of a file outside the pool, of another type, or that is given together with a quote-less proposal of any other kind. A quote, when given, SHALL win over the citation. One cited file SHALL create at most one item; a proposal that names several instances on one cited file SHALL be rejected.

Code SHALL build the created item's name: the planner's name, with the Hebrew table name of the file's company appended when the name does not already contain it and, for an employer-bound type with a printed employer, the cleaned employer appended when the name does not already contain it — the same pattern the per-company split uses. The model's free text about the file SHALL NOT be used for the name.

The cited file SHALL be attached to the new item in the same cycle and the item marked received, under the conditions of requirement "A waiting file is attached to the new item in the same cycle", whether or not the planner also listed the file among the item's files. The item SHALL then go through the same verification, withheld reply and single follow-up reply as any item collected in a cycle. A cycle whose only list change is such an item SHALL be a `collect` decision with no message.

The evidence stored on the created item SHALL name the file, the issuer as printed, the matched holder names and the matched person (client or spouse), and the cleaned employer when one was printed. The documents tab SHALL show that the item was created from a file in the client's name, and the audit trail SHALL record the creation with this evidence. A row settled as needed this way SHALL carry the same evidence.

#### Scenario: Phoenix study fund added without a question
- **WHEN** the planner cycle runs after the Phoenix report of the first scenario arrived with no text, and the planner settles the study fund row as needed citing that file with one instance "אישור יתרת קרן השתלמות ליום 31.12.2025 — הפניקס"
- **THEN** the gate accepts the answer, the item is created with the name "אישור יתרת קרן השתלמות ליום 31.12.2025 — הפניקס — אלעד מערכות תוכנה", the file is attached and the item marked received in that cycle, no question is sent, and the follow-up reply reports the verification result

#### Scenario: Added under a settled row
- **WHEN** the list already holds the approved item "קרן השתלמות — אלטשולר שחם" and a self-evident Harel study fund report arrives
- **THEN** the planner adds a Harel item citing the file, the gate accepts it, and the file is attached and verified in that cycle

#### Scenario: Cited file is not self-evident
- **WHEN** the planner cites, instead of a quote, a file whose holder is hidden
- **THEN** the gate rejects the answer with a note that the file does not prove the item, and the retry text tells the planner to ask the client

#### Scenario: Cited file of another type
- **WHEN** the planner settles the pension row as needed citing a self-evident study fund file
- **THEN** the gate rejects the answer

#### Scenario: Two instances on one file
- **WHEN** the planner settles the study fund row as needed with two instances citing one self-evident file
- **THEN** the gate rejects the answer

#### Scenario: Name without the company
- **WHEN** the planner names the new item "קרן השתלמות" for a self-evident Phoenix file with no printed employer
- **THEN** the item is created as "קרן השתלמות — הפניקס"

#### Scenario: Verification fails afterwards
- **WHEN** the item was created from a self-evident file and the extraction check later rejects the file (for example the balance date is wrong)
- **THEN** the item stays on the list as waiting with the rejection reasons, and the follow-up reply asks for a corrected document as for any rejected file

#### Scenario: Documents tab and audit
- **WHEN** an accountant opens the documents tab after the Phoenix item was created
- **THEN** the item shows that it was created from a file in the client's name, naming the issuer, and the audit trail holds the creation with the file id, issuer, matched holder and employer

### Requirement: A waiting file is attached to the new item in the same cycle
When the planner creates an item with valid evidence, it SHALL be able to name received files that are this document; an item created on a self-evident file SHALL count that file as named. For each named file, code SHALL attach the file to the new item and mark the item received in the same cycle only when all of these hold: the file is a stored file of this client; it is not a split original; its analysis is complete, readable and not quarantined; it is not attached to another item; its analysed document type equals the new item's type; and the company comparison of this capability accepts the tie (the item's own evidence counts as the client's words when a company cannot be identified). A named file that fails any condition SHALL be ignored, and the item SHALL then be created as waiting. An item that received its file this way SHALL go through the same verification, withheld reply and single follow-up reply as any item collected in a cycle. At most one item SHALL receive a given file.

#### Scenario: Confirmation after the question
- **WHEN** the Harel file is waiting unattached, the client confirms "כן, זו קרן שלי", and the planner adds the Harel item naming that file
- **THEN** in that same cycle the file is attached to the new item, the item is marked received, the file is verified, and the one reply of the turn reports the verification result

#### Scenario: Named file of another type
- **WHEN** the planner creates a bank item and names a file whose analysed type is "study fund"
- **THEN** the item is created as waiting and the file stays unattached

#### Scenario: Named file is quarantined
- **WHEN** the named file was judged not legible
- **THEN** the item is created as waiting, the file stays unattached, and the reply asks for a clear copy as today

#### Scenario: Same file named for two items
- **WHEN** the planner names one file for two new items
- **THEN** the first item receives the file and the second is created as waiting

#### Scenario: Self-evident file not listed among the item's files
- **WHEN** the planner settles the study fund row citing the Phoenix file but leaves the instance's file list empty
- **THEN** the file is still attached to the new item in that cycle and the item is marked received

### Requirement: A tie is refused when the papers differ
Every tie the planner proposes between a file and an item that carries a paper SHALL be refused when the file's paper differs from the item's paper or the file carries no paper, as the `document-papers` capability defines, in the same way a tie is refused when the document types differ. The refusal SHALL be reported in the `apply_collections` step, the file SHALL stay unattached, and the item SHALL NOT be marked received because of it. A tie to an item that carries no paper is not affected.

#### Scenario: Planner ties the registry extract to the contract item
- **WHEN** the planner pairs a file whose paper is `tabu_extract` with the item "חוזה רכישה — דינוביץ 47" (paper `purchase_contract`)
- **THEN** the pair is refused and reported in `apply_collections`, and the file stays unattached

#### Scenario: Planner names a file for a new item of its paper
- **WHEN** the client writes that the registry extract is for a flat they inherited, and the planner adds the item "נסח טאבו — …" with paper `tabu_extract`, naming the file for it
- **THEN** the file is attached to the new item in the same cycle, as the waiting-file rule says

### Requirement: A company is never appended to a name that already names it
The company step of the per-company split (requirement "An item that names no company is split per company when files are tied to it") SHALL treat an item's name as naming a company when the institutions table recognises that company anywhere in the name, also when the name names a second table company as well (for example inside an employer text such as "בזק בינלאומי בע"מ" or "בנק לאומי בע"מ"). When the company printed on a tied file is one of the companies the item's name already names, the file SHALL stay on the item, the item SHALL NOT be renamed by the company step, and no sibling SHALL be created for that company. The same rule SHALL apply to the label of a child file matched to a list item. Tying the same file, or another file of the same company, to the item again SHALL therefore leave its name unchanged. The employer step is not changed by this requirement.

Existing names that already carry a repeated ending SHALL be cleaned once: where the last " — " part of a list item's name or of a file's label repeats the part before it exactly, the repeats SHALL be removed so the part appears once. No other part of a name SHALL change.

#### Scenario: Employer text reads as a second company
- **WHEN** the planner ties a Harel provident fund file to the item "אישור יתרת קופת גמל הראל (חשבון …4747) ליום 31.12.2025 — בזק בינלאומי בע"מ"
- **THEN** the file is attached to the item and the item keeps its name

#### Scenario: Same file tied three times
- **WHEN** the planner ties the same Harel file to that item in three planner runs
- **THEN** the item's name is the same after each run

#### Scenario: Item that names no company at all
- **WHEN** the planner ties one Harel file with no printed employer to the item "קרן השתלמות ניב"
- **THEN** the item is renamed "קרן השתלמות ניב — הראל", as before

#### Scenario: Child label of a matched file
- **WHEN** a child file from Harel matches the item "קופת גמל הראל — בנק לאומי בע"מ"
- **THEN** the child's label is the item's name with no company added

#### Scenario: Existing repeated name
- **WHEN** a list item is named "אישור יתרת קופת גמל הראל (חשבון …4747) ליום 31.12.2025 — בזק בינלאומי בע"מ — הראל — הראל — הראל" when the cleanup runs
- **THEN** its name becomes "אישור יתרת קופת גמל הראל (חשבון …4747) ליום 31.12.2025 — בזק בינלאומי בע"מ — הראל"

#### Scenario: Name with no repeat
- **WHEN** a list item is named "קרן השתלמות ניב — מיטב — פרייסמנס בע"מ" when the cleanup runs
- **THEN** its name does not change
