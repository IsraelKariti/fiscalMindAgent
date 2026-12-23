## Context

See proposal.md for the motivation. The facts of the current code that shape the approach:

- `web/src/components/Timeline.tsx` draws one "scheduled bubble" for the client's next message (`nextScheduled`: text, planned time, review flags). When the client is paused, the same bubble is drawn dimmed, with a paused note that carries the planned time and a Resume button. A second, separate row (`bubble-paused`) is drawn for a paused client with no preserved message.
- Resume is one call, `onTogglePause(false)`. The server decides what it does (`resumeAction` in `src/orchestration/resumeDecision.ts`): re-queue the preserved message for its time, send it now when the time passed, keep it when it waits for admin review, or plan again when nothing is preserved.
- Today a modal appears before the resume only when the planned time has passed (`requestResume` → `ConfirmModal`). It shows a fixed warning and no message text.
- `web/src/components/StatTiles.tsx` shows the planned date and hour of `nextScheduled` on the "next follow-up" tile and does not know whether the client is paused.
- Everything the new screen needs is already in the client read. No server change is needed.

## Goals / Non-Goals

**Goals:**
- One paused line for every paused client; no message text and no planned time outside the Resume modal.
- The Resume modal is the only place where the accountant reads the preserved message, and it always appears before a preserved message can go out.
- The rules stay testable without React, like `resolveTurnActivity`.

**Non-Goals:**
- No change to the pause or resume routes, the queue, the worker or the planner.
- No change to the admin screens or to the copy-conversation control.
- No modal for a resume with nothing preserved.
- No edit, redraft or "send now" inside the modal: it only shows and confirms.

## Decisions

**1. Two pure rules in a new file `web/src/components/pausedView.ts`.**
`pausedLine(...)` answers what the paused line says: nothing, "paused", the due-date explanation or the decline explanation. `resumeTiming(...)` answers which of the three timings the modal states: `scheduled`, `send_now` or `awaiting_approval`. Both take plain values and the clock. `awaiting_approval` wins over the clock, because the server keeps such a message for the admin whatever the time is (`resumeAction` returns `keep`).
Alternative: put the conditions inline in the JSX, as today. Rejected: the conditions are the behaviour of this change, and inline they cannot be tested.

**2. The paused line replaces both paused renderings.**
The scheduled bubble is drawn only when the client is not paused, so all its `paused` branches go away. The existing no-draft row becomes the one paused line and is drawn for both cases. The line is shown for a paused client with an open goal, except while the drafting or failed-draft notice of a held first message is shown (today's `activity == null` condition, kept). A deleted client gets the line without the button; today it gets the dimmed bubble without the button.
Alternative: keep the bubble and hide only its text and time. Rejected: a bubble with no content still reads as "a message is here", and two renderings of "paused" stay in the code.

**3. A new component `ResumePreviewModal`, not `ConfirmModal`.**
`ConfirmModal` takes one line of text and closes itself before it calls `onConfirm`. The new modal must show a message box, a badge and a warning, and must be able to stay open after a confirm press (decision 4). It is portaled to `<body>` like the other modals, and reuses the bubble's text styling so the message looks as it does in the timeline (`dir="auto"`, subject line for an email).
The modal takes the live `nextScheduled` object from `Timeline`, not a copy made when it opened. When the client read refreshes, the modal shows the new text. When `nextScheduled` becomes null, `Timeline` stops rendering the modal.

**4. The clock is checked while the modal is open and again at the confirm press.**
The modal recomputes `resumeTiming` on a short interval, so the wording changes by itself when the planned time passes. The confirm handler recomputes once more: if the result is `send_now` and the modal was last drawn as `scheduled`, the handler only redraws and does not resume. The next press resumes.
Alternative: check only when the modal opens. Rejected: the accountant could confirm "will be sent at 10:00" at 10:01 and the server would send at once, which is the surprise the old past-due modal exists to prevent.

**5. The dashboard tile gets a `paused` flag.**
`StatTiles` receives `paused` from `ctx.client.paused`. For a paused client with an open goal the value reads "מושהה" and the hour line is left out; the due date and the stopped markers on the same tile are untouched.

**6. Old strings are deleted, not left unused.**
`pausedScheduledNote`, `declinedScheduledNote`, `overdueScheduledNote`, `pausedNotice`, `resumePastDueTitle` and `resumePastDueNote` have no use after the change. `resumePastDueConfirm` ("חידוש ושליחה מיד") is kept as the confirm label of the `send_now` case. `declinedNotice` and `overdueNotice` are kept as the two explanation lines.

## Risks / Trade-offs

- [The accountant no longer sees the first message of a new client at a glance; one more press is needed] → Accepted by the owner. The modal always shows the text before the confirm, so the approval rule still holds.
- [The preserved message is replaced between the last redraw of the modal and the confirm press, so the accountant confirms a text that is one refresh old] → The same short window exists today between the bubble and the Resume press. The modal follows the live client read, which keeps the window as short as it is now. No message id is sent with the resume, to keep the server untouched.
- [A deleted client's preserved message can no longer be read in the timeline] → Only an admin opens a deleted client, and the admin screens still show the message.
- [The monday widget uses the same timeline and changes with it] → Intended. Task 5 checks it after `npm run build:gui`.
