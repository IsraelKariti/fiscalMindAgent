## Why

After every message it sends, the annual report agent asks the AI to write the next reminder and to pick its date. The owner wants one week to be the default, with a fixed message that code sends. The AI should work only when there is something to answer, and it should move the next reminder only when there is a specific reason, such as a client who asks "remind me in 2 weeks".

## What Changes

For the annual report agent only. The capital declaration agent does not change.

- **Weekly reminder by code.** 7 days after the last message the agent sent, if the client did not write, code sends a fixed WhatsApp text. It repeats every week until the client writes, the collection ends, the client is paused, or the due date passes. No AI call.
- **Fixed text.** The reminder is the approved template `annual_report_update`: a greeting, the office name, "we would like to continue collecting the documents for the annual report", "reply when it suits you". It names no documents.
- **The agent can create a future reminder with its own tool.** `create_future_reminder` takes a date and an internal reason, when there is a specific one ("remind me in 3 days", "the bank sends it in two weeks"). Code sends the same fixed text as the weekly reminder on that date. While it waits, no weekly reminder goes out; after it, the week is the default again.
- **The agent can remove it.** `remove_future_reminder` cancels the reminder when it is no longer relevant. The weekly reminder then applies again.
- **The agent can stop the weekly reminders for one reason only:** a question to the office is open and it is the only thing left. `stop_weekly_reminders` does this. The weekly reminders come back by themselves when the office answers or the client writes.
- **The tools that end a run say nothing about reminders.** The three reminder fields they carry since the first version of this change are removed.
- **First message by code.** Code fills in the opening template (client name, office name, tax year). No AI call.
- **The AI only answers.** It runs when the client wrote, when the office answered a question, when files were checked or downloaded, or when the office reopened a document. It no longer chooses when its answer leaves: an answer leaves at once, or in the next working hours when the client was silent for more than 24 hours.
- **Consequence:** the agent no longer asks "did you get the code?" a few minutes after a download started.

## Capabilities

### New Capabilities

- `weekly-reminder`: the reminders of the annual report agent: the fixed weekly one, the future reminder the agent creates and removes, when the weekly ones stop and come back, how they look in the workspace, and the first message sent by code.

### Modified Capabilities

- `annual-report-agent`: the conversation lifecycle (first message and reminders by code) and the planner tools of the type (no send time, and three reminder tools).
- `collection-window`: pacing reminders toward the due date holds for the capital declaration only.
- `inbound-turn`: no planner run after a delivered message for the annual report; what a restart recovers.
- `planner-answer-tools`: the three reminder tools, the tool parameters and the `wait` ending of the annual report.
- `reply-timing`: code decides when an annual report answer leaves.
- `conversation-pause`: what a resume does when nothing waits for an answer.
- `team-questions`: how an open question can stop the weekly reminders.
- `whatsapp-templates`: who sends the annual report's intro and reopen templates.
- `discarded-message-analytics`: reminders are not AI drafts and are not counted.

## Impact

- Database: migration 102 is already in the code. Migration 103 changes one column for `stop_weekly_reminders`. Migration 104 registers the templates.
- Server: the collector profile, the send worker's step after a delivery, the planner's message and wait endings, the annual report tool list, the office actions that start planning.
- Prompt: the annual report's sections about scheduling, reminders and ending a run. The capital declaration's prompt and tools stay the same, character for character.
- Evals: the annual report planner cases. Running them costs money and needs the owner's approval.
- **Needs the owner:** the templates `annual_report_intro` and `annual_report_update` do not exist in Twilio yet. Until Meta approves them, no first message and no reminder can be sent.
