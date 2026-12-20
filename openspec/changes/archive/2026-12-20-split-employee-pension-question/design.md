## Context

See `proposal.md` for the reason. The facts that shape the change:

- The whole question list is data in one file: `src/agents/annualReport/questions.ts`. It holds the list (`LIST`), the map from answers to document types (`TYPE_WANTED_BY`), the topics of the PDF file (`QUESTION_TOPICS`) and the retired keys (`RETIRED_QUESTION_KEYS`).
- Every rule reads the list: which question is due, what comes next, the summary, the answers tab, the PDF file, the planner input section, the tool that records an answer. None of them names a question key. A search of `src/` and `web/src/` finds the two old keys in `questions.ts` only.
- Today both `ar_form_106` and `ar_pension_106` are wanted by the same two answers. So a "כן" keeps both types open, and the section `action_1_clarify` of the instructions tells the agent: "השאלון שואל על משכורת ועל קצבה יחד: כשהתשובה "כן", ברר אם מדובר במשכורת, בקצבה או בשתיהן, והכרע את שתי השורות."
- The business question has two texts: `textHe` ("לך או לבן/ת הזוג") for a married client and `textAloneHe` for every other client. The tax credits question is the only other question with two texts.
- The deposits question is due only when the business answer is "yes". A question that is not due counts as "none" when the documents are decided.
- A question is due by one condition: one other question and the options that open it (`dueWhen`). The rule follows the chain: a question is due only when the question it depends on is due too (`isDue`). So a question may depend on a question that is itself asked of married clients only.
- A document type is wanted when any one of its listed answers holds one of the listed options. So a type can be wanted by two questions with no change to the rule (`ruledOutTypes`).
- Question keys and option ids are stored (`client_answers.question_key`) and travel inside every tap. A key is never reused for another question. The column is free text, so a new key needs no migration.
- A question with two options is sent with the reusable two-button WhatsApp content, and a question with four options with the reusable list. A question with several answers opens a WhatsApp form by its form key (`formKey`). Two questions may share a form: the National Insurance question and its spouse question do. The form's definition is built from the options of the first question with that key (`questionFormDefinition`), so a shared form shows the same option texts in both questions.
- An answer whose key is not in the list is read by nothing: the answers view, the PDF, the summary and the planner input all start from the due questions of the list.
- The planner may take up to 60 steps. The earlier change sized this as questions + document types + 5. With 28 questions that is 59.
- Three tests compare stored copies: `tests/promptSections.test.ts` (`tests/fixtures/systemPrompt/annual_report_assistant.txt`) and `tests/plannerInputLayout.test.ts` (`tests/fixtures/plannerInput/annualReport-system.txt` and `annualReport-input.txt`, refreshed with `UPDATE_PLANNER_INPUT_PINS=1`).
- Only test clients exist, on the local stack and on production.

## Goals / Non-Goals

**Goals:**

- Work as an employee, a pension, a business, deposits as self-employed, private life insurance, securities and grants are each asked about the client, and then about the spouse of a married client.
- Each document type is decided by the answers about it, for both persons, by code, at the approval of the summary.
- The agent no longer asks "salary, pension or both".

**Non-Goals:**

- No change to the other questions, apart from the texts of decision 6. The tax credits question keeps its two texts.
- No change to how a question is sent, answered, summarised or shown.
- No change to the rule that decides when a question is due, or to the rule that decides the documents.
- No migration of stored answers.
- No new WhatsApp template or form, no database migration.

## Decisions

**1. Work and pension: four new keys; the two old keys are retired.**
The new keys are `worked_as_employee`, `spouse_worked_as_employee`, `received_pension` and `spouse_received_pension`. The old keys go into `RETIRED_QUESTION_KEYS`, with the date.
Alternative considered: keep `employee_or_pension` as the key of the new work question. Rejected: a stored "כן" under that key may mean a pension only, and a tap on an old message carries the old key. The same key would then mean two different questions. The names `employment` and `pension_income` are already retired, so they are not available.

