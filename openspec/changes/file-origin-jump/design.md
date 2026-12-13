## Context

See proposal.md for the motivation. What the code already gives us:

- Every stored file carries `message_id` (`ClientFile.message_id`, nullable). The three ways a file is created all set it:
  - a file the client sent: the inbound message (`src/webhook/ingestInboundFileCore.ts`);
  - a child cut out of a PDF: the same message as its parent (`storeChild` in `analyzeInboundFile.ts`), plus `parent_file_id`;
  - a file downloaded from a website: the agent's confirmation message, sent first so the files have a timeline row (`documentFetch/deliver.ts`).
- The timeline draws one chip per file on its message bubble (`filesByMessage`, both directions). Children are not drawn on the bubble; they are drawn under the `validate_file_split` step row, which only an admin with the code-steps toggle sees. A small unlinked image is not drawn at all (`isTimelineAttachment`).
- A "focus this message" request already exists (openspec `chat-stated-cost`): `ClientView.focusMessage` switches to the conversation tab and sets `focusedMessageId`; `Timeline` scrolls to `#message-<id>`, highlights the bubble for 2 seconds, and holds it in view through `focusHoldRef` while the panel settles.
- Only the active tab is rendered, so the timeline mounts fresh on every jump, and an admin's trace rows arrive a moment later.

## Goals / Non-Goals

**Goals:**

- Land on the exact file (its chip), not only on its message, because one message often carries several files.
- One mechanism for the three kinds of file, with no server change.
- Reuse the existing focus request, scroll hold and highlight.

**Non-Goals:**

- No jump to the website-download steps of the fetch worker (login, navigation, download). The agent's delivery message is the place where the file enters the conversation, and every viewer can see it.
- No link from the conversation back to the documents tab.
- No shareable URL for "this file in the conversation".
- No change to the admin conversation viewer or to the channel filter (both agent types are WhatsApp-only).

## Decisions

### 1. A file request beside the message request

`ClientView` gains `focusFile(fileId)` and `focusedFileId`, built the same way as `focusMessage` / `focusedMessageId`, with one shared `clearFocus`. `ClientTabContext` exposes them; `DocumentsCard` receives `onFocusFile`; `Timeline` receives `focusedFileId`.

Alternative: resolve the file to a message id in `DocumentsCard` and call the existing `focusMessage`. Rejected: it can only highlight the whole message, and it cannot reach a child's chip under the split row.

### 2. A pure function lists the landing places in order

A new module `web/src/components/fileOrigin.ts` exports `fileOriginTargets(file, files)`. It returns an ordered list:

1. the file's own chip;
2. for a child only: the chip of its parent;
3. the message bubble (`message_id`), when set.

`Timeline` walks the list and takes the first target that exists in its DOM. Chips get a `data-file-id` attribute so they can be found. This one rule gives every case of the spec without a branch per viewer: an accountant has no split row, so a child falls to its parent's chip; a hidden small image has no chip, so it falls to the bubble.

The function is pure so `tests/fileOrigin.test.ts` can cover the order (the repo tests web logic as pure modules, like `timelineRows.ts`).

Alternative: branch on admin and on the toggles inside the timeline. Rejected: "what is on screen" is already the truth; asking the DOM cannot disagree with the render.

### 3. A child's jump waits for the trace when the step rows are due

When the request is for a child, the code-steps toggle is on, and the trace has not loaded yet (no data and no error), the timeline keeps the request and resolves it when the trace arrives. Without this an admin would always land on the parent, because the split row is not in the DOM at mount. A trace error resolves at once with what is on screen (the parent's chip).

### 4. Scroll hold and highlight work on an element, not on a message id

`focusHoldRef` holds a CSS selector (`#message-<id>` or `[data-file-id="<id>"]`) instead of a message id, so the resize follower re-centres the chip the same way it re-centres a bubble today. A chip highlight is a new class on the chip that reuses the `bubble-highlight` keyframes. The message request keeps its current behaviour.

### 5. The control is hidden when there is nothing to show

`DocumentsCard` shows the button only when `file.message_id` is set. It is the third button, after download, with the same `icon-btn` style and an inline SVG (a speech bubble), tooltip `t.showFileInConversation` = "הצגה בשיחה". It ignores `readOnly`: it is navigation only, like view and download.

### 6. The documents card remembers its status tab

The card's status tab is local state today, and the card unmounts when the accountant jumps. The chosen tab moves to a per-client map at module level, the same pattern as `lastViewedTab` in `ClientView`, so the card reopens on the tab the accountant left.

## Risks / Trade-offs

- [The file's message is not in the loaded thread] → no target is found; the conversation opens at its usual position. The spec states this.
- [An admin's trace is slow] → the jump on a child waits for it; the conversation tab is already open at the latest message during that time. A trace error falls back to the parent's chip at once.
- [Chip previews load lazily and could move the target] → the chip reserves its preview box from the first paint (openspec `conversation-attachments`), and the hold re-centres the target for 2 seconds.
- [The requirement "Other surfaces are unchanged" in `conversation-attachments` says the documents tab shows files as before] → that requirement is about previews; this change adds a control and no preview, so it is left as it is.
