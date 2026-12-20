## Why

In the phone test of 2026-12-17 the client chose two tax credits and added nothing. The agent still saved an added text: "הלקוח סיים תואר ותרם לעמותה." This sentence only repeats the two chosen options, and it talks about the client in the third person. It showed in three places: the summary the client approves, the answers tab and the PDF file.

Two things are wrong. The summary holds text the agent wrote, while the client is asked to approve the client's own answers. And the saved added text is not what the client added.

## What Changes

**1. The summary message (code)**

- A question with offered answers shows only the chosen options. Today: "עבודה כשכיר/ה או פנסיה: כן - אינטל, טבע". After the change: "עבודה כשכיר/ה או פנסיה: כן".
- The three questions with no offered answers (the other tax credit, the other income, the note to the advisor) keep their text in the summary. There the text is the whole answer. A long text is still shortened, as today.

**2. The added text the agent saves (instructions)**

Two rules are added, in the two places that tell the agent what to write in the added text:

- A text that only repeats the chosen options is not an addition. The added text stays empty.
- An addition is written short, in the client's own words. Never a sentence about "the client".
- The answer of a question with no offered answers is written in the client's own words too. The check of 2026-12-19 on a stored test client found "הלקוח ובת זוגו עברו דירה השנה." saved as the note to the advisor, and this text does show in the summary.

Each place also gets one example of each kind: two chosen tax credits with nothing more give an empty text; "כן, אני שכיר באינטל ובטבע" gives "אינטל, טבע".

The two places:

- The section `intake_questions` of the annual report agent's system instructions, the rule "רשום כל תשובה שיש בהודעה".
- The description of the field `answer` of the tool `record_client_answer_to_intake_question`.

**What stays the same**

- The stored answer keeps the added text in full. The answers tab and the PDF file go on showing it. The agent goes on reading it when it works out the documents (an employer or a fund the client named).
- The code check of the tool. Code cannot judge wording, so the two rules depend on the agent following its instructions.
- The texts of the questions, the buttons of the summary, and the rule that "no" answers are left out.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `questionnaire-conversation`: the requirement "The client approves a summary" - what a line of the summary holds. This capability is introduced by the change `annual-report-questionnaire`, which is built and not archived yet, so it is not under `openspec/specs/` today.

No requirement changes for the added text. The requirement of the tool (`intake-questions`, in the delta of `annual-report-questionnaire`) already says: "what the client added beyond the options; empty when nothing". The two rules make the instructions sharper so the agent meets it.

## Impact

- Code: the function that writes the summary text (`summaryText` in `src/agents/annualReport/questionnaire.ts`) and its unit tests.
- Instructions: `src/agents/annualReport/prompt/intake_questions.md` and the field description in `src/agents/annualReport/tools/recordAnswer.ts`. The two stored copies of the instructions in `tests/fixtures/` are refreshed.
- AI tests: only a paid run can prove that the agent obeys the two rules. It runs only with the owner's yes. Without it, the proof is the phone check.
- Database, WhatsApp templates, the answers tab, the PDF: no change.
- Documentation: `docs/agents.md`, the Notion page "Annual report questionnaire", and the page "Extra text per question".
- Order: `annual-report-questionnaire` is archived first, then this change. Its delta changes a requirement that the first change adds.
