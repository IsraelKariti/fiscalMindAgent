## 1. The list of judgments and the gate of the judge

- [ ] 1.1 Add `src/agents/shared/messageJudgments.ts`: the three judgments (`grounded`, `asks_open_only`, `reports_file_results`), each with its Hebrew name, its Hebrew line and its question taken by key from `src/llm/answerChecks.ts`. Verify with a unit test that every judgment key exists in `ANSWER_CHECKS` with a `judgeQuestion`.
- [ ] 1.2 Add the check files in `src/agents/shared/checks/message_judge/` (`judgmentsComplete`, `judgmentEvidenceGiven`, `judgmentEvidenceVerbatim`, `judgmentReasonLength`, `judgmentReasonNoSectionCode`, `messageJudgeRefusal`), one function per file, and their entries in a new file of `src/agents/shared/codeCheckEntries/` that `CODE_CHECKS` includes. Verify `tests/codeChecks.test.ts` passes.
- [ ] 1.3 Add `src/agents/shared/messageJudgeRules.ts`: the zod schema of the answer and `validateMessageJudge(raw, context)` that returns `result`, `reason`, `checks` and, per judgment, `passed` / `failed` / `not_applicable` / `not_decided`. Add the module to `RULE_FILES` in `tests/codeChecks.test.ts`.
- [ ] 1.4 Add `tests/messageJudgeRules.test.ts` and put it in the `test` script of `package.json`: a full pass, a kept failure, a failure with a quote that is not found, a failure with no quote, a reason over 300 characters, a reason with the section code, a missing judgment, an unknown result value, and the exact `checks` list for a pass and for a failure. Verify `npm test` passes.

## 2. The judge call

