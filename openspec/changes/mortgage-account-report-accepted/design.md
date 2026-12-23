## Context

See proposal.md for the case and the decision.

What the code does today, as read in the repository:

- One file can be tied to several list items. The planner's `tie_file` pairs go through `filterPairsByCompany` (`src/agents/declarationOfCapital/fileTies.ts`), and each accepted pair is verified by its own `file_content_extraction` call. This is how one bank confirmation already closes the securities item and the loan item of the same account.
- In the real case the pipeline worked up to the last step. The tie to the mortgage item was accepted (the item names Discount bank, the file's issuer is Discount bank), the extraction read 449,663.28, and only `is_expected_type` came back false. The note said the file is a report of a current account that shows only a total of housing loans.
- The old rule sits in six texts:
  1. `catalog.ts`, `mortgage_balance.descriptionHe` — "the mortgage is not part of the regular balances confirmation, a separate confirmation is needed". The `questionnaire_schema_mapping` call reads it through `{{catalog}}`, the `file_classification` call through `{{documents}}` (in the line of a list item of that type), the planner in the input section `DOCUMENT TYPE REQUIREMENTS`, and the `file_content_extraction` call through `{{expected_description}}`.
  2. `documentTypes/mortgageBalance.ts` — the same description as fixed text after "מסמכים קבילים לסוג זה:", and the anatomy paragraph.
  3. `catalog.ts`, `bank_balance.analysisHintHe` — "note: the mortgage balance is usually not in the balances confirmation and needs a separate confirmation from the mortgage bank".
  4. `documentTypes/bankBalance.ts` — the fixed copy of that guidance.
  5. `formIntakeCall.ts` — "the bank balances confirmation does not cover it".
  6. `prompt/proven_facts.md` — the three bank and mortgage lines; the last tells the planner to explain to the client that a separate mortgage confirmation is needed.
- `agentTypeDocuments.ts` reports `fixedCopy.description: true` for the mortgage type because the instructions hold the catalog description word for word; `tests/agentTypeDocuments.test.ts` asserts it. The two copies must stay identical.
- A tie to an institution-bound item that names no company is accepted only when the file's analysed type equals the item's type (`companyRefusal`). An account report is classified `bank_balance`, so a tie to a mortgage item that names no bank is refused with `type_differs`.
- The texts are pinned by tests: `tests/fixtures/extractionCalls/mortgage_balance.json` and `bank_balance.json`, `tests/fixtures/systemPrompt/declaration_of_capital.txt`, `tests/fixtures/capitalPins/` (`UPDATE_CAPITAL_PINS=1`), `tests/fixtures/plannerInput/` (`UPDATE_PLANNER_INPUT_PINS=1`).

## Goals / Non-Goals

**Goals:**

- One rule in every text a stage reads: an account report that shows the mortgage is accepted for the mortgage item.
- The agent stops asking for a separate mortgage confirmation when the bank file shows the mortgage.
- The rule also works for a mortgage item that names no bank.

**Non-Goals:**

- No new field, no new check, no schema change, no migration. `principal_balance` keeps its key.
- The classifier's document type of an account report stays `bank_balance`. It is one file with one type; the mortgage item reaches it through the planner's tie.
- A mortgage item that the planner creates in the same turn and names the bank file for (`assignFilesToNewRows`) keeps its rule "the file's type equals the item's type". The planner ties the file to the new item in the next turn. Mortgage items come from the questionnaire in almost every case.
- The same `type_differs` refusal for a securities item or a loan item that names no company is not touched.
- The annual report agent, its prompt sections and its catalog are not touched.
- No change to already stored rows, and no repair of items the check refused before this change (see Migration Plan).

## Decisions

### 1. Prompt texts decide; the checks stay as they are

The five checks of the mortgage type already pass for an account report once the model answers `is_expected_type: true`: the owner is the account holder, the as-of date is 31.12, `principal_balance` is a number ≥ 0. So the change is text plus one small tie rule.

Alternative considered: a code rule that approves the mortgage item when the bank item of the same bank is approved. Rejected: the bank fields do not hold a housing loan balance, so code could not know whether the report shows the mortgage, and the item would be approved with no balance.

### 2. The value goes into `principal_balance` as printed, and the actual kind names the source

The owner accepted that an account report gives another figure than a mortgage letter (449,663.28 with interest against 434,013.68 principal only in the real case). The extraction does not try to split interest from principal. It writes in `actual_kind` that the file is a report of the bank account, as the schedule rule already does for a schedule, so the accountant sees where the figure came from.

The Hebrew label of the field changes from "יתרת קרן ליום 31.12" to "יתרת המשכנתא ליום 31.12". The old label would be untrue for a figure with interest. The key stays, so stored answers and the spec's field list are untouched.

Several housing loans in one report: the printed total, or the sum of the lines when there is no total. Alternative considered: refuse a report with more than one housing loan. Rejected: the real case is exactly one total for the housing loans, and the list normally holds one mortgage item per bank.

### 3. The classifier names the mortgage in its summary; the planner ties on that

The planner needs a signal that a bank file shows a mortgage. The `file_classification` call already writes a free summary of the file that the planner sees in the file's content analysis line. The recognition guidance of `bank_balance` now asks for the mortgage to be named there. The planner then ties the file to the mortgage item of the same bank as well.

Alternative considered: the planner ties every bank file to the mortgage item of the same bank and lets the check decide. Rejected: each try costs a `file_content_extraction` call, and a refusal reaches the client as a rejected file they never sent for the mortgage.

Alternative considered: a new boolean in the classifier's answer ("shows a mortgage"). Rejected for now: a schema change of the classifier for one sentence the summary can carry. If the evals show the summary is not reliable, this is the next step.

### 4. One named function decides whether the types of a tie agree

`companyRefusal` compares `file.analysis.document_type` with `doc.type_key` inline. That comparison moves into one function in `fileTies.ts`, `tieTypesAgree(fileType, itemType)`: true when the two are equal, and true when the item is `mortgage_balance` and the file is `bank_balance`. The pair is a small constant in the same file. `docs/pipeline.md` lists the function beside `companyRefusal`.

Only `companyRefusal` calls it. The type line of `assignFilesToNewRows` keeps the plain comparison (see Non-Goals).

Alternative considered: a mark on the catalog entry of the mortgage type that lists the other types whose files it accepts. Rejected: one pair does not need a new catalog field that every reader of the catalog would have to know.

### 5. The new Hebrew texts

The texts below are the plan. Small wording fixes during the work are fine; the meaning must not change.

**Catalog, `mortgage_balance.descriptionHe`, and word for word the fixed copy in `mortgageBalance.ts`** — the last sentence is replaced:

> אישור יתרת הלוואת משכנתא (יתרת החוב ליום 31.12.{{tax_year}}) מהבנק או מהגוף המלווה, לכל משכנתא בנפרד — בדרך כלל אישור היתרות לסוף שנה שהבנק מפיק, או לוח סילוקין שממנו ניתן לגזור את יתרת החוב ליום 31.12.{{tax_year}}. קביל גם אישור היתרות או הדוח השנתי של חשבון הבנק, כשהוא מציג את יתרת המשכנתא (הלוואות לדיור) ליום 31.12.{{tax_year}} — במקרה כזה אין צורך באישור משכנתא נפרד.

**Catalog, `mortgage_balance.analysisHintHe`** — one sentence is added before "אינו קביל:", and the end of the "אינו קביל" list is made exact:

> קביל גם אישור יתרות או דוח שנתי של חשבון הבנק שמציג את יתרת המשכנתא ליום 31.12 של שנת המס (שורה או מקטע "הלוואות לדיור" / "משכנתא"): מסמך כזה מסווג bank_balance, והוא קביל גם לשורת המשכנתא.
>
> … ואישור יתרות או דוח של חשבון הבנק שאינו מציג את המשכנתא — גם כשהוא מציג הלוואות אחרות שאינן לדיור.

**`mortgageBalance.ts`, the anatomy paragraph** — added after the schedule sentence, and the same exact end of the "אינו קביל" list:

> קביל גם אישור יתרות או דוח שנתי של חשבון הבנק (ריכוז יתרות, דוח שנתי מקוצר או מפורט) שמציג את יתרת המשכנתא ליום 31.12.{{tax_year}} — שורה או מקטע שכותרתם "הלוואות לדיור", "משכנתא" או הלוואה המובטחת בנכס. הוא קביל גם כשמוצג סכום כולל אחד בלי פירוט ההלוואות ובלי מספר הלוואה, וגם כשהיתרה כוללת ריבית והפרשי הצמדה. כשהמסמך הוא אישור או דוח של חשבון הבנק, ציין זאת ב-actual_kind.

**`mortgageBalance.ts`, the line of `principal_balance`** — one sentence is added at the end:

> באישור יתרות או דוח של חשבון הבנק: יתרת ההלוואות לדיור (המשכנתא) ליום 31.12.{{tax_year}} כפי שמודפסת — הסכום הכולל כשמודפס סכום כולל, ואחרת סכום שורות ההלוואות לדיור; גם כשהיתרה כוללת ריבית והפרשי הצמדה. לא יתרת העו"ש, לא פיקדונות ולא הלוואות שאינן לדיור; null כשהמסמך אינו מציג הלוואה לדיור.

**Catalog, `bank_balance.descriptionHe`, and its fixed copy in `bankBalance.ts`** — the last sentence names the mortgage:

> אישור יתרות אחד עשוי לכלול באותו קובץ גם את יתרות ניירות הערך, ההלוואות והמשכנתא של החשבון.

**Catalog, `bank_balance.analysisHintHe`, and its copy in `bankBalance.ts`** — the sentence that starts "שים לב: יתרת משכנתא בדרך כלל אינה כלולה" is replaced by one wording that fits both calls:

> כשהמסמך מציג גם יתרת משכנתא (הלוואות לדיור) ליום 31.12 — ציין זאת בתיאור המסמך ובסיכומו; המסמך קביל אז גם לשורת המשכנתא, ואין צורך באישור משכנתא נפרד.

In form (א) of the same guidance, "אישור אחד כזה עשוי לכסות באותו קובץ גם את תיק ניירות הערך ואת ההלוואות של אותו חשבון" also names the mortgage.

**`formIntakeCall.ts`, the mortgage line** — the end is replaced:

> משכנתא שהוזכרה בכל תשובה שהיא — גם אגב שאלת הנדל"ן — יוצרת מופע ב-mortgage_balance, גם כשהיא באותו בנק שבו מתנהל חשבון הלקוח: המשכנתא היא שורה נפרדת משורת חשבון הבנק.

**`prompt/proven_facts.md`, the three bank and mortgage lines:**

> מקרה מיוחד - חשבונות בנק ומשכנתאות (השורות bank_balance, mortgage_balance): שורה נפרדת לכל חשבון בנק ולכל משכנתא. *(the rest of the line, the three accepted forms, is unchanged)*
>
> - אישור יתרות אחד עשוי לכלול באותו קובץ גם את תיק ניירות הערך, את ההלוואות ואת המשכנתא של אותו חשבון - במקרה כזה הקובץ האחד סוגר את כל המופעים המתאימים (גם בשורות ניירות ערך, הלוואות ומשכנתא), ואין לבקש מהלקוח מסמך נוסף עבורם.
>
> - יתרת המשכנתא: כשקובץ של הבנק (אישור יתרות, ריכוז יתרות או דוח שנתי של החשבון) מציג גם את יתרת המשכנתא (הלוואות לדיור) ליום 31.12.{{tax_year}} - לפי ה-content analysis של הקובץ, או לפי דברי הלקוח שהקובץ כולל את המשכנתא - הקובץ הזה מספיק גם לשורת המשכנתא של אותו בנק (או לשורת משכנתא שאינה נוקבת בשם בנק): שייך אותו גם אליה ב-`tie_file`, באותו תור שבו אתה משייך אותו לשורת חשבון הבנק, ואל תבקש אישור משכנתא נפרד. רק כשקובץ הבנק אינו מציג את המשכנתא, או כשהבדיקה דחתה אותו עבור שורת המשכנתא - בקש אישור יתרת משכנתא לסוף שנה או לוח סילוקין מהבנק המלווה. כשאתה מבקש לראשונה את מסמכי הבנק והמשכנתא - אמור שאם אישור היתרות של הבנק מציג גם את המשכנתא, די בו לשניהם. אישור משכנתא המציג טבלת יתרות לכמה שנים קביל, כל עוד מופיעה בו היתרה ליום 31.12.{{tax_year}}.

The planner section is static text of the system prompt, so the change costs one rebuild of the cached prefix after the deploy and nothing more.

### 6. Evals: one new file, code-judged cases, no paid run without a yes

A synthetic PDF is added with `evals/make-files.ts`: the detailed yearly report of a Discount bank account for 2025, with the checking balance, a deposits line, and a part "הלוואות לדיור" with one total at 31.12.2025 and no loan number. Cases:

- `file_content_extraction`: the new file against a mortgage item (expected type, the balance, as-of date); the new file against the bank item (bank fields as before); `discount_balance_2025.pdf` against a mortgage item (not the expected type).
- `file_classification`: the new file with a bank item and a mortgage item of Discount bank in the list (type `bank_balance`, matched to the bank item, the summary names the mortgage).
- `planner`: a bank file whose content analysis names the mortgage, with both items pending (ties to both, no request for a mortgage confirmation); and the same state with a file that shows no mortgage (asks for the mortgage document).

Writing the cases and the file costs nothing. Running them calls the models the app is set to use, and that needs the owner's yes before each paid run.

## Risks / Trade-offs

- [The figure with interest is higher than the principal] → Accepted by the owner. The actual kind names the account report and the label no longer says "principal".
- [The classifier's summary does not name the mortgage, so the planner does not tie the file] → The agent then asks for a mortgage document as today, and the client can answer that the bank file holds it; the planner ties on those words. The eval case measures how often the summary names it; the boolean field of Decision 3 is the next step if it is not reliable.
- [A model reads a consumer loan as the mortgage] → The instructions name the housing loan headings and exclude other loans, with a scenario and an eval case for it.
- [A mortgage item with no bank name accepts a tie from any bank report] → The file check still decides: a report with no housing loan is refused. When the report is accepted, the existing per-company step names the item after the bank.
- [The texts drift apart again] → The description stays one text with a word-for-word copy that a test already guards; a new test asserts that no stage text of the capital declaration holds the old sentences.
- [Pinned fixtures hide an unwanted text change] → Each refreshed fixture is reviewed as a diff; only the sentences of Decision 5 may differ.

## Migration Plan

Deploy as usual; nothing to migrate. Rollback is a revert of the commit. A client whose mortgage item was refused before the deploy is not fixed by the deploy alone: code does not check again a file the check already refused for that item when the planner only ties it again. Such a client is handled by hand (the accountant approves the item), or the client sends the file again. The production account has no real clients today, so no repair step is planned.
