## 1. The query box of every call

- [x] 1.1 `web/src/i18n.tsx`: add the Hebrew line `adminLlmCallTurnQueryAbove` ("השאילתה מוצגת במקטע משלה, למעלה.") beside `adminLlmCallTurnQuery`; verify `npm run typecheck` passes
- [x] 1.2 `web/src/components/admin/AdminLlmCalls.tsx`: draw the query box (`ModalSection` with `t.adminLlmCallQuery` and `QueryPane`) for every call by removing the `!byTurn` condition, and keep its place after the system instruction box and the history box; correct the comment above it; verify `npm run typecheck` passes
- [x] 1.3 `web/src/components/admin/AdminLlmCalls.tsx`: in the turn layout of the answer box, a turn whose query is the prompt (`turn.query.kind === 'prompt'`) shows the line of 1.1 as a muted note and no `QueryPane`; turns with tool results or a corrective note stay as they are; correct the comment above `callTurnsOf`; verify `npm run typecheck` passes

## 2. Checks

- [x] 2.1 Verify in a browser, on a local planner call of several turns: every box starts closed; the query box is the next box after the system instruction box; the open query box shows the sections, the "open all" button and the copy button of the whole query; turn 1 of the answer box shows the new line and no section of the prompt; turn 2 shows its tool results and the "the model also received everything above" line
- [x] 2.2 Verify in a browser, on a local call of one turn (a `file_classification` call and a planner call that ended in its first turn): the modal looks as before, with one query box and the answer with no turn sections
- [x] 2.3 Verify the "copy details" text of a call of several turns is the same before and after the change
- [x] 2.4 Final check: `npm run typecheck`, `npm test` and `npm run build:gui` pass, and `openspec validate llm-call-modal-own-query-section --strict` passes
