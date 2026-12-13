## Why

On the documents tab the accountant sees a file but cannot see where it came from. To find the message that carried it, the accountant must open the conversation tab and scroll by hand. The same is true for a document cut out of a larger PDF and for a document the platform downloaded from a website.

## What Changes

- Every file on the documents tab gets a third icon button, beside the view and download buttons: "הצגה בשיחה".
- A click opens the conversation tab, scrolls to the place where the file entered the conversation, and highlights the file there for a moment.
- The place depends on how the file was created:
  - A file the client sent: the file's chip on the client's message.
  - A file the platform downloaded from a website: the file's chip on the agent's message that delivered the download.
  - A document cut out of a larger PDF: its own chip under the `validate_file_split` step row when that row is on screen (an admin with the code-steps toggle on). For every other viewer: the chip of the original file on the client's message.
- The button works for every viewer who sees the documents tab, read-only viewers included. It only moves the view; it changes no data.
- No server change. The files list already carries the message each file belongs to.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workspace-documents`: each file entry gains a "show in conversation" control, and the capability states where the control lands for each kind of file.

## Impact

- `web/src/components/DocumentsCard.tsx`: the third icon button in the file actions.
- `web/src/components/ClientView.tsx` and `web/src/agents/types.ts`: a "focus this file" request beside the existing "focus this message" request.
- `web/src/components/Timeline.tsx`: resolves the request to a chip or a message, scrolls, highlights.
- A new small pure module that lists the landing places of a file in order of preference, with a unit test.
- `web/src/agents/declarationOfCapital.tsx`: passes the new request to the documents card and the timeline. The annual report agent reuses these tabs, so it gets the button too.
- `web/src/i18n.tsx` and `web/src/styles.css`: one Hebrew label, one highlight style for a chip.
- No API, database, prompt or agent behavior change.