**2. The business question keeps its key; the spouse gets a new key.**
`own_business` stays, with one text: the text a client who is not married gets today, with the opening word of decision 6. Its second text is removed. The new question is `spouse_own_business`, due when the client is married.
Alternative considered: retire `own_business` and give the question a new key, as in decision 1. Rejected: for every client who is not married the question does not change at all, and the deposits question and three document types hang on this key. Only for a married client the meaning narrows from "you or your spouse" to "you". Such a stored "כן" then counts as the client's own, and the client is asked about the spouse; only test clients exist.

**3. The spouse's deposits are a new question.**
`spouse_self_employed_deposits` is due when `spouse_own_business` is "yes". `self_employed_deposits` stays as it is, due when `own_business` is "yes". The new question has the same four option ids (`pension`, `study_fund`, `both`, `none`), so it is sent with the same list.
Alternative considered: keep one deposits question, due when the client or the spouse has a business. Rejected by the owner (2026-12-20): it needs a new kind of condition (one of two questions), and its text "הפקדת" would again not say who deposited.

**4. The spouse's life insurance, the spouse's securities and the spouse's grants are new questions.**
`spouse_private_life_insurance`, `spouse_securities_investments` and `spouse_grants` are due when the client is married. `private_life_insurance`, `securities_investments` and `grants` keep their keys and their options: their texts already ask about the client only ("הפקדת", "היו לך", "קיבלת"), and change only by the opening word.
`spouse_grants` takes several answers, with the same options, the same option texts and the same form key (`grants`) as the client's question. So the registered form stays up to date and no new form is published. The last option therefore reads "לא קיבלתי" in the spouse's question too, as it already does in the spouse's National Insurance question.
Alternative considered: a form of its own for the spouse, with the last option "לא קיבל/ה". Rejected: a new form must be made by hand in WhatsApp Manager and registered for every account, for one word.

**5. The order.**
1 family status · 2 client's work · 3 spouse's work · 4 client's pension · 5 spouse's pension · 6 client's business · 7 spouse's business · 8 client's deposits · 9 spouse's deposits · 10 client's National Insurance · 11 spouse's National Insurance · 12 client's life insurance · 13 spouse's life insurance · ... · 17 client's securities · 18 spouse's securities · ... · 23 client's grants · 24 spouse's grants · then the rest as today.
Each spouse question stands directly after the client's question on the same subject (owner, 2026-12-20). So the two business questions stand together, and the two deposits questions follow them. A question that follows from a "yes" stands as close after that question as this rule allows: the client's deposits question is one place after the client's business question for a married client, and directly after it for every other client.
Alternative considered: the client's deposits directly after the client's business, then the spouse's business. Rejected by the owner: the spouse's business question would come two places after the client's.
Alternative considered: all the client's questions first, then all the spouse's questions. Rejected: the client would go through every subject twice.

**6. The texts.**
Every question opens with "האם", except a question that opens with a question word of its own ("מה", "כמה", "לאיזה") and a question that asks the client to write ("ספר/י"). A spouse question is a full sentence that names the spouse ("האם בן/ת הזוג ..."), not a follow-on ("ובן/ת הזוג, ..."). The texts of all 28 questions:

