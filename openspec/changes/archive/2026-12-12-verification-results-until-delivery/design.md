## Context

How the planner learns a file check result today:

- A file the client sent: the planner calls `tie_file`, the check runs inside the run (`runTies` in `plan.ts`), and the verdict comes back as the result text of the call. It exists only in the tool loop of that run.
- A file a website download delivered: `verifyBatchAndReplan` stores the verdicts in the run hint (`PlanHints.verificationResults`) of ONE follow-up run, and `buildVerificationResultsSection` shows them in the VERIFICATION RESULTS block of that run.

In both cases the next run has no direct record that the client has not heard the result. Two things soften this today:

- The document list row of a rejected file carries the note "קובץ קודם נפסל באימות: …" for as long as the row is pending. So a rejection is never fully lost. But the note cannot say whether the client was already told, and an approved or handed-to-the-office result leaves no such note.
- The UNSENT DRAFTS block shows the reply that was thrown away, and the planner may copy the news from it.

Every check writes a record on its document: `client_documents.verification = { passed, stalled?, reasons, file_id, verified_at, attempts }`. The record is written for approved, rejected and stalled outcomes. A skipped check and a check that threw write no record.

The time of the agent's last delivered outbound message is already computed for the old/new split of the thread and for `loadUnsentDrafts` (the latest `sent_at` of an outbound row of `run.history`).

## Goals / Non-Goals

**Goals:**

- A file check result stays in the planner's input until a message of the agent is delivered after it.
- One source for the block, the stored check records, for both kinds of check.
- Remove the UNSENT DRAFTS block from the planner's input.
- Name the block FILE CONTENT VERIFICATION RESULTS, so its name says what every line of it is about: the verification of the content of one file.

**Non-Goals:**

- Proving that the delivered message really mentioned the result. Any delivered outbound message clears the waiting results.
- Changing the file check, the tie flow, the follow-up run after a website download, or the trace and analytics of discarded drafts.
- Storing a history of checks per document. One record per document stays.

## Decisions

**1. Read the results from `client_documents.verification`, not from a new stored list.**
A document is listed when `verification.verified_at` is later than the last delivered outbound `sent_at` (or when no outbound was ever delivered). The outcome is derived from the record: `passed === true` → approved; `passed === false` and `stalled === true` → handed to the office; `passed === false` otherwise → rejected. The file is `verification.file_id`. No migration and no new write path. Alternative considered: persist the run hint on the client row until delivery — rejected, because it needs a clear step on every send path and the records already hold the same facts.

**2. One pure function builds the list.**
A new single-purpose function (for example `resultsAwaitingDelivery(documents, lastDeliveredAt, hintResults)` in `verifyBatchRules.ts`) returns the results, oldest check first, at most 10. `verificationResultsForPrompt` in `plan.ts` calls it and adds names, reasons and proven facts as today. The function is listed in `docs/pipeline.md`.

**3. The run hint stays for what leaves no record.**
`PlanHints.verificationResults` entries with outcome `skipped` or `error` are added to the list in the follow-up run only (there is nothing stored to read later). `afterVerification` keeps its "empty batch" note. Entries of the hint that the records already cover are not listed twice (match by document id).

**4. "Delivered" = an outbound row with `sent_at`.**
The same rule as the old/new split of the thread, so the block and the thread always agree: when the block lists results, the new messages section starts after the same message. A held reply, a queued reply and a discarded reply have no `sent_at` and clear nothing.

**5. The block's text names the new meaning.**
Intro: the files below were checked after your last delivered message; the client has not heard these results yet; report every line in your message. Line format and verdict wording stay, so the trace card rule (`[document id: `) and the proven-facts rule keep working. The words "file just received" in a line become "file checked", because the file may be from an earlier run.

**6. Inside a run, the block is not rebuilt.**
A tie made in the run is answered in the tie's result text, as today. The block was built at the start of the run and does not list it, so the model never reads the same verdict twice in one run. The next run lists it only when no message was delivered in between.

**7. UNSENT DRAFTS is removed, its section of the system instructions is replaced.**
`buildUnsentDraftsSection`, `UNSENT_DRAFTS_SECTION`, its layout entry, `loadUnsentDrafts`, the `unsentDrafts` parameter of `buildPrompt` and `listUnsentDraftsForClient` (when nothing else uses it) are deleted. `unsent_drafts.md` of both agent types is replaced by `message_thread.md` at the same position in the section list. It keeps: the thread shows delivered messages only; a reply that was not delivered is not shown and the client never read it; several client messages in a row are normal; every new fact of the last client message must be handled in this run. The section id changes on purpose (the owner asked to remove the block); the old link `#/agents/<type>/prompt/unsent_drafts` stops resolving. `CLAUDE.md` "Section links" needs no change (it names no such id).

**8. The trace keeps its rule for stored calls.**
`web/src/components/querySections.ts` keeps the `UNSENT DRAFTS` item rule, like the old `WHATSAPP CHANNEL` rule, so calls recorded before this change still show cards. The `conversation-trace` spec changes only for the rename of decision 10.

**9. Evals.**
The planner cases that give `unsent_drafts` lose that input; the adapter field is removed from `evals/stages.ts`. The case that tests the thrown-away reply is rewritten to give the waiting check result in `verification_results` instead. One new case: a rejected file from an earlier run plus a new client message about another topic → the reply must report the rejection. The paid planner run is the owner's decision.

**10. The block is named FILE CONTENT VERIFICATION RESULTS.**
Only the shown name changes: the value of `PLATFORM_SECTIONS.verification` in `prompt.ts`. The agent type screen reads its card title from that value, so it needs no own change. Code names stay (`buildVerificationResultsSection`, `verificationResultsForPrompt`, `PlanHints.verificationResults`, the `verification_results` input of the evals, `tests/verificationResultsSection.test.ts`): they are not shown to the model or to the admin. The system instructions name the block in 7 section files (`message_wording.md`, `send_at.md` and `household.md` of both agent types, `proven_facts.md` of the capital declaration); all 7 change in the same commit as the constant, and a test fails when a section file names a block that the input layout does not hold. `web/src/components/querySections.ts` matches a section by its exact name, so it gets a rule for the new name and keeps the rule for `VERIFICATION RESULTS` for calls recorded before this change, like `WHATSAPP CHANNEL`. The shorter name `FILE VERIFICATION RESULTS` was considered first; the owner chose the longer one, because it says what is verified: the content that was read from the file, not the file itself. It also matches the name of the step that reads that content, `file_content_extraction`.

## Risks / Trade-offs

- A delivered message that does not mention the result still clears it → accepted. The run that wrote that message had the result in its input or in its tie result, and the note on a rejected row stays in the document list.
- A message written in the same turn as a tie is delivered without the verdict, and it clears the result → same loss as today; the send call's result already tells the model. Not made worse.
- One record per document: when a document is checked twice before a delivery, only the last check is listed → correct for the reply, the client needs the final state.
- Without UNSENT DRAFTS the planner cannot see an offer or a question it wrote and never sent → it writes the reply again from the thread and the lists, which hold every fact. The system instructions already forbid treating an unsent reply as said.
- A section file of the system instructions keeps the old name → the planner looks for a block that does not exist. Covered by the test of decision 10 and by a search for the old name in task 3.3.
- The block now appears in more runs → a few more input tokens in the volatile part only; no cache mark moves.
- The planner's behaviour changes with no paid eval run → the task list keeps the eval run as its own unticked task for the owner.
