## Context

See proposal.md for the motivation. What shapes the approach:

- The annual report type runs on the shared engine in `src/agents/declarationOfCapital/` through `ANNUAL_REPORT_PROFILE`. Its follow-ups are already written by code (`weeklyReminder.ts`, `planNextMessage`), and the planner runs only when something waits for an answer.
- The questions today live in `annualReport/questions.ts` (text + `decides`). Answers live in `client_answers` (one row per client and question: `answer`, `quote`, `message_id`). The planner asks and records; a tab shows them (`AnswersCard.tsx`).
- Inbound WhatsApp: `onInboundWhatsApp` stores the message, then calls `collectorAgentDefinition.onInboundMessage`: one-time code → screening → decline button → `requestReplan`. Only `ButtonPayload` is read from the webhook.
- Outbound: `scheduleDraftMessage` → send worker → `planAfterDelivery` (schedules the weekly reminder). The worker sends a Twilio content when `wa_content_sid` is set, without checking the 24-hour window, because until now every content was an approved template.
- Twilio facts, read 2026-12-16 in its docs:
  - `twilio/quick-reply`: 3 buttons in an open window without approval; title up to 20 characters; titles, ids and body may be variables; the tap arrives as `ButtonPayload` + `ButtonText`.
  - `twilio/list-picker`: up to 10 rows, row text up to 24 characters, all texts may be variables, open window only, no approval exists for it. The docs do not name the webhook fields of a row tap.
  - `twilio/flows` needs an approved template even in an open window. `whatsapp/flows` points to a form made in Meta (`flow_id`), and its docs say `flow_id` may be a variable "in-session without approval". The reply arrives as `InteractiveData`.
  - Meta's checkbox group: 1-20 options, option text up to 30 characters.

## Goals / Non-Goals

**Goals:**
- Code owns the order, the wording and the controls. The AI only reads free text.
- One pure module holds the questionnaire rules, so the app, the tab, the planner prompt and the AI tests read the same rules.
- Nothing waits for Meta: the questionnaire works on the day of the deploy, with numbered texts instead of forms.

**Non-Goals:**
- A questionnaire engine an accountant can edit. The list stays in code.
- Buttons for the capital declaration agent.
- The PDF, the monday questionnaire board, deleting sensitive files (see proposal.md).

## Decisions

### 1. Code asks, the planner reads only free text
A tap has one meaning, so it needs no model: it is stored and the next question leaves in about a second, at no cost. A typed text that equals an offered option counts as a tap too.

Everything else goes to the existing planner, not to a new small AI call. The planner already has the screening, the quote check, team questions, future reminders, the decline in words, file handling, the trace and the test harness. A new call would need all of these again.
*Cost of this choice:* a free-text reply costs one planner run, as every reply costs today.

### 2. The next step is computed, not stored
New pure module `src/agents/annualReport/questionnaire.ts`:

- `dueQuestions(questions, answers)`: the questions that are due, from the conditions in the list.
- `questionnaireStep(answers, approvedAt)`: one of `ask(key)`, `summary`, `ask_correction`, `approved`.
- `readTap(payload)`, `matchTyped(question, text)`, `matchNumbers(question, text)`.
- `summaryText(...)`, `questionText(question, married, year)`.

Only three things are stored: the answers, the approval time, and on each message which question it asked or answered. A pause, a crash or a correction therefore needs no repair: the step is computed again from the answers.
*Alternative:* a "current question" column. Rejected: it can disagree with the answers.

The summary is handled as a question with the key `summary` and the options `all_correct` and `needs_fix`. `needs_fix` is stored as an answer and is removed when a correction is recorded, which makes the next step a new summary. `all_correct` sets `clients.questionnaire_approved_at`.