| No. | Key | Text |
| --- | --- | --- |
| 1 | `marital_status` | מה היה המצב המשפחתי שלך בסוף שנת המס {{tax_year}}? |
| 2 | `worked_as_employee` | האם עבדת כשכיר/ה? |
| 3 | `spouse_worked_as_employee` | האם בן/ת הזוג עבד/ה כשכיר/ה? |
| 4 | `received_pension` | האם קיבלת קצבת פנסיה? |
| 5 | `spouse_received_pension` | האם בן/ת הזוג קיבל/ה קצבת פנסיה? |
| 6 | `own_business` | האם היה לך עסק עצמאי (עוסק פטור או מורשה) או חלק בשותפות? |
| 7 | `spouse_own_business` | האם לבן/ת הזוג היה עסק עצמאי (עוסק פטור או מורשה) או חלק בשותפות? |
| 8 | `self_employed_deposits` | האם הפקדת \*כעצמאי/ת\* לקרן פנסיה או לקרן השתלמות, בגין שנת המס {{tax_year}}? |
| 9 | `spouse_self_employed_deposits` | האם בן/ת הזוג הפקיד/ה \*כעצמאי/ת\* לקרן פנסיה או לקרן השתלמות, בגין שנת המס {{tax_year}}? |
| 10 | `ni_benefits` | האם קיבלת גמלה מביטוח לאומי? |
| 11 | `spouse_ni_benefits` | האם בן/ת הזוג קיבל/ה גמלה מביטוח לאומי? |
| 12 | `private_life_insurance` | האם הפקדת באופן פרטי לביטוח חיים (כולל ביטוח חיים למשכנתא)? |
| 13 | `spouse_private_life_insurance` | האם בן/ת הזוג הפקיד/ה באופן פרטי לביטוח חיים (כולל ביטוח חיים למשכנתא)? |
| 14 | `rent_income` | האם היו לך או לבן/ת הזוג הכנסות משכר דירה?<br>Not married: האם היו לך הכנסות משכר דירה? |
| 15 | `rented_apartments` | כמה דירות השכרתם?<br>Not married: כמה דירות השכרת? |
| 16 | `lives_in_rent` | האם אתם גרים בעצמכם בשכירות במקביל?<br>Not married: האם את/ה גר/ה בעצמך בשכירות במקביל? |
| 17 | `securities_investments` | האם היו לך השקעות בניירות ערך? |
| 18 | `spouse_securities_investments` | האם לבן/ת הזוג היו השקעות בניירות ערך? |
| 19 | `income_abroad` | האם היו לך או לבן/ת הזוג הכנסות מחו"ל? למשל שכירות, רווח הון או LLC<br>Not married: האם היו לך הכנסות מחו"ל? למשל שכירות, רווח הון או LLC |
| 20 | `asset_sale` | האם את/ה או בן/ת הזוג מכרתם דירה, מניות בחברה פרטית או נכס אחר?<br>Not married: האם מכרת דירה, מניות בחברה פרטית או נכס אחר? |
| 21 | `tax_credits` | האם יש לך או לבן/ת הזוג זכאות לאחד מהזיכויים הבאים?<br>Not married: האם יש לך זכאות לאחד מהזיכויים הבאים? |
| 22 | `tax_credits_other` | לאיזה זיכוי אחר? ספר/י לי בקצרה. |
| 23 | `grants` | האם קיבלת מענק שאגת הארי או מענק סיוע לאנשי מילואים? |
| 24 | `spouse_grants` | האם בן/ת הזוג קיבל/ה מענק שאגת הארי או מענק סיוע לאנשי מילואים? |
| 25 | `other_income` | האם היו לך או לבן/ת הזוג עוד הכנסות שלא שאלנו עליהן? למשל ממטבעות דיגיטליים, דיבידנד מחברה פרטית, תמלוגים או זכייה<br>Not married: האם היו לך עוד הכנסות שלא שאלנו עליהן? למשל ממטבעות דיגיטליים, דיבידנד מחברה פרטית, תמלוגים או זכייה |
| 26 | `other_income_details` | ספר/י לי בקצרה אילו הכנסות. |
| 27 | `note_to_advisor` | האם יש עוד משהו שחשוב שיועצת המס שלך תדע? |
| 28 | `note_to_advisor_details` | ספר/י לי בקצרה, ואעביר את זה ליועצת המס. |

Apart from the opening word, each text is the office's sentence or the matching part of it. The spouse's pension text says "קצבת פנסיה", as the client's text does (the old spouse text said only "פנסיה"). The options of the spouse's deposits question are those of the client's question, except the last one: "לא הפקיד/ה" in place of "לא הפקדתי". Every option text is within the limit of its control (20 characters for a button, 24 for a list row).
Alternative considered for the spouse questions: keep the follow-on and add the word ("ובן/ת הזוג, האם עבד/ה כשכיר/ה?"). Rejected: the owner asked that the question start with "האם", and a full sentence is also clear when the client reads it alone, for example in the answers tab or in the PDF file.

