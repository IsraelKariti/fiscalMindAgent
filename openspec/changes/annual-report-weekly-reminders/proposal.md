## Why

After every message it sends, the annual report agent asks the AI to write the next reminder and to pick its date. The owner wants one week to be the default, with a fixed message that code sends. The AI should work only when there is something to answer, and it should move the next reminder only when there is a specific reason, such as a client who asks "remind me in 2 weeks".

## What Changes

For the annual report agent only. The capital declaration agent does not change.

- **Weekly reminder by code.** 7 days after the last message the agent sent, if the client did not write, code sends a fixed WhatsApp text. It repeats every week until the client writes, the collection ends, the client is paused, or the due date passes. No AI call.
- **Fixed text.** The reminder is the approved template `annual_report_update`: a greeting, the office name, "we would like to continue collecting the documents for the annual report", "reply when it suits you". It names no documents.
- **The agent can move the next reminder when there is a specific reason.** While it answers the client, it may give a date for the next reminder and the reason, for example "remind me in 3 days" or "the bank sends it in two weeks". Code sends the same fixed text on that date. With no specific reason the agent gives nothing, and the default of one week applies. After the moved reminder, the week is the default again.
- **The agent can hold the reminders for one reason only:** a question to the office is open and it is the only thing left. The agent says so when it answers the client. When the office answers, the hold ends by itself.
- **First message by code.** Code fills in the opening template (client name, office name, tax year). No AI call.
- **The AI only answers.** It runs when the client wrote, when the office answered a question, when files were checked or downloaded, or when the office reopened a document. It no longer chooses when its answer leaves: an answer leaves at once, or in the next working hours when the client was silent for more than 24 hours.
- **Consequence:** the agent no longer asks "did you get the code?" a few minutes after a download started.

## Capabilities

### New Capabilities

- `weekly-reminder`: the weekly fixed reminder of the annual report agent: when it is sent, what it says, when the agent may move it, when it is held or cancelled, how it looks in the workspace, and the first message sent by code.

### Modified Capabilities

- `annual-report-agent`: the conversation lifecycle (first message and reminders by code) and the planner tools of the type (no send time, an optional date for the next reminder, a mark that only the office question is left).
- `collection-window`: pacing reminders toward the due date holds for the capital declaration only.
- `inbound-turn`: no planner run after a delivered message for the annual report; what a restart recovers.
- `planner-answer-tools`: the tool parameters and the `wait` ending of the annual report.
- `reply-timing`: code decides when an annual report answer leaves.
- `conversation-pause`: what a resume does when nothing waits for an answer.
- `team-questions`: how an open question holds the reminders.
- `whatsapp-templates`: who sends the annual report's intro and reopen templates.
- `discarded-message-analytics`: reminders are not AI drafts and are not counted.

## Impact

- Database: one migration. Two new columns on `clients` (the moved reminder: its time and the reason), a new column on `team_questions` (the question holds the reminders) and a new allowed value `weekly_reminder` for `messages.plan_trigger`. A second migration registers the templates.
- Server: the collector profile, the send worker's step after a delivery, the planner's message and wait endings, the annual report tool list, the office actions that start planning.
- Prompt: the annual report's sections about scheduling, reminders and ending a run. The capital declaration's prompt and tools stay the same, character for character.
- Evals: the annual report planner cases. Running them costs money and needs the owner's approval.
- **Needs the owner:** the templates `annual_report_intro` and `annual_report_update` do not exist in Twilio yet. Until Meta approves them, no first message and no reminder can be sent.
