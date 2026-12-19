## Context

See `proposal.md` for the reason. The facts that shape the change:

- One function writes the summary: `summaryText` in `src/agents/annualReport/questionnaire.ts`. For each line it calls `answerTextHe` with the chosen options and the answer's text, cut at 80 characters (`SUMMARY_TEXT_MAX`).
- `answerTextHe` has four other callers. They write the readable answer that is stored (`client_answers.answer`) and shown in the trace steps. These must not change.
- An answer to a question with offered answers always has at least one chosen option: `judgeRecordAnswer` refuses it otherwise. So such a line is never empty when its text is left out.
- A tapped answer has no text at all. Only an answer the agent read from the client's own words can have one.
- `replyMax` computes the room left beside the summary from the same function, so it follows the shorter text by itself.
- The agent learns what to write in the added text from two places: the rule "רשום כל תשובה שיש בהודעה" in the section `intake_questions`, and the description of the field `answer` of the tool. Both already say "empty when nothing was added". Neither says that repeating the options is not an addition, and neither says in whose words to write.
- `judgeRecordAnswer` only trims the added text and cuts it at 1,000 characters. It does not look at the wording.
- Two tests compare the instructions with stored copies: `tests/promptSections.test.ts` (`tests/fixtures/systemPrompt/annual_report_assistant.txt`) and `tests/plannerInputLayout.test.ts` (`tests/fixtures/plannerInput/annualReport-system.txt`, refreshed with `UPDATE_PLANNER_INPUT_PINS=1`).

## Goals / Non-Goals

**Goals:**

- The summary shows the chosen options of a question with offered answers, and nothing the agent wrote.
- A question with no offered answers keeps its text in the summary.
- The agent saves an added text only when the client added something, and in the client's words.

**Non-Goals:**

- No change to `answerTextHe`, to the stored answer, to the answers tab or to the PDF.
- No code check of the wording of the added text.
- No cleaning of added texts that are already stored. There are only test clients.

## Decisions

**1. The summary change is made inside `summaryText`, not in `answerTextHe`.**
`summaryText` passes an empty text for a question of kind `one` or `several`, and the shortened text for a question of kind `text`. `answerTextHe` has four other callers that need the text, so it stays as it is.

**2. The kind of the question decides, not the content of the text.**
Alternative considered: keep the text when it holds something new (an employer name) and drop it when it only repeats the options. Rejected: code cannot tell the two apart, and the user decided that this text does not belong in the summary at all.

**3. The 80-character cut stays for the three free-text questions.**
The summary must fit a WhatsApp message with buttons (1,024 characters), and the existing test of the longest summary keeps guarding it.

**4. The two wording rules go into both places, with the same meaning.**
The section explains the rule in Hebrew with two examples. The field description says it in one English line, because the agent reads the field description at the moment it fills the field. Alternative considered: only the section. Rejected: in the phone test the agent had the "empty when nothing" rule in both places and still wrote a sentence, so the rule must be explicit where the field is filled.

**5. No code check for the wording.**
Alternative considered: code drops an added text that starts with "הלקוח". Rejected: it catches one wording only, and it can drop a real addition ("הלקוח שלי בחו"ל משלם לי"). The summary change already keeps this text away from the client.

**6. No new requirement for the added text.**
The tool's requirement already says "what the client added beyond the options; empty when nothing". The two rules are instructions that make the agent meet it.

**7. A new change, archived after `annual-report-questionnaire`.**
The summary requirement lives in that change's delta, which is not under `openspec/specs/` yet. Alternative considered: edit that change's delta directly. Rejected: that change is built and tested as written, and a separate small change keeps the decision and its date visible.

## Risks / Trade-offs

- [The client wrote a detail and does not see it in the summary, so the client may think it was lost] → The detail is used right after the approval: the agent's instructions (section `action_1_clarify`) tell it to add the document with that name ("טופס 106 - אינטל") and not to ask for it again. This path was not checked on a phone yet; task 4.1 covers it. The office sees the detail in the answers tab and in the PDF.
- [A correction that only adds a detail brings a second summary with the same text] → Accepted. The agent may write one short sentence before the summary, as today.
- [The agent may not follow the two rules every time] → The summary no longer shows the added text, so the client never sees a bad sentence. The office may still see one in the answers tab or in the PDF. A paid AI test run can measure it, with the owner's yes.
- [The agent may now leave out a real addition, to be safe] → The example "אינטל, טבע" in the same rule shows what must still be saved. The phone check covers this case.
- [The system instructions change, so the stored prompt cache is rebuilt once] → A one-time small cost on the first call after the deploy.
