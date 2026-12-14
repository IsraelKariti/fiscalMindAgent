## Context

See proposal.md for the real case and the owner's facts.

Where the wrong idea comes from today:

- `catalog.ts`, `descriptionHe` of the three savings types. It opens with `"אישור מס להצהרת הון" מכל קרן השתלמות ... — מופק מהאזור האישי באתר הקופה, ולעיתים מצורף כעמוד האחרון של הדוח השנתי המקוצר`. A reader takes the certificate as a file to download, and the report as the rare case.
- `prompt/proven_facts.md`, the savings special case. It says `אישור שהלקוח מפיק מהאזור האישי באתר הגוף המנהל` and, after a rejection, `בקש שיפיק את האישור הזה מהאזור האישי`.

Who reads `descriptionHe`:

- The planner, in the query section DOCUMENT TYPE REQUIREMENTS (one paragraph per type).
- The file classifier (`analyzeFile.ts`), as the description of the type.
- The questionnaire mapping (`formIntakeCall.ts`).

Who does not read it: the extraction call. Each `documentTypes/<type>.ts` holds its own copy of the sentence inside its prompt.

The approval rule is in code (`tax_certificate_title` + `type_fields`). It already accepts the section in any file. Nothing in this change touches it.

## Goals / Non-Goals

**Goals:**

- The agent asks for the shortened annual report and names the section inside it.
- The agent answers "no such document on the site" by itself.
- The classifier and the questionnaire mapping read the same corrected description.

**Non-Goals:**

- No change to which files are approved.
- No change to the extraction prompts, their schema, or their fixtures.
- No rename of list items. Items named "אישור מס להצהרת הון — <fund>" keep their names (see Decisions).
- No change to website downloads.
- No change to the annual-report agent.
- No rule for "the client has several accounts at one fund and does not know which is the item". The real case had this too (4 accounts at Globalnet). It is a different problem.

## Decisions

### 1. Two texts change, and only these two

`descriptionHe` of the three types in `catalog.ts`, and the savings special case in `prompt/proven_facts.md`.

Why both: the description is the fact the agent reads per type. The special case holds the behaviour (how to ask, what to say after a rejection, when not to ask the team). One without the other leaves a contradiction in the planner's input.

Alternative considered: change only the description. Rejected, because the special case would still say "ask the client to produce the certificate from the site".

### 2. The new description text

Study fund (`study_fund`):

> הדוח השנתי המקוצר של כל קרן השתלמות לשנת {{tax_year}}, שיש בו מקטע בכותרת "אישור מס להצהרת הון" ליום 31.12.{{tax_year}} — מורידים אותו מהאזור האישי באתר הקופה. "אישור מס להצהרת הון" הוא בדרך כלל כותרת של מקטע בתוך הדוח השנתי המקוצר, ולא קובץ בשם הזה; יש קופות שמפיקות אותו גם כמסמך נפרד, וגם הוא מתקבל. הדוח השנתי המפורט בדרך כלל אינו כולל את המקטע הזה. דוח שנתי שאין בו "אישור מס להצהרת הון" אינו מספיק.

Pension / provident (`pension_provident`): the same sentences, opening with `הדוח השנתי המקוצר של כל קופת גמל וקרן פנסיה (כולל קופת גמל להשקעה) לשנת {{tax_year}}`. It keeps `כולל קופות של בן/בת הזוג` and the last sentence about "חיסכון לכל ילד" as they are.

Life-insurance savings (`life_insurance_savings`): the same sentences, opening with `לכל פוליסה בחברת ביטוח הכוללת מרכיב חיסכון (ביטוח מנהלים, פוליסת חיסכון) — הדוח השנתי המקוצר של הפוליסה לשנת {{tax_year}}`, and `באתר חברת הביטוח` in place of `באתר הקופה`.

Assumption, to correct in review if wrong: the owner's facts hold for insurance policies as they do for funds.

### 3. The new savings special case in `proven_facts.md`

The sentences about the certificate are replaced. The rest of the paragraph (unknown company, website download offer, "חיסכון לכל ילד") stays word for word.

