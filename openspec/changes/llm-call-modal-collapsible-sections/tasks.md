## 1. The shared box

- [x] 1.1 Add a `ModalSection` component in `web/src/components/admin/AdminLlmCalls.tsx` (`title`, `defaultOpen`, optional `action`, `children`): a `<details className="llm-modal-section">` with its own open state, the native toggle cancelled, the body rendered only while open, and the `action` slot stopping the click; verify with `npm run typecheck`
- [x] 1.2 Add the `llm-modal-section` styles to `web/src/styles.css` by joining its selectors to the `.llm-query-section` rules (border, arrow, flex title row, action at the end), with the title at today's `<h3>` size and the inner panes without their own side margin; verify the box looks like a query section in the browser

## 2. Use the box in the call modal

- [x] 2.1 Wrap the raw usage report in `ModalSection` (closed at first), the "not stored" note included; verify the box opens to the same content as before
- [x] 2.2 Wrap the system instruction in `ModalSection` (closed at first) and move its copy button to the title row; verify the copy works while the box is closed and does not toggle it
- [x] 2.3 Wrap the earlier messages in `ModalSection` (closed at first); verify on a request with several messages
- [x] 2.4 Wrap the query (one-turn calls only) in `ModalSection` (open at first); verify the query sections, "open all" and the whole-query copy still work inside it
- [x] 2.5 Replace the plain `<details>` of the answer schema and of the offered tools with `ModalSection` (closed at first), keeping the nested "as declared" `<details>`; verify both open to the same content as before
- [x] 2.6 Wrap the answer in `ModalSection` (open at first), with the turn count kept in the title; verify the one-turn, tool-call and several-turns layouts
- [x] 2.7 Make sure the boxes return to their starting state when another call opens (key by call id if the content is not already keyed); verify by opening a box, closing the modal and opening another call

## 3. Check

- [x] 3.1 Run `npm run typecheck` and `npm test`
- [x] 3.2 Open a one-turn planner call, a planner run of several turns and a file call (two-pane layout) in the local app (headless Playwright with a minted cookie) and confirm the scenarios of the spec
