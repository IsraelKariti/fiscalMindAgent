## 1. The call box

- [ ] 1.1 In `web/src/components/admin/CallAnswer.tsx`, add the prop `fold` to `AnswerItemView`: a call renders as a closed box whose top line is a button with the tool name, a copy button beside it that copies the tool name and the parameters, and a body with the parameter pane and the result block. Without `fold` the component renders as today. Verify `npx tsc -p web --noEmit` passes.
- [ ] 1.2 Add the copied text as a pure function (tool name on the first line, then the parameters as shown) with a unit test in `tests/`, and put the test in the `test` script of `package.json` if its file is new. Verify the test passes.
- [ ] 1.3 Add the styles of the box in `web/src/styles.css` (top line, arrow, body), in the look of the other folding boxes of the modal. Verify in a browser that a closed box is one line high.

## 2. The modal

- [ ] 2.1 In `web/src/components/admin/AdminLlmCalls.tsx`, pass `fold` to every `AnswerItemView` of the modal, so no call shows a turn pill. Verify in a browser on a planner call of several turns: every call is a closed box, a click on the name opens it, the copy button copies the name and the parameters and does not open the box.
- [ ] 2.2 In the turn sections, render the query label and its content only when the query of the turn is not the prompt, and delete the text `adminLlmCallTurnQueryAbove` from `web/src/i18n.tsx`. Verify in a browser: turn 1 goes from its heading to its answer, and turn 2 still shows "what the model received in this turn" with the results.
- [ ] 2.3 Verify in a browser that the model testing screen (`#/compare`, inner screen of one answer) still shows its calls open, with the turn pill, as before.

## 3. Whole change

- [ ] 3.1 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`, and verify all pass.
