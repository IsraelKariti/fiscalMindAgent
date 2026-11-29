## 1. Record the corrective note

- [x] 1.1 Add optional `correctiveNote` to `ToolContinuation` in `src/gemini/requestLog.ts` and set it in `runLlmCall` (`src/gemini/llmCall.ts`) from the same value handed to `runToolLoop`; verify with a unit test that `requestForLog` keeps `continuation.correctiveNote`, and that `npm run typecheck` passes
- [x] 1.2 Add `correctiveNote?: string` to the web's request type (`web/src/api.ts`) and read it in `continuationOf` (`AdminLlmCalls.tsx`); verify `npm run typecheck` passes

## 2. Build the turns

- [x] 2.1 Create `web/src/components/callTurns.ts` with the pure `callTurnsOf(query, answerItems, continuation)` (design decision 1); move the `AnswerItem` type there
- [x] 2.2 Add `web/src/components/callTurns.test.ts` covering the spec scenarios: three turns refused / stated / sent, a turn of two calls, a text-only turn with and without a stored note, one turn, items without `turn`; add the file to the `npm test` list in `package.json` and verify `npm test` passes

## 3. Show the turns in the call modal

- [x] 3.1 In `CallDetailModal`, when the call has more than one turn, render the turn sections (header, Query, Answer) in place of the single Query pane and the flat call list, with the tools / schema block moved above the first turn; one-turn calls keep today's markup. Verify on a local multi-turn planner call that every turn shows its query
- [x] 3.2 Add the i18n strings (Hebrew and English): turn query heading, turn answer heading, "the model also received everything above", "result (not sent back to the model)", "corrective note sent, text not recorded"; add the CSS for the turn sections; verify no hard-coded text in the component
- [ ] 3.3 Verify in the browser: a multi-turn call (`#/llm-calls/<id>`, and the same modal opened from the conversation trace), a one-turn planner call and a form-answer call (unchanged), and that "copy details" of a new multi-turn call contains `continuation.correctiveNote`

## 4. Finish

- [x] 4.1 Run `npm run typecheck` and `npm test`; commit and push per the repo Git workflow