- [ ] 2.1 Register the purpose `message_judge` in `LLM_CALL_PURPOSES` (`src/llm/modelCatalog.ts`) with its default model rule (Claude Haiku 5.5 when the Anthropic key is set, else the server's default), and the action `validate_message_judge` in the `AuditAction` union (`src/audit/audit.ts`). Verify `npm run typecheck` passes.
- [ ] 2.2 Add `src/agents/shared/messageJudge.ts`: `MESSAGE_JUDGE_PROMPT`, `buildMessageJudgeCall(...)` that returns the exact `LlmCallSpec` (system instruction: the prompt with the questions and the untrusted-data doctrine; user turn: the planner input, the calls of the run with their results, and the message, each inside nonce fences; temperature 0), and a `promptValues` function for each value code builds. Verify with a unit test that the request holds the three questions, the fenced input, the calls with their results and the message, and does not hold the planner's system instructions.
- [ ] 2.3 Describe the stage in `src/llm/llmStages.ts` (`TEMPERATURES`, `STAGES` with `nameHe`, `noteHe`, `runsWhenHe`, gate `validate_message_judge`, the schema), add the Hebrew meaning of every new variable in `STAGE_PLACEHOLDER_MEANINGS` and its entry in `STAGE_VARIABLES`. Verify `tests/llmStages.test.ts`, `tests/agentTypeStages.test.ts` and `tests/stageVariables.test.ts` pass.

## 3. The mode

- [ ] 3.1 Add migration `114_message_judge_mode.sql`: one `app_settings` row per agent type, key `message_judge_mode:<agentType>`, value `record_only`, `ON CONFLICT DO NOTHING`. Verify `npm run db:migrate` runs locally and the two rows exist.
- [ ] 3.2 Add the reader and the writer of the mode next to the per agent type model settings, with the same cache rule, accepting only `off`, `record_only` and `blocking`. Verify with a unit test that a missing row reads as `record_only` and a bad value is refused.

## 4. The judge inside a planner run

- [ ] 4.1 In `src/agents/declarationOfCapital/plan.ts`, keep on the run the input text of the planner call and the running list of calls with their results over all turns, and a counter of judge refusals in `RunState`. Verify with a unit test of the turn executor that the list holds the calls of earlier turns.
- [ ] 4.2 Add `judgeDraft(run, call, reply)` in `messageJudge.ts` and call it in `runTerminals` between `judgeMessage` and `scheduleReply`, for the two message tools by their shared names. It reads the mode, runs `runLlmCall(buildMessageJudgeCall(...), { log })` with the run id and the turn in the log context, runs the gate, records the step `validate_message_judge` (`turn`, `result`, `checks`, `mode`, `outcome`, `refusalsInRun`), and returns scheduled or refused. Verify with tests that play a canned judge answer: blocking with a kept failure refuses the call and schedules nothing; a pass schedules; mode `off` runs no call.
- [ ] 4.3 Fail open: an error of the judge call or an answer that fails the gate as a whole schedules the message and records the outcome `not_judged` with the cause. Verify with a test where the judge call throws: the message is scheduled and the step holds the warning.
- [ ] 4.4 The limit: after two judge refusals in a run, a further failed judgment is recorded with the outcome `limit_reached` and the message is scheduled. Verify with a test of a run with three failing drafts: two refusals, then a scheduled message.
- [ ] 4.5 Record only: with the mode `record_only`, a failed judgment records the outcome `record_only` and the message is scheduled. Verify with a test.
- [ ] 4.6 In `executeTurn`, add the check `message_judge` to the `validate_message` row of a turn in which the judge ran, with the note the spec gives for each outcome, and do not add a `business_rules` entry for a call the judge refused. Verify with a test of the exact `checks` list of a turn with a judge refusal and of a turn with no message.
- [ ] 4.7 Update the comment in `src/audit/planRunScope.ts`, and add a case with a `message_judge` call to the tests of `src/db/queries/draftOutcomes.ts` and `src/db/queries/versionCost.ts`: the cost of the draft includes the judge call, and the number of cycles does not change. Verify the tests pass.

## 5. The admin route and the tab

- [ ] 5.1 Add `GET` and `PUT /api/admin/agent-types/:agentType/judge` (admin only): the mode, the model of the stage, and the judgments with their Hebrew texts and their questions; `PUT` saves the mode. Verify with route tests: an admin reads and saves, a user who is not an admin is refused, a bad mode is refused, an unknown agent type gets 404.
- [ ] 5.2 Add the tab key `judge` after `checks` in `web/src/components/admin/routePaths.ts` and the tab label "בדיקות שופט על הודעות" in `web/src/i18n.tsx`. Verify `#/agents/declaration_of_capital/judge` opens the tab and a refresh stays on it.
- [ ] 5.3 Add `web/src/components/admin/AgentTypeJudge.tsx`: the mode picker with its three values and their Hebrew lines, an in-page confirmation after a save, the name of the judge's model as a link to the models tab, a link to the stage card, and one card per judgment with its own address and a copy-link control. Verify in a browser on both agent types: the three cards show, the mode saves, and `#/agents/annual_report_assistant/judge/grounded` marks the card.
- [ ] 5.4 Add the Hebrew labels of the new purpose (`llmPurposeLabels`), of the gate (`codeGateLabels`) and of the check keys (`gateCheckLabels`: `judgments_complete`, `message_judge`, and the three judgment keys). Verify in the trace of a local run that the judge rows show Hebrew labels and sit in the run block under the line of their turn.
- [ ] 5.5 Check in a browser 1440 pixels wide that the ten tabs of the annual report agent and the nine tabs of the capital declaration agent fit in one row; reduce the gaps of the tab row if they do not. Verify with a screenshot.

## 6. Evals and docs

- [ ] 6.1 Add the eval adapter of `message_judge` in `evals/stages.ts` (build with `buildMessageJudgeCall`, judge with `validateMessageJudge`, then compare the result of each judgment) and `evals/cases/message_judge.json` with about ten cases: a clean message, an invented fact, a request for an approved document, a missing file result, a file result reported correctly, a message with no request, a template message, a client message that addresses the judge. Verify the cases load with the re-judge command of the harness, with no model call.
- [ ] 6.2 Ask the owner before any paid run. With a yes, run the evals of `message_judge` on the configured model and report the score per judgment.
- [ ] 6.3 Update `docs/pipeline.md` (the junction `judgeDraft` before a message is scheduled), `docs/agents.md` (the new stage and its gate) and `CLAUDE.md` (a "Judge links" section for `#/agents/<agentType>/judge/<judgmentKey>`: the judgment is the entry with that key in `src/agents/shared/messageJudgments.ts`). Verify the three files name the new function, step and address.

## 7. Whole flow

- [ ] 7.1 Run `npm run typecheck` and `npm test` and verify both pass.
- [ ] 7.2 With the owner's dev stack running and the mode on "blocking", make one local planner run that writes a message, and verify in the conversation trace: the `message_judge` call and the `validate_message_judge` step are inside the run block, the `validate_message` row lists `message_judge`, and the cost of the draft includes the judge call. This run makes one paid judge call, so ask the owner first.
- [ ] 7.3 After the owner deploys, verify on production through the owner's Chrome that both agent types show the judge tab on "record only" and that a new planner run records a judge call.