> מקרה מיוחד - חסכונות, פנסיה וקופות גמל (השורות pension_provident, study_fund, life_insurance_savings): לכל קופה, קרן או פוליסה נדרש מסמך אחד, והוא חייב לכלול את "אישור מס להצהרת הון". "אישור מס להצהרת הון" הוא בדרך כלל כותרת של מקטע בתוך **הדוח השנתי המקוצר** של הקופה, ולא קובץ בשם הזה - לכן בקש מהלקוח את הדוח השנתי המקוצר לשנת המס, ואמור שצריך להופיע בו מקטע בכותרת הזו. יש גופים שמפיקים את האישור גם כמסמך נפרד, וגם הוא קביל. **הדוח השנתי המפורט בדרך כלל אינו כולל את האישור** (לקוחות רבים חושבים שכן) - אל תבקש אותו ואל תאמר שהוא מספיק. דוח שנתי שאין בו "אישור מס להצהרת הון" אינו קביל - אל תציג דוח כזה כמספיק.
> כשלקוח כותב שאין באתר מסמך בשם "אישור מס להצהרת הון", או מציע במקומו את הדוח השנתי המפורט - זו אינה שאלה לצוות: הסבר שהאישור הוא בדרך כלל מקטע בתוך הדוח השנתי המקוצר, ובקש שיחפש באתר את הדוח המקוצר וישלח אותו.
> כשקובץ נדחה בבדיקה משום שהאישור חסר בו - אמור ללקוח שבקובץ ששלח לא מופיע "אישור מס להצהרת הון". אם שלח דוח מפורט (מלא) - בקש את הדוח השנתי המקוצר. אם שלח את הדוח המקוצר - בקש שיבדוק אם באתר מופק האישור כמסמך נפרד. רק כשהלקוח מוסר שגם בדוח המקוצר אין מקטע כזה וגם אין באתר אישור נפרד - אפשר לשאול את הצוות (פעולה 2ב), ובשאלה כתוב בדיוק את זה.

Why the "not a question for the team" sentence sits here and not in `action_2b_ask_team.md`: that section already says not to ask what the instructions answer. The fact belongs with the type. A second copy in the ask section could drift.

### 4. The extraction prompts keep their copy of the old sentence

`documentTypes/pensionProvident.ts`, `studyFund.ts` and `lifeInsuranceSavings.ts` each hold `מסמכים קבילים לסוג זה: "אישור מס להצהרת הון" ... מופק מהאזור האישי ... ולעיתים מצורף כעמוד האחרון של הדוח השנתי המקוצר`.

They stay as they are. The extraction model reads a file and never talks to a client, so where the client finds the file does not change its answer. Its statement of what is accepted is still true. Changing it would need new fixtures and a paid extraction eval run for no change in behaviour.

Alternative considered: change them too, to keep one wording everywhere. Rejected for cost. The same holds for `FUND_TAX_CERTIFICATE_HINT_HE`: it already says the certificate comes alone or inside the report, short or full, and both are accepted.

### 5. List items keep their names

Items from the questionnaire are named like "אישור מס להצהרת הון — קרן פנסיה של שי באלטשולר שחם ליום 31.12.2025". The website-download match reads these names, and many tests and eval cases hold them.

The names stay. The agent's wording to the client comes from the special case, which now tells it to ask for the shortened annual report.

Alternative considered: rename the items to "דוח שנתי מקוצר — ...". Rejected: stored rows of live clients would keep the old names, and the download match would need a change.

### 6. Evals

Two new planner cases, built with the `add-eval-case` skill:

- The real case: a pending study fund item at a fund with no website download, and the client's message quoted in proposal.md. Expected: no `ask_team` call, and a WhatsApp text that holds "מקוצר".
- A first request for a study fund item. Expected: the text holds "מקוצר".

Old planner cases that mention the certificate (15 cases today) are checked one by one. A case changes only when its expected wording contradicts the new rule.

Evals are run with the app's configured models, before and after: planner, file classification, questionnaire mapping. A full planner run costs about 15 USD.

## Risks / Trade-offs

- [The agent asks for the shortened report at a fund that names its reports differently] → The text says "usually", and keeps the stand-alone certificate as an accepted form. After a rejection the agent names what is missing.
- [The client sends the shortened report and it has no certificate section] → The file is rejected as today, the agent asks about a separate certificate, and only then the team question is allowed.
- [The description is longer, so the planner input grows by about 600 characters] → It sits in a cached section that depends on the tax year only.
- [The classifier or the questionnaire mapping reacts to the new description] → Their evals run before and after. A drop in score blocks the change.
- [The static system prompt changes] → One cache rewrite after deploy. No action needed.
- [The extraction prompts and the planner now use different words for the same type] → Accepted, see Decision 4. Both statements are true.

## Migration Plan

No data migration. Deploy as usual. Rollback is a revert of the commit.

## Open Questions

- Should a later change rename new list items of these types to "דוח שנתי מקוצר — ..."? This change does not need the answer.
- Should a later change add a rule for a client with several accounts at one fund? This change does not need the answer.
