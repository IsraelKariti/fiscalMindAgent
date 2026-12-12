## 1. Results that wait for a delivered message

- [x] 1.1 Add the pure function that lists the checks finished after the last delivered outbound message (from `client_documents.verification`: `verified_at`, `passed`, `stalled`, `file_id`), oldest first, at most 10, merged with the run hint's `skipped` / `error` entries without duplicates; unit tests for: no delivered message, check before the delivery, check after it, stalled, hint-only outcome, more than 10
- [x] 1.2 `plan.ts`: `verificationResultsForPrompt` uses the function with the last delivered `sent_at` of `run.history`; names, reasons and proven facts as today
- [x] 1.3 `prompt.ts`: the block's name is `FILE CONTENT VERIFICATION RESULTS` (`PLATFORM_SECTIONS.verification`; code names stay); new intro of `buildVerificationResultsSection` (checked after your last delivered message, the client has not heard the results, report every line) and "file checked" in each line; the empty-batch note unchanged; update the layout entry texts (`holds`, `presentWhen`)
- [x] 1.4 Update `tests/verificationResultsSection.test.ts` and add a `buildPlannerPrompt`-level test: a rejected check after the last delivered message is listed in a run without the hint; a check before it is not

## 2. Remove the unsent drafts block

- [x] 2.1 `prompt.ts`: delete `buildUnsentDraftsSection`, `UNSENT_DRAFTS_SECTION`, its layout entry and the `unsentDrafts` parameter of `buildPrompt`; fix every caller (`plan.ts`, `evals/stages.ts`, tests)
- [x] 2.2 `plan.ts`: delete `loadUnsentDrafts` and `MAX_UNSENT_DRAFTS`; delete `listUnsentDraftsForClient` in `src/db/queries/messages.ts` when nothing else uses it
- [x] 2.3 Delete `tests/unsentDraftsSection.test.ts` (and its line in the `package.json` test list); move its still-valid thread assertions (the thread holds delivered messages only) to an existing thread test
- [x] 2.4 Keep the `UNSENT DRAFTS` item rule in `web/src/components/querySections.ts` for stored calls, with a comment that says so
- [x] 2.5 `web/src/components/querySections.ts`: add the item rule for `FILE CONTENT VERIFICATION RESULTS` and keep the rule for `VERIFICATION RESULTS` for stored calls, with a comment that says so; extend `tests/querySectionItems.test.ts` with one case per name

## 3. System instructions

- [x] 3.1 Both agent types: replace `unsent_drafts.md` by `message_thread.md` (delivered messages only; an undelivered reply is not shown and the client never read it; several client messages in a row are normal; handle every new fact of the last message); update both `prompt/index.ts` lists and the Hebrew title of the section
- [x] 3.2 Both agent types: rewrite the sentences of `message_wording.md` and `send_at.md` about the block for the new meaning (results the client has not heard yet, from this turn or an earlier one, client files and website downloads), with the name FILE CONTENT VERIFICATION RESULTS
- [x] 3.3 Use the name FILE CONTENT VERIFICATION RESULTS in the other section files that name the block (`household.md` of both agent types, `proven_facts.md` of the capital declaration) and in the comments of `src/agents/types.ts`, `verifyDocument.ts` and `evals/stages.ts`; a search for the old name under `src/` finds nothing; add the test that every block name written in capital letters in a section file of the system instructions is a block of the input layout
- [x] 3.4 Refresh the stored texts: `tests/fixtures/systemPrompt/*.txt`, `UPDATE_PLANNER_INPUT_PINS=1`, `UPDATE_CAPITAL_PINS=1`; update `tests/promptSections.test.ts`, `tests/plannerMessageCaching.test.ts` (block order and indexes), `tests/agentTypeDescription.test.ts`

## 4. Agent type screen

- [x] 4.1 Check on `#/agents/declaration_of_capital` and `#/agents/annual_report_assistant` (headless browser): no UNSENT DRAFTS card, the FILE CONTENT VERIFICATION RESULTS card shows the new "when it is sent" text, the `message_thread` section opens by its link

## 5. Evals and docs

- [x] 5.1 `evals/stages.ts`: remove the `unsent_drafts` input; `evals/cases/planner.json`: the case that used it (`dec_08`, a burst of messages with no file) loses that input and keeps its expectations — it has no verification result to give; add the case (`dec_61`, waiting result in `verification_results`) "rejected file from an earlier run + a new message on another topic → the reply reports the rejection"; update `evals/README.md`
- [x] 5.2 Update `docs/agents.md` and `docs/pipeline.md` (the new function, the block's rule, the removed block)
- [x] 5.3 `npm run typecheck`, `npx tsc -p web --noEmit`, `npm test`
- [ ] 5.4 Owner's decision: run the planner evals (about $15) and compare with the last run
- [x] 5.5 Explainer page "How the planner learns the verification result of a file": publish a new version that names the block FILE CONTENT VERIFICATION RESULTS and says when the block is sent under the new rule. Verify: read the page again; the old block name appears only where the page talks about calls stored before the change
