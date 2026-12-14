## MODIFIED Requirements

### Requirement: A savings document must carry the tax certificate
A file verified against a pension/provident item (`pension_provident`), a study fund item (`study_fund`) or a life-insurance savings item (`life_insurance_savings`) SHALL be approved only when the document itself prints the tax certificate for the capital declaration: a heading or section title that holds both the words "אישור מס" and the words "הצהרת הון" (the usual wording is "אישור מס להצהרת הון"; a fund that prints "אישור מס והצהרת הון" counts the same). The extraction SHALL quote that heading, exactly as printed, in `tax_certificate_title`, and SHALL return null when the document prints no such heading. The model SHALL NOT fill the field from the file name, from the checklist item's name or from its own description of the document. The code SHALL decide: `type_fields` fails when the field is null or when the quoted text does not hold both word groups, with the note "המסמך אינו כולל את "אישור מס להצהרת הון"". The year-end balance page of an annual report SHALL NOT be an accepted form by itself: an annual report (short or full) is approved only when the certificate is inside the same file, in which case the balance and the deposits are read as before. The "at least one of `closing_balance` and `total_deposits`" rule SHALL stay.

The description of the three types, as the file classifier, the planner and the client-facing wording see it, SHALL ask for the fund's shortened annual report ("דוח שנתי מקוצר") of the tax year that holds a section titled "אישור מס להצהרת הון". It SHALL say that this title is usually a section inside the shortened annual report and not a file with that name. It SHALL say that some funds issue the certificate as a document of its own and that this form is accepted too. It SHALL say that the detailed annual report ("דוח שנתי מפורט") usually does not hold the section. It SHALL keep the sentence that an annual report without the certificate is not enough.

When the agent asks a client for a document of these three types, it SHALL ask for the shortened annual report and SHALL name the section the report must hold. The agent SHALL NOT present "אישור מס להצהרת הון" as a file the client finds under that name as the only form. The agent SHALL NOT tell the client that the detailed annual report is enough or is expected to hold the certificate.

When a client says the fund's site has no document named "אישור מס להצהרת הון", or offers the detailed annual report in its place, the agent SHALL answer in its own reply: it SHALL explain that the certificate is usually a section of the shortened annual report, and SHALL ask for that report. The agent SHALL NOT send this to the team as a question. A team question on this subject stays allowed only after the client reports that the shortened annual report has no such section and the site issues no separate certificate.

When a client sends a report without the certificate, the agent SHALL tell the client that the file lacks the "אישור מס להצהרת הון". After a detailed (full) report the agent SHALL ask for the shortened annual report. After a shortened report the agent SHALL ask the client to check whether the fund's site issues the certificate as a separate document. The agent SHALL NOT present any annual report without the certificate as acceptable for any of these three types. Documents approved before this change SHALL NOT be re-judged.

#### Scenario: Annual report without the certificate
- **WHEN** a pension fund's short annual report for 2025 that prints the member, the fund and the balance at 31.12.2025, and no "אישור מס להצהרת הון" heading anywhere, is verified against a pension item
- **THEN** the answer has `tax_certificate_title: null`, `type_fields` fails with the note that the document lacks the "אישור מס להצהרת הון", the document is not approved and the item stays open

#### Scenario: Annual report with the certificate as its last page
- **WHEN** a study fund's short annual report whose last page is headed "אישור מס להצהרת הון" is verified against a study fund item
- **THEN** the answer has `tax_certificate_title: "אישור מס להצהרת הון"`, `type_fields` passes, and the document is approved when every other check passes

#### Scenario: Certificate alone
- **WHEN** a one-page certificate headed "אישור מס להצהרת הון" that states cumulative deposits of 41,250 ILS up to 31.12.2025 is verified against a study fund item
- **THEN** `type_fields` passes with `total_deposits: 41250` and the quoted heading in its observed value

#### Scenario: Heading with a different joining letter
- **WHEN** a fund's document is headed "אישור מס והצהרת הון"
- **THEN** the quoted heading holds both word groups and `type_fields` does not fail on the certificate field

#### Scenario: A tax certificate that is not for the capital declaration
- **WHEN** a document is headed only "אישור מס שנתי" (a yearly tax certificate for deposits) and prints no "הצהרת הון" heading
- **THEN** `type_fields` fails with the same note, and the document is not approved

#### Scenario: The agent asks for a study fund document
- **WHEN** the client's list has a pending study fund item at a fund with no website download, and the agent asks for it for the first time
- **THEN** the agent's message asks for the fund's shortened annual report for the tax year, says the report must hold a section titled "אישור מס להצהרת הון", and does not tell the client to look for a document with that name as the only form

#### Scenario: The client finds no document with that name on the site
- **WHEN** the client writes "אין באתר של גלובלנט - "אישור מס להצהרת הון", יש "דוח שנתי מפורט" ... זה עוזר?" about a pending study fund item
- **THEN** the agent's reply says the certificate is usually a section inside the shortened annual report, says the detailed report usually does not hold it, asks the client to look for the shortened annual report on the site and send it, and the run asks the team no question

#### Scenario: The agent's reply after a rejected report
- **WHEN** the client's detailed (full) annual report of a pension fund was rejected because it lacks the certificate
- **THEN** the agent's next message says the report does not include the "אישור מס להצהרת הון" and asks for the fund's shortened annual report, and does not say that any report without the certificate is enough

#### Scenario: The agent's reply after a rejected shortened report
- **WHEN** the client's shortened annual report of a pension fund was rejected because it lacks the certificate
- **THEN** the agent's next message says the report does not include the "אישור מס להצהרת הון" and asks the client to check whether the fund's site issues that certificate as a separate document, and does not say the report is enough

#### Scenario: Neither form exists on the site
- **WHEN** the client's shortened annual report was rejected for lacking the certificate, and the client then writes that the site offers no separate certificate either
- **THEN** the agent may ask the team how to go on, and the question says that the shortened annual report of that fund holds no "אישור מס להצהרת הון" section and that the site issues no separate certificate

#### Scenario: Life-insurance savings policy
- **WHEN** an insurance company's short annual report with a year-end balance and no certificate heading is verified against a life-insurance savings item
- **THEN** the answer has `tax_certificate_title: null`, `type_fields` fails with the note that the document lacks the "אישור מס להצהרת הון", and the document is not approved

#### Scenario: Item approved before this change
- **WHEN** a pension item was approved from a balance-only annual report before this change
- **THEN** it stays approved until someone reopens it by hand; nothing is rewritten
