## Why

The planner learns the result of a file check only once: in the result of its own `tie_file` call, or in the VERIFICATION RESULTS block of the one run that follows a website download. When the reply of that run is thrown away before it is sent (the client wrote again, or the reply waited for the morning), the next run no longer knows that the client never heard the result. Today the UNSENT DRAFTS block covers this gap in an indirect way: the planner reads its own old reply and may copy the news from it. The facts themselves are a better source than the agent's old wording of them.

## What Changes

- The VERIFICATION RESULTS block is renamed FILE CONTENT VERIFICATION RESULTS: in the planner's input, in the sentences of the system instructions that name it, on the agent type screen and on the conversation trace. Every result in the block is the verification of the content of one file, and the new name says so. Planner calls stored before this change keep the old name, and the trace still shows their block as cards.
- The FILE CONTENT VERIFICATION RESULTS block lists every file check that finished after the agent's last delivered message, in every planner run, until a message is delivered. This covers both kinds of check: a file the planner tied in an earlier run, and a file a website download delivered.
- The results are read from the stored check record of each document (`client_documents.verification`: `file_id`, `verified_at`, `passed`, `stalled`, `reasons`), not from a one-time hint of the run. The hint stays only for the outcomes that leave no record (check skipped, check failed with an error) and for the "empty batch" note of the run after a website download.
- The text of the block says that the client has not heard these results yet, and that the reply must report each of them.
- **BREAKING** (planner input): the UNSENT DRAFTS block is removed from the planner's input. The planner no longer reads replies it wrote and never sent.
- The `unsent_drafts` section of the system instructions is replaced by a section `message_thread`. It keeps the two rules of the old section that are still true: the thread holds only delivered messages, so several client messages in a row are normal; every new fact of the last client message must be handled in this run.
- The agent type screen no longer lists the UNSENT DRAFTS block; the FILE CONTENT VERIFICATION RESULTS card says when the block is sent under the new rule.
- Not changed: drafts are still stored, still shown on the conversation trace as discarded, still counted on the analytics tab. The trace still shows the UNSENT DRAFTS section of stored calls as cards. Code rules still ignore unsent drafts.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `verification-reply`: a file check result stays in the planner's input until the agent delivers a message; the two requirements that name the block use its new name.
- `planner-thread-context`: the unsent drafts block and its rules are removed; the rule that the thread holds only delivered messages stays as its own requirement.
- `planner-prompt-caching`: the volatile sections no longer include the unsent drafts.
- `admin-agent-type-page`: the example of a block that is not always sent is now FILE CONTENT VERIFICATION RESULTS.
- `planner-answer-tools`: the scenario of the run after a website download names the block by its new name.
- `conversation-trace`: the cards rule names FILE CONTENT VERIFICATION RESULTS, and keeps the rule for the old name for stored calls.

## Impact

- `src/agents/declarationOfCapital/plan.ts` (`buildPlannerPrompt`, `loadUnsentDrafts` removed, `verificationResultsForPrompt`), a new rules function for "checks since the last delivered message", `src/agents/declarationOfCapital/prompt.ts` (`buildVerificationResultsSection` text, `buildUnsentDraftsSection` and its layout entry removed, `buildPrompt` parameters), `src/db/queries/messages.ts` (`listUnsentDraftsForClient` removed if unused).
- System instructions of both agent types: `unsent_drafts.md` → `message_thread.md`, and the sentences of `message_wording.md` and `send_at.md` that describe when the block appears, and the block's name in every section file that names it (`message_wording.md`, `send_at.md`, `household.md` of both agent types, `proven_facts.md` of the capital declaration).
- The name itself: `PLATFORM_SECTIONS.verification` in `prompt.ts`, the item rule in `web/src/components/querySections.ts`, the comments in `src/agents/types.ts`, `verifyDocument.ts` and `evals/stages.ts`. Code names (`buildVerificationResultsSection`, `verification_results`) do not change.
- Evals: the `unsent_drafts` input of the planner cases and the adapter in `evals/stages.ts`; the planner evals need one paid run (owner's decision).
- Tests and stored texts: `tests/unsentDraftsSection.test.ts`, `tests/verificationResultsSection.test.ts`, `tests/plannerMessageCaching.test.ts`, `tests/agentTypeDescription.test.ts`, the fixtures under `tests/fixtures/`.
- Docs: `docs/agents.md`, `docs/pipeline.md`, `evals/README.md`.
- No migration. No change to the WhatsApp flow, to the file check itself, or to the cache marks.
