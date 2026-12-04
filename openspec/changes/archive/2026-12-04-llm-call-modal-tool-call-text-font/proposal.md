## Why

In the LLM call modal, the answer of the model (a tool call's arguments, or a JSON answer) is shown in the code font, small and monospaced. The values are mostly Hebrew sentences (`reasoning`, `text`), and the code font has no good Hebrew letters, so the answer is hard to read. The query above it uses the app's text font and reads well.

## What Changes

- The arguments of every tool call in the answer are shown in the app's text font and text size, the same as the query panes.
- A JSON answer of a call with no tool calls (for example an extraction answer) is shown in the same text font and size.
- The JSON stays as it is: same text, same indentation, same line breaks, left-to-right, same copy button.
- The tool schema boxes ("the tools offered to the model") keep the code font.
- The tool name badge keeps its monospaced look.

Decisions taken as assumptions:

- Only the font and size change. The direction of the pane stays left-to-right, because the JSON keys and brackets are left-to-right.
- No design document: the change is one style choice in one component.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: the LLM call modal gains a requirement about the font of the answer panes.

## Impact

- `web/src/components/admin/AdminLlmCalls.tsx`: the pane component (`CallPane`) and its callers for tool call arguments and the JSON answer.
- `web/src/styles.css`: possibly no change (`.llm-pane-mono` stays for the schema boxes).
- No API, database, or server change.