The three questions about rent and the questions about income from abroad, a sale of an asset and other income each get a second text for a married client, as the tax credits question has. Each stays one question with its key (`rent_income`, `rented_apartments`, `lives_in_rent`, `income_abroad`, `asset_sale`, `other_income`): the owner asked for joined questions (2026-12-20), and each answer decides the same document types for either person. So seven questions have two texts. The two rent follow-up questions address the couple in the plural ("השכרתם", "אתם גרים"), because the question before them asked about both. The follow-up `other_income_details` is free text, so the client writes there whose income it was.

The topics of the new questions, as the summary, the answers tab and the PDF file show them:

| Key | Topic |
| --- | --- |
| `worked_as_employee` | עבודה כשכיר/ה |
| `spouse_worked_as_employee` | עבודה כשכיר/ה של בן/ת הזוג |
| `received_pension` | קצבת פנסיה |
| `spouse_received_pension` | קצבת פנסיה של בן/ת הזוג |
| `spouse_own_business` | עסק עצמאי או שותפות של בן/ת הזוג |
| `spouse_self_employed_deposits` | הפקדות כעצמאי/ת של בן/ת הזוג |
| `spouse_private_life_insurance` | ביטוח חיים פרטי של בן/ת הזוג |
| `spouse_securities_investments` | השקעות בניירות ערך של בן/ת הזוג |
| `spouse_grants` | מענקים של בן/ת הזוג |

**7. Each document type is wanted by the answers about it, for both persons.**

| Document type | Wanted by "yes" (or the named options) to |
| --- | --- |
| `ar_form_106` | `worked_as_employee`, `spouse_worked_as_employee` |
| `ar_pension_106` | `received_pension`, `spouse_received_pension` |
| `ar_business_books`, `ar_withholding_857`, `ar_ni_payments` | `own_business`, `spouse_own_business` |
| `ar_pension_provident` | `pension` or `both` in `self_employed_deposits`, `spouse_self_employed_deposits` |
| `ar_study_fund` | `study_fund` or `both` in `self_employed_deposits`, `spouse_self_employed_deposits` |
| `ar_life_insurance` | `private_life_insurance`, `spouse_private_life_insurance` |
| `ar_form_867` | `securities_investments`, `spouse_securities_investments` |
| `ar_foreign_broker_report` | `securities_investments`, `spouse_securities_investments`, `income_abroad` |

The existing rule then marks a type as not needed when none of its answers wants it. No code changes there.

**8. The topics of the PDF file.**
The first topic takes the four work and pension keys in list order, and its title becomes "מצב משפחתי, עבודה ופנסיה". The topic "עסק עצמאי" takes the four business and deposits keys in list order. The topic "ביטוח לאומי וביטוח חיים" takes the new life insurance key after the client's one. The topic "השקעות, חו"ל ומכירת נכסים" takes the new securities key after the client's one. The topic "זיכויים ומענקים" takes the new grants key after the client's one. Every question still has exactly one topic.

**9. One sentence of the instructions changes.**
In `action_1_clarify.md`, the special case of `ar_pension_106` loses the sentence about salary and pension asked together. In its place: a "כן" to the pension question means there is a Form 106 from a pension payer, so the agent asks only which bodies pay. The rest of that paragraph (one item per payer, the item name, the download from the tax authority site) stays. The rule about the work question in the same section already says "ask only at whom". The other sections are searched for a text that treats the business answer as an answer about both spouses.
Alternative considered: leave the sentence. Rejected: it would tell the agent to ask a question the client has already answered.

**10. No migration of stored answers.**
A stored answer to a combined work-or-pension question stays in the database and counts nowhere. A stored answer to the business question counts as the client's own (decision 2). A client with an open questionnaire gets the new questions as the next questions, because they are the first due questions without an answer. A client who already approved the summary keeps the approval and the settled document list; the tool that finishes the collection refuses until the new questions have an answer, so the agent asks them in the document stage.
Alternative considered: copy every stored "לא" to the new keys. Rejected: only test clients exist, a stored "כן" cannot be split, and a half migration is harder to reason about than none.

