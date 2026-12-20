## Why

The accountant's office (Arie Rotem) wrote a specification for the annual report agent: a short WhatsApp questionnaire of about 14 fixed questions, one per message, answered with one tap, with a summary the client approves. Today the agent asks 17 long questions in its own words, 2-3 per message, with no buttons, and the planner (an AI call) runs for every reply.

Source: "אפיון שאלון וואטסאפ לסוכן דוחות שנתיים - שלב א'", December 2026.

## What Changes

- **BREAKING** The 17 intake questions are replaced by the office's list: 14 main questions, their follow-up questions, and one closing question ("anything else the tax advisor should know?"). New stored keys; answers to the old keys stay in the database and are no longer shown.
- Every question is sent by code, in the office's fixed wording, one per message, with buttons (up to 3 options), a list (one answer out of 4) or a WhatsApp form with checkboxes (several answers).
- Branching: spouse questions only for a married client; follow-up questions only after "yes".
- A tap is recorded by code and the next question leaves at once, with no AI call.
- **Free text is always a valid answer.** The client may ignore the buttons, answer several questions in one message, ask a question in the middle, or correct an earlier answer. The planner reads the text, records every answer it holds, and code sends the next open question. When the answer is not clear, the same question is asked again with its buttons.
- After the last question code sends a summary with "הכל נכון" / "צריך לתקן". A correction leads to a new summary.
- After "הכל נכון" code sends the thank-you message with the tax advisor's details, marks the document types the answers rule out as not required, and the agent goes on to collect documents in the same chat, as it does today. (Decision of the owner, 2026-12-16; the office's document leaves documents to a later stage.)
- The answers tab shows the questionnaire: each question the client was due, the chosen options or the free text, the client's own words, how it was answered, and whether the client approved the summary.
- The intro template gets the office's text and three buttons: "בוא נתחיל" / "אחר כך" / "אל תכינו לי דוח".
- A number whose WhatsApp Business Account has no form registered gets the same question as a numbered text, so the questionnaire never waits for Meta.

Not in this change (a second change, after this one):

- The PDF of the questionnaire and its upload to the client's monday item (section 6 of the document).
- Writing the answers into the fields of the office's monday questionnaire board, and the "שלח שאלון" trigger. Both need the board's column list from the office.
- Deleting an identity card photo or a password a client sends (section 3, rule 7). In this change the agent asks the client not to send them; a stored file is not deleted.

## Capabilities

### New Capabilities
- `questionnaire-conversation`: how the fixed questionnaire runs on WhatsApp: one question per message, the three answer controls, taps, free text, corrections, branching, the summary and its approval, the pause and the continuation, and the passage to the documents.
- `whatsapp-question-forms`: the WhatsApp forms with checkboxes: which questions use one, how an admin registers a form per WhatsApp Business Account, and what happens when none is registered.

### Modified Capabilities
- `intake-questions`: the question list, the answer-recording tool (chosen options beside the text), what a stored answer holds, how documents are decided from the answers; the rule about the first free-form message is removed.
- `client-answers-tab`: the cards show due questions only, the chosen options, the way the answer was given and the approval of the summary.
- `annual-report-planner-tools`: an eighteenth tool that replies and asks the next question; tools that change the document list wait for the approved summary; more steps per run.
- `annual-report-agent`: the fixed tool list has eighteen tools; the list of rare cases no longer holds what the questionnaire asks.
- `weekly-reminder`: a tap on an answer is handled by code and starts no planner run.
- `client-decline`: the annual report's decline button and the acknowledgement while the questionnaire is open.
- `whatsapp-templates`: the annual report intro's text and its three buttons.
- `admin-message-review`: a fixed question needs no approval.

## Impact

- Code: `src/agents/annualReport/` (questions, prompt sections, tools, answers view, new questionnaire module), `src/agents/declarationOfCapital/` (inbound hook, plan.ts, reminder junction, decline), `src/webhook/onInboundWhatsApp.ts`, `src/twilio/`, the send worker, the conversation timeline and the answers tab in `web/`.
- Database: new columns on `client_answers`, `messages` and `clients`; one new table for the registered forms.
- Twilio: three reusable message contents (two buttons, a list of four, a form) that need no approval; the intro template, which does.
- Owner steps: approve the new intro template in Twilio; create the three forms in Meta and register their ids.
- Capital declaration agent: no change. Its prompt and tools stay pinned by `tests/capitalPins.test.ts`.
- AI tests: the annual report planner cases change. A paid run needs the owner's yes.