### 3. Data (migration 104 or the next free number)
- `client_answers`: add `option_ids TEXT[] NOT NULL DEFAULT '{}'`, `free_text TEXT` (what the client wrote beyond the options, or the whole answer of an open question), `source TEXT` (`tap` | `text`, NULL on old rows). `answer` keeps the readable Hebrew text. `quote` keeps the client's words; for a tap it is the option text.
- `clients`: add `questionnaire_approved_at TIMESTAMPTZ`.
- `messages`: add `question_key TEXT` (both directions) and `offered_options JSONB` (outbound).
- `messages_plan_trigger_check`: add `questionnaire`. Draft analytics skip it, as they skip `weekly_reminder`.
- New `wa_question_forms (waba_id, form_key, flow_id, definition_hash, updated_at)`, primary key `(waba_id, form_key)`.
- New `wa_question_contents (kind, content_sid)`, seeded with the three reusable contents.

All question keys are new, so an old free-text answer can never be read as a chosen option.

### 4. Three reusable Twilio contents
`questionnaire_two_buttons`, `questionnaire_list_of_four` and `questionnaire_form`, with the body, the option texts and the ids as variables. Every buttons question has two options and every list question has four, so three contents cover the whole list. They need no approval. `scripts/createQuestionContents.ts` creates them once and prints the SIDs; the migration seeds them. Dev, sandbox and production share one Twilio account, so the same SIDs serve all three.
*Alternative:* one content per question. Rejected: about twenty Twilio objects to keep equal to the code.

A tap's id is `q:<question key>:<option id>`, so a tap names its question even when it is an old one. A form's `flow_token` holds `q:<question key>`; if Twilio does not return it, the question comes from the replied-to message id, and if that is missing too, from the last sent question that uses this form.

### 5. Forms per WhatsApp Business Account, with a text in their place
A form id belongs to one business account, and an accountant may have their own (`wa_business_accounts`). The account of a client is the accountant's own, otherwise `TWILIO_WABA_ID`. The admin registers ids on a new "טפסי וואטסאפ" tab of the annual report's admin page (`#/agents/annual_report_assistant`): one card per form, Hebrew, right to left.

`questionFormDefinition(formKey)` builds Meta's JSON from the question list. Its hash is stored with the id. When the code's hash differs, the registered form counts as out of date and the numbered text is sent, so a client never sees options the code does not know.

### 6. A question is sent through the normal draft and send worker
`scheduleQuestionnaireMessage` calls `scheduleDraftMessage` with no delay and the trigger `questionnaire`. This keeps the pause, admin pause, kill switch, failed-send retry and the weekly reminder after delivery. Two changes there:
- `windowRequired`: the worker checks the 24-hour window also for a content that is not an approved template (a row with `question_key`). Closed window → not sent, and the junction schedules the reminder.
- `preApproved`: a message with only fixed text is stored with `review_status = 'approved'` when review mode is on.

The thank-you message is sent directly, like the closing message (`sendWhatsAppTextAndRecord`).

### 7. The junction of an inbound message
In `onInboundMessage`, for a profile with a questionnaire, after the one-time code and before the screening:

1. `decline` payload or button text → `handleClientDecline` (as today, before the planner).
2. `start` → send what is due. `later` → a fixed confirmation; the weekly reminder follows from its delivery.
3. A tap, a typed option or option numbers, with no file → `answerFromTap` under the client lock: store, then send the next message, unless `queuedReplanUntil` says a free text waits.
4. Anything else → screening → `requestReplan`.

A tap skips the AI screening: its content is one of our own option ids, checked against the list, and the typed text equals one of our own texts. After the approval, a tap on an old question is not handled in step 3: it goes to the planner, whose thread shows which question the tap answered, because the document list must change with it.

### 8. The planner's part
- New ending tool `ask_next_questionnaire_question(reply_before_question, reasoning)`. The model writes at most a short reply, code adds the question. So the wording stays the office's, and the question always has its control.
- `record_client_answer_to_intake_question` gets `option_ids`.
- One gate in `standaloneStep.ts`: while the questionnaire is open, the calls of the groups `list`, `files` and `download`, and the finishing call, are refused.
- Prompt sections changed: `opening`, `goal`, `intake_questions`, `household`, `action_1_clarify`, `action_3_end_run`, `message_wording`, `professional_background`, `hard_limits`, `reply_contract`. The main changes: two stages (questionnaire, then documents), the model never writes a questionnaire question itself, and the details the office left out (which employers, pension or salary, which bank) are asked in the document stage.
- `maxSteps` 50 → 60 (21 questions + 26 types + 5 = 52).