**11. The stored AI test cases are updated by hand.**
`evals/cases/planner.json` holds the old key in about 30 stored states of annual report cases. In each state, a "yes" becomes "yes" to the work question and "no" to the pension question, unless the case is about a pension. A stored thread that holds a question sent by code gets the new text of that question. A state of a married client that is past the business question, the life insurance question, the securities question or the grants question also gets an answer to the spouse question after it. One case is added for the new behaviour (work yes, pension no: the agent asks at which employers and does not ask about a pension). The code-judged checks run for free; a paid run needs the owner's yes.

**12. A text too long for a control is sent as a numbered text.**
WhatsApp allows 1,024 characters in a message with buttons, a list or a form (`CONTROL_BODY_MAX`). With 28 questions the longest summary is 1,280 characters, and the summary is sent with two buttons. A refused message with buttons is an error, and nothing else sends the summary, so that client would wait forever. So the function that builds the message (`askWith` in `questionMessage.ts`) uses a control only when the whole text, with the agent's reply before it, has at most 1,024 characters. A longer text goes out as a plain text with the answers numbered under it (`numberedText`, the path a missing control already takes). Nothing changes on the way in: a message with offered answers and no control is already read by its numbers or by the exact text of an answer, and anything else goes to the agent.
The rule is written for every control and applies in practice only to the summary: the longest question text has under 150 characters.
A plain text may hold 1,600 characters (`WHATSAPP_BODY_MAX`). The longest summary with its numbered answers has about 1,340, so it always fits. The agent's reply before the summary (up to 300 characters) is limited to the room that is left under 1,600 (`replyMax`); before this change it was limited to the room under 1,024, which for a long summary was zero.
Alternatives considered: shorter topic names or one line for a client and a spouse. Rejected: the summary would be harder to read for every client, and the next added question would bring the problem back. Cutting the free texts shorter than 80 characters. Rejected: it saves at most 240 characters and hides what the client wrote. Two messages (the summary, then the buttons). Rejected: the two can arrive in the wrong order, and a second message costs more code than a path that already exists.

## Risks / Trade-offs

- [The questionnaire is longer: 14 questions at least, 28 at most] → Each new question is one tap. In return the agent asks one question less after the summary, and that question cost a model call.
- [The list now differs from the office's list: seven questions are split or added, and 23 texts open with another word] → The spec says so, with the date of the owner's decision. The office reads the answers in the tab and in the PDF, where the questions about the client and about the spouse stand next to each other.
- [A married test client who answered "כן" to the business question because of the spouse's business now has that answer counted as the client's own] → Only test clients exist. The answer can be corrected in the conversation, or the test client can be enrolled again.
- [A test client who approved the summary before the change is asked the new questions by the agent, in the agent's own words, before it can finish] → Only test clients exist. A test client can be reset or enrolled again.
- [The agent may still ask about a pension out of habit] → The sentence that told it to ask is removed, the planner input shows the pension question as answered, and one AI test case covers it. Only a paid run or a phone check can prove it.
- [A client with a very long summary gets no buttons and must type "1" or "הכל נכון"] → Only a client who marks almost every option of every question. The text under the summary says how to answer, and any other wording goes to the agent, which records the approval.
- [The planner's step limit of 60 leaves one step of room: 28 questions + 26 document types + 5 = 59] → Enough for this change. A list of 30 questions needs a higher limit.
- [The instructions change, so the cached system instructions are written once more] → One cache write per agent type. No lasting cost.

## Migration Plan

1. Deploy. No database migration and no WhatsApp step.
2. Roll back by deploying the previous version. Answers stored under the nine new keys then count nowhere, in the same way old answers count nowhere now.
3. `annual-report-questionnaire` is archived before this change, so the deltas apply on top of its requirements.
