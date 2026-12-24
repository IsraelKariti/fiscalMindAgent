## 1. The step records the call as sent

- [x] 1.1 Keep the parameters the model sent on a parsed call in `parseTurnCalls`, and write them under `args` in `recordToolStep` and in the step of a call that failed its tool's schema. Verify with a unit test of `parseTurnCalls` (the parameters are kept as sent; a call that does not fit the tool is a fault that holds them as sent) and in `tests/turnCheckRowsDb.test.ts` that the refused step holds the five parameters as sent.
- [x] 1.2 Verify with `tests/annualStepDb.test.ts` that a step of the annual report step runner holds `args` for a call that ran and for a refused call.

## 2. A failed check is known by its id

- [x] 2.1 Add the helper `failed(id, text)` and the lookup `checkOfRefusal(text)` (bounded map, a cut text resolves). Verify with unit tests: exact text, text cut to 500 characters, unknown text, the oldest note dropped at the bound.
- [x] 2.2 Return every failure of the planner check files (engine, annual, shared; the tie checks that answer with a code too) through `failed` with the id of the file's entry. Verify that every `checkTexts.*` test passes with no pinned text changed, and that `tests/codeChecks.test.ts` fails for a planner check file that does not call `failed` with its own id.
- [x] 2.3 Verify with a new unit test that no two planner check files write the same text.
- [x] 2.4 Store `refusedBy` on the step of a refused call and of a refused tie (`recordToolStep`). Verify in the `checkTexts.*` tests that each refusal produced through the real flow resolves to its check, in `tests/turnCheckRowsDb.test.ts` that the step holds `instances_at_least_one`, and with a unit test that a refusal of the message judge holds `message_passes_judge` and a text no check wrote holds no id.

## 3. Serving the step

- [x] 3.1 Add `refusedCheck` (id, Hebrew name, Hebrew line, agent type) to every route that serves steps, through one helper. Verify with a unit test of the helper (known id, id no longer in the list, step with no id) and a test of the step as both step routes serve it (`toAdminStep`).

## 4. The modal

- [x] 4.1 Show the red "refused" mark beside the title and the red box (check name with link for an admin, its line, the document or file name, the refusal text), and skip the grey reason line on a refused tool step. Verify with a unit test of the pure function that builds the box's content: known check, no check id, a step stored before.
- [x] 4.2 Show "what the model sent" (the tool-call box of the LLM call modal, open, with copy) and "what the tool answered". Verify the copied text with a unit test.
- [x] 4.3 Drop from the rows of a tool step the keys the parts above show (`stepSummary.ts`), and add the Hebrew titles to `i18n.tsx`. Verify in `tests/stepSummary.test.ts` for a refused step, a step that ran and a step stored before.
- [x] 4.4 Verify in a headless browser on the local site, with the page data of a step changed in the browser only: a refused step with a known check, a step that ran, a refused step with no check id, a refused step stored before. Read each screenshot.

## 5. Docs and checks

- [x] 5.1 Update `docs/agents.md` (the step detail keys, the `failed` helper) and the "Code check links" section of `CLAUDE.md` (a new check returns its failure through `failed` with its id). Verify the docs name the helper and the two new keys.
- [x] 5.2 Run `npm run typecheck`, `npx tsc -p web --noEmit`, `npm test` and `npm run test:db`, and verify all pass.
