## 1. Answer panes in the text font

- [x] 1.1 In `web/src/components/admin/AdminLlmCalls.tsx`, separate "left-to-right" from "code font" in `CallPane`: `ltr` only sets the direction and alignment, and a new `mono` prop adds `llm-pane-mono`. Verify `npm run typecheck` passes.
- [x] 1.2 Pass `mono` to the tool schema panes (`tone="schema"`, both the offered and the declared tools list), so they keep the code font. Verify in the modal that a schema box still shows JetBrains Mono.
- [x] 1.3 Leave the tool call arguments pane in `renderItem` and the JSON answer pane (`ltr={response.isJson}`) with `ltr` only, so they use the text font at 14.5px. Verify in the modal on a planner call with a Hebrew `send_whatsapp_text`: the computed `font-family` of the arguments pane equals that of a query pane.
- [x] 1.4 Decide the note pane of a turn (`turn.query.kind` note, `ltr`): keep it in the text font like the other panes. Verify it still reads left-to-right.

## 2. Check

- [x] 2.1 Open a planner call and an extraction call in the local UI (headless Playwright with a minted cookie). Verify: arguments and JSON answer use the text font, indentation and line breaks are unchanged, the copy button copies the same JSON, the schema boxes are still monospaced.
- [x] 2.2 Run `npm run typecheck` and `openspec validate llm-call-modal-tool-call-text-font --strict`; both pass.
