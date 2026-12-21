## Context

The list of the main screen (`AnswerList` in `AdminCompare.tsx`) reads `GET /api/admin/llm-call-checks/answers?offset=`, which pages over the test set of `llmCallAnswerChecks.ts` (`ANSWERS`: the answer of every saved run, and the original answer of every turn with a saved run) and returns one entry per answer with its grade. The stored answer of a call (`llm_calls.response`) is a JSON list of items `{ name, args }` (a tool call) or `{ text }`, each with a `turn`; `parseAnswer` in `src/llm/answerChecks.ts` reads that format.

## Goals / Non-Goals

**Goals:** one card per call; the card says which call it is; every answer keeps its own grade.

**Non-Goals:** no grade or color for a whole call; no change to scores, the inner screen or the checks screen; no search or filter in the list.

## Decisions

**D1. A page is a page of calls.** New query `gradedCalls(version, { offset, limit })`: the call ids of the test set ordered by their newest `answered_at` of a rerun (then by call id), `LIMIT/OFFSET`; then the graded answers of those calls with the existing `GRADED` shape, and each call's `response`, `created_at`, client name, model and number of turns. `gradedAnswers` and its route are removed. Route `GET /api/admin/llm-call-checks/calls?offset=` → `{ calls: [{ callId, clientName, callCreatedAt, model, callTurns, preview, openRunId, answers: [{ turn, runId, openRunId, kind, model, answeredAt, runNumber, runsOnModel, grade, failedChecks: [{ key, name }] }] }], nextOffset }`, 50 calls per page. `openRunId` of a call is its newest run. Answers are ordered by turn, the original first, then the runs oldest first.

**D2. The first words are computed on the server.** A pure function `answerPreviewOf(response, max = 140)` in `src/llm/answerChecks.ts`: the `text` argument of the first `send_whatsapp_text` call; else the first text item; else the name of the first tool call; else empty. White space is collapsed to single spaces and the text is cut at `max` characters with "…". The route returns it as `preview`; the screen never gets the whole answer in the list. Alternative: cut in the browser — rejected, it would send every call's whole answer for a list.

**D3. The card.** `CallList` replaces `AnswerList`. A card is a `<section class="card">`: its top is one button (client name, date of the call, the preview on its own line, `dir="auto"`); under it one button per answer (`AnswerLine`): model badge, the kind mark, turn and run number, the grade badge, the failed check names. No colored edge on the card, because a call has no grade; the color is on each line's grade badge.

## Risks / Trade-offs

- A call with many reruns makes a tall card → accepted; it is still one place for that call.
- The page query reads the `response` of 50 calls to cut the preview → small next to the page itself; no index change.