### 9. Settling the documents at the approval
`settlementOf(answers)` is pure and returns the types to mark as not required, each with the question and answer that decided it. `approveQuestionnaire` (called by the tap and by the planner path) stores the approval, applies the settlement with `clientDocuments.resolveNotRequired`, writes the audit and trace steps, sends the thank-you message, and requests a planner run. The evidence of a settled line is `{source: 'form', question, quote}`, the shape the capital questionnaire already writes; for the four types no question covers it is `{source: 'not_asked'}`, shown as "לא נשאל בשאלון". The documents card shows a "not required" line only when the accountant marked it by hand, for every agent type, so these lines appear in the admin's count of lines the questionnaire settled, not on the card.

Positive answers are not turned into documents by code: "yes, I was an employee" does not say how many employers.

### 10. The advisor's phone
`fetchUsers` also asks monday for `phone` and `mobile_phone`, and `StoredTaxAdvisor` gets an optional `phone`. Existing clients get it from the existing "read advisors again" button.

### 11. Pronoun and spouse wording
Each household question has the office's text and a second text without the spouse. `dueQuestions` knows the family status before any of them is asked, because it is question 1.

## Risks / Trade-offs

- [The webhook fields of a list tap and of a form reply are not in Twilio's docs] → Checked 2026-12-16 with a real phone: a button sends `ButtonPayload` (our id) and its text as `Body`; a list row sends `ListId` (our id), `ListTitle` (its text) and our id again as `Body`, so the stored text is taken from `ListTitle`. A form sends `InteractiveData` (`flowResponse` with the choices, our form key and our token) and an empty `Body`, so code writes the readable text. Plan: task 1.1 sends one of each from a test number and stores the real payloads as test fixtures before any parser is written.
- [Twilio may refuse a form in an open window without approval, or Meta may ask for a verified business] → Checked 2026-12-16: Meta published the form, it was delivered in an open window without approval, and the reply came back. Plan: task 1.2 checks it with one form. If it fails, the numbered text stays in use and the owner decides about a template approval. No other task depends on it.
- [A line break inside a Twilio variable may be refused] → Checked in 1.1: accepted. If refused, a reply of the model is sent as its own text before the question.
- [A tap and a text arrive together] → The client lock orders them. A tap never sends while a free text waits, so the client gets one question.
- [Four document types are no longer asked about: Form 161, fund withdrawals, the equity certificate, the bank account] → Owner's decision, 2026-12-16: follow the office's list, no extra question. The agent opens them when the client mentions them.
- [The grants question's wording is not final in the document] → The text is in one place; a text change needs no migration. An option change needs the form to be updated in Meta; until then the numbered text is sent.
- [A long summary] → WhatsApp allows 1,024 characters with buttons. Free texts are shortened to 80 characters each, and a test builds the longest possible summary.
- [The planner answers in free text and forgets the question] → `send_free_text...` stays allowed, because "not now" needs a message without a question. An AI test covers it, and the weekly reminder is the safety net.

## Migration Plan

1. Create the three contents with the script; put their SIDs in the migration.
2. Submit the new `annual_report_intro` with three buttons in Twilio. The text names the tax year twice, and the second place is its own variable (`{{4}}`): nothing in the docs of Meta or Twilio says that one variable may appear twice. Its SID goes to the template seed that is still open from `annual-report-weekly-reminders` (no intro for this agent is seeded yet).
3. Deploy. Forms are not registered, so questions with several answers go out as numbered texts.
4. Create the three forms in Meta from the admin page's definitions, publish them, enter their ids.

Clients already in the middle get the new questionnaire at their next message. Documents already settled for them stay settled.

Rollback: deploy the previous version. The new columns are additive, and the old answers are untouched.

## Open Questions

- The final wording and options of the grants question (the office says "to be detailed later"). The plan uses the text in the document.
