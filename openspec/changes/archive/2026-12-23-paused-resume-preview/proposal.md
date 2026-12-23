## Why

A paused client that has a preserved message shows, at the end of the conversation, the full text of that message under the note "מושהה — מתוזמן ל־24 בדצמ׳ 2026, 10:00" (paused — scheduled for 24 Dec 2026, 10:00). The owner read this as "paused until tomorrow, then the message goes out" and looked for a way to stop the conversation, although it was already stopped. A planned text and a planned time on screen say "this will happen"; for a paused client nothing will happen until someone resumes.

## What Changes

- A paused client shows one short line at the end of the conversation: a pause icon, the word "מושהה" (paused) and the Resume button. The text of the preserved message, its planned time and the "מתוזמן" (scheduled) divider are no longer shown in the timeline.
- The same line is shown whether or not a message is preserved. Today a paused client with no preserved message shows a full sentence ("המעקבים מושהים — שום הודעה לא תישלח ללקוח עד לחידוש."); it becomes the same one word.
- A client that was stopped because the due date passed, or because the client declined, keeps its own explanation line (the two existing notices). The "was scheduled for <time>" variants of these two notes are removed.
- Pressing Resume on a client that has a preserved message opens an in-app modal (never a browser dialog) that shows the text of that message and its timing, with confirm and cancel. The client is resumed only on confirm. This holds for every such resume: the held first message of a new client, a follow-up paused by a person, a weekly reminder, a message of a client stopped by the due date or by a decline.
- The modal states the timing in one of three ways: the planned time, when it is still ahead; "will be sent immediately", when the planned time has passed; "waits for the admin's approval", when the message is in admin review. The modal replaces today's separate past-due warning modal, which showed no message text.
- Pressing Resume on a client with no preserved message keeps today's behaviour: no modal, the agent plans again.
- The "next follow-up" tile of the dashboard tab shows "מושהה" for a paused client instead of the planned date and hour.
- **BREAKING** (screen behaviour): the accountant no longer sees the first message of a new client in the timeline; the first message is read in the Resume modal. The rule "the first message goes out only after the accountant has seen it" still holds, because the modal always shows the text before the confirm.

Not changed: what a pause does, what a resume does on the server, the admin screens (review queue, LLM calls, step trace), the copy-conversation button (it still copies the preserved message, for debugging), and the header pause button.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `conversation-pause`: two new requirements — what a paused client shows (one line, no message text, no planned time, in the timeline and on the dashboard tile), and the Resume modal that shows the preserved message and its timing before the resume.
- `first-message-approval`: the held first message is no longer shown in the timeline; the accountant reads it in the Resume modal. The "past-due warning modal" requirement becomes "the Resume modal is always shown, and warns when the time has passed".
- `review-wait-visibility`: for a paused client the "waits for the admin's approval" badge moves from the timeline bubble into the Resume modal.
- `admin-test-client`: one scenario describes the paused first message as visible in the workspace; it is reworded to the paused line and the Resume modal.

## Impact

- `web/src/components/Timeline.tsx`: the paused branch of the scheduled bubble is removed, the paused line is shown for both paused cases, Resume opens the new modal; the past-due `ConfirmModal` use is removed.
- A new modal component for the resume preview, and a small pure rule (what the paused line says, which timing the modal states) with a unit test.
- `web/src/components/StatTiles.tsx` and its caller in `web/src/agents/declarationOfCapital.tsx`: the tile needs to know the client is paused.
- `web/src/i18n.tsx`: new strings for the paused line and the modal; `pausedScheduledNote`, `declinedScheduledNote`, `overdueScheduledNote`, `pausedNotice` and the three `resumePastDue*` strings are removed or replaced.
- `web/src/styles.css`: the modal's message box; the rule for a dimmed paused bubble is removed.
- `docs/agents.md` and `docs/pipeline.md`: the lines that describe the paused note and the past-due warning.
- No API, database, queue, worker or agent-prompt change. The monday widget uses the same timeline, so it changes with it.
