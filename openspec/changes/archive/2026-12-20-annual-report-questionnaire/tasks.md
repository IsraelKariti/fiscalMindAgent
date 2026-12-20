## 1. Check WhatsApp before building on it

- [x] 1.1 Write `scripts/createQuestionContents.ts` (two buttons, list of four, form; finds an existing content by name, else creates it). With the owner, send one buttons message and one list message from a test number to the owner's phone, tap both, and save the real webhook payloads as fixtures in `tests/fixtures/`. Verify: the fixtures name the fields of a button tap and of a list tap, and a body with a line break arrived correctly
- [x] 1.2 Build one form by hand in Meta (National Insurance), send it through the form content in an open window, fill it, save the reply payload as a fixture. Verify: the fixture shows the chosen ids and whether the token comes back; write the result in design.md. If WhatsApp refuses the form, stop this task only and tell the owner

## 2. Questions and rules

- [x] 2.1 Rewrite `annualReport/questions.ts`: the twenty-one questions with keys, the office's texts, texts without the spouse, kinds, options, due conditions, decided document types. Verify: `tests/questionnaire.test.ts` checks the order, the text limits (20 / 24 / 30), no money amount, no reuse of an old key
- [x] 2.2 Write `annualReport/questionnaire.ts`: `dueQuestions`, `questionnaireStep`, `readTap`, `matchTyped`, `matchNumbers`, `summaryText`. Verify: unit tests for every scenario of `questionnaire-conversation` that needs no database, and the longest summary is under 1,024 characters
- [x] 2.3 Write `settlementOf(answers)` by the table in `intake-questions`. Verify: a unit test per table row, plus "only the spouse was an employee", and every type except `ar_other` is either in the table or in the list of four

## 3. Database

- [x] 3.1 Migration: the new columns on `client_answers`, `clients`, `messages`, the new trigger value, `wa_question_forms`, `wa_question_contents` with the SIDs from 1.1. Verify: `npm run db:migrate` on the local database, then `npm run test:db`
- [x] 3.2 Update `db/types.ts` and the queries (`clientAnswers.upsert` with options and source, `messages.insertDraft` / `insertInboundIfNew` with the question key, the approval, the forms table). Verify: database tests cover a replaced answer and a removed `needs_fix`

## 4. Sending

- [x] 4.1 `scheduleQuestionnaireMessage`: picks the control (buttons, list, form, numbered text, plain text), fills the variables, stores the offered options. Verify: unit tests for each control and for "no form registered" and "form out of date"
- [x] 4.2 Send worker: check the 24-hour window for a question, fall back to the numbered text when WhatsApp refuses the form, and skip the approval for fixed text in review mode. Verify: worker tests for a closed window, a refused form and both review cases
- [x] 4.3 Draft analytics and the reminder junction know the trigger `questionnaire`. Verify: the analytics tests still pass, and a weekly reminder is scheduled 7 days after a question

## 5. Receiving

- [x] 5.1 `onInboundWhatsApp`: read a list tap and a form reply, store readable Hebrew text and the question key on the message. Verify: tests with the fixtures of 1.1 and 1.2
- [x] 5.2 `answerFromTap` in the inbound hook: store the answer, write the trace step, send the next message; nothing sent while a free text waits; a double delivery does nothing. Verify: database tests for a tap, an old tap, a double tap, a typed "כן", numbers, conflicting form marks
- [x] 5.3 The intro's three buttons: start, later, decline, and the annual report's acknowledgement with no document list. Verify: `tests/clientDecline.test.ts` gets the new cases and the capital cases do not change
- [x] 5.4 `approveQuestionnaire`: approval time, settled documents, thank-you message with the advisor's details, planner run requested. Verify: a database test from "הכל נכון" to the settled list

## 6. The planner

- [x] 6.1 `record_client_answer_to_intake_question` with `option_ids` and its checks, the `summary` key included. Verify: unit tests for every refusal in the spec
- [x] 6.2 New tool `ask_next_questionnaire_question`; tool names, order and step groups. Verify: `tests/annualReportTools.test.ts` and `tests/collectorProfile.test.ts` with eighteen tools
- [x] 6.3 The gate on document tools while the questionnaire is open, the finishing check, the next-step texts, `maxSteps` 60. Verify: tests for an early list change, an early file, a finish without approval
- [x] 6.4 The INTAKE QUESTIONS AND ANSWERS section (kinds, options, states, summary state) and the thread lines of questions and taps. Verify: `tests/plannerInputLayout.test.ts`, and the section order is unchanged
- [x] 6.5 Update the prompt sections named in design.md, decision 8. Verify: `tests/promptSections.test.ts` passes and `tests/capitalPins.test.ts` passes with no change to its pins
- [x] 6.6 Update the annual report AI test cases and add new ones: several marks in words, several answers in one message, unclear answer, question in the middle, document question, correction at the summary, approval in words, "not now", prize in the other income answer. Verify: `tests/annualEvalCases.test.ts` passes
- [ ] 6.7 Ask the owner before the paid run of these cases with the configured models. Verify: the report, or the owner's decision to skip it, is written here

## 7. The workspace

- [x] 7.1 Answers endpoint and view: due questions only, options, source, approval state. Verify: unit tests for the scenarios of `client-answers-tab`
- [x] 7.2 `AnswersCard.tsx`: option chips, quote, "tap" / "from the client's text", follow-up questions under their main question, the header with the state. Verify: a headless browser check with a client in each of the four states
- [x] 7.3 Conversation timeline: offered answers under a sent question. Verify: a timeline test and the same browser check
- [x] 7.4 A type nobody asked about carries the note "לא נשאל בשאלון" and counts as settled by the questionnaire. (The documents card already hides every "not required" line the questionnaire settled, for every agent type, so the note is not seen there.) Verify: `tests/notRequiredSource.test.ts`

## 8. The forms

- [x] 8.1 `questionFormDefinition(formKey)` and its hash. Verify: a unit test compares the options of the three forms with the question list and checks Meta's limits
- [x] 8.2 Admin endpoints and the "טפסי וואטסאפ" tab on the annual report's admin page: definition to copy, id per business account, out-of-date mark, audit entry. Verify: tests for a refused non-admin, and a browser check

## 9. The advisor's phone

- [x] 9.1 Read the phone in `fetchUsers`, store it on the advisor, show it in the thank-you message when present. Verify: `tests/taxAdvisor.test.ts` with and without a phone

## 10. Documents and finish

- [x] 10.1 Update `docs/pipeline.md` (the new junction and its named functions) and `docs/agents.md`. Verify: every new step in the code is in the table
- [x] 10.2 Run `npm run typecheck`, `npm test`, `npm run test:db`. Verify: all pass
- [x] 10.3 Owner: approve the new `annual_report_intro` (text of question 0, three buttons) in Twilio and give the SID; seed it. Verify: the local database holds the template
- [x] 10.4 Owner: create and publish the three forms in Meta and enter their ids. Verify: the admin tab shows all three as registered
- [ ] 10.5 Live check on the dev stack with a test client, step by step with the owner: only taps; only free text; a mix with a question in the middle; a correction at the summary. Verify: the answers tab matches each conversation, and the agent asks for the right documents after "הכל נכון"

## Archived

Archived 2026-12-20 at the owner's request. The unticked tasks above are steps of the owner (a paid AI test run that needs a yes, checks on a phone); they were not done before the archive.
