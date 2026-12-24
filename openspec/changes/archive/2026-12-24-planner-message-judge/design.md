## Context

One planner run is a loop of turns (`src/llm/toolLoop.ts` · `runToolLoop`). After every turn, `plan.ts` · `executeTurn` runs the code checks of every tool call of that turn. A message is an ending call: `runTerminals` → `judgeMessage` (the code checks of the message: the 24 hour window, the template rules, the send time) → `scheduleReply`. A refused call changes nothing; the planner reads `refused: …` as the result of the call and answers again in the next turn. A run has at most 12 turns.

The repo already has a rule for every model call: its answer passes a named code gate before anything uses it (skill `add-llm-stage`), every check of a gate is one function in its own file with an entry in `CODE_CHECKS`, and every stage is described once in `src/llm/llmStages.ts`. The stages tab, the code checks tab and the models tab of the agent type screen read these lists, so a new stage shows on them with no frontend edit.

The model testing tab already has the wording of the questions: `src/llm/answerChecks.ts` holds `judgeQuestion` for `grounded`, `asks_open_only` and `reports_file_results`. Those questions were used by a Claude Code session on several hundred saved answers, so their wording is tested.

The trace groups the rows of a planner run by an id each row recorded (`conversation-step-blocks`, migration 113). A code step records its run through `src/audit/planRunScope.ts`. An LLM call records a run only when its own log context carries one, and today only planner calls do.

The user decided: one judge call with several judgments, and only on a turn that writes a message.

## Goals / Non-Goals

**Goals:**
- A wrong message is stopped before it is scheduled, with the same refuse-and-retry mechanism the code checks use, so the planner needs no new behaviour.
- The judge is a normal stage: a prompt, a gate, checks in their own files, a model setting, evals, rows in the trace.
- The admin can turn the judge on in steps (record only, then blocking) and can turn it off without a deploy.
- A broken judge never stops a conversation.

**Non-Goals:**
- No judgment about tool calls that change the document list. That needs a judge on other turns too.
- No change to the planner prompt, to the planner tools or to any code check.
- No statistics screen. The trace and the LLM calls list are enough for the first version.
- The model testing tab keeps its own judge (a Claude Code session) and its own data.

## Decisions

### 1. Where the judge is called
In `plan.ts` · `runTerminals`, for the two message tools (by their shared names, so the annual report agent's own tool names are covered), between `judgeMessage` and `scheduleReply`. New single-purpose function `judgeDraft(input, deps)` in a new module `src/agents/shared/messageJudge.ts`. It takes its three outside actions (ask the model, read the mode, record the step) as `deps`, so a test plays a canned answer. `runTerminals` calls it through `judgeReply(run, call, message)` in `plan.ts` and, on a refusal, calls the existing `refuseCall`. A run started for a test (`startRunWithoutModel`) has no judge unless the test gives one. `docs/pipeline.md` gets the new junction.

Why here and not inside the tool loop: `runTerminals` is the one place that knows the code checks passed and still can refuse. Alternative considered: a judge after the draft is stored, which holds the message for a person. Rejected: it adds a new state of a message and a new screen; refusing inside the run reuses what exists.

### 2. What the judge reads
- System instruction: a fixed judge prompt (`MESSAGE_JUDGE_PROMPT`) with the rules of judging and the list of questions, built from the list of judgments. The rules for untrusted text are written inside the prompt itself, with the section code of the call (`{{token}}`), as in the injection screen; the planner's shared doctrine is not sent.
- User turn, inside nonce fences (`agents/shared/promptSafety.ts`): (a) the input of the planner run, the same text the planner got; (b) the tool calls of the run so far, each with the result text the planner got; (c) the message as the client will read it.

The planner's system instructions are not sent. The three judgments depend only on the input: is a fact in it, is a document open in it, is there a new file result in it. Leaving the instructions out makes the call about half the size. This is why `one_request` and `timing_fits_rules` are not in the first list: their questions say "as the instructions define".

The section code of the judge call is a new random code per call (`makeFenceToken`). The planner input inside it still carries the planner's own code, so the gate knows both codes and treats a reason or a quote that holds either as not decided.

`PlanRun` must carry the input text of the planner call and the calls with their results across turns. The turn executor already has both for the current turn (`run.calls`, `run.turnResults`); the run keeps a running list.

The questions are taken from `answerChecks.ts` (`judgeQuestion`) by key, so the live judge and the model testing tab cannot drift apart. The list of live judgments is its own small file (`src/agents/shared/messageJudgments.ts`): key, Hebrew name, Hebrew line, and a reference to the question.

### 3. The answer and its gate
Schema: `{ judgments: [{ key, result: 'passed' | 'failed' | 'not_applicable', reason, evidence }] }`, one entry per key. Following `add-llm-stage`: rules module `src/agents/shared/messageJudgeRules.ts` with `validateMessageJudge(raw, context)`; checks in `src/agents/shared/checks/message_judge/` (home `shared`): `judgmentsComplete`, `judgmentEvidenceGiven`, `judgmentEvidenceVerbatim`, `judgmentReasonLength`, `judgmentReasonNoSectionCode`; entries in a new file of `codeCheckEntries/`.

The gate reports `judgments_complete` and one entry per judgment key (see the `code-gates` delta). The per-judgment helper checks decide whether a `failed` stays failed or becomes "not decided"; they are listed on the code checks tab with `traceKey` set to the key of the judgment they act on, or null.

Why a quote is required: the same rule protects the model testing tab from a judge that fails an answer for a reason it invented. A refusal the planner cannot map to a sentence is also less useful to the planner.

Alternative considered: no gate, trust the schema. Rejected: owner rule "every result schema has a code verification".

### 4. The refusal text
`<tool>: the message judge failed <key>: <reason> (quote: "<evidence>")`, one clause per failed judgment, then `— nothing was sent; write the message again without this fault`. `refuseCall` puts `refused: ` in front, as for every refusal. The text is built in a check file (`checks/planner/messagePassesJudge.ts`, check `message_passes_judge` of the planner stage), as the tests of `codeChecks.test.ts` require for failure texts.

The reason is text a model wrote after reading client text, and it goes back to the planner. It is limited to 300 characters, it may not hold the fence token, and it arrives as a tool result, which the planner already treats as data. The planner has read the same client text itself, so the judge opens no new path for client text.

### 5. Fail open, and the limit of two refusals
A judge error or an unusable answer schedules the message (spec: "A judge that fails does not stop the message"). `judgeDraft` catches the error of `runLlmCall`, records the warning, and returns "not judged". This includes a provider outage of the judge's provider: the planner run is not put on hold because of the judge.

`RunState` gets a counter of judge refusals. At two, a further failed judgment is recorded and the message goes out. Without the limit a judge that always fails would push every run to the 12 turn cap, and the run would fail with no message at all, which is worse for the client than a message with a possible fault.

Alternative considered: fail closed (no message when the judge is down). Rejected for the first version: the judge is a second layer on top of the code checks, and the platform has no customers yet who expect it.

### 6. The mode
One `app_settings` row per agent type, key `message_judge_mode:<agentType>`, values `off` | `record_only` | `blocking`. Migration 114 inserts `record_only` for both agent types. Read at the start of every run, next to the model settings (same module as the per agent type model settings, same cache rule). Route: `GET` and `PUT /api/admin/agent-types/:agentType/judge` (admin only): the mode, the model of the stage, and the list of judgments with their texts.

In `record_only` the judge runs in the same place and waits for its answer, so the trace shows the truth about what blocking would do. It costs the same as blocking.

### 7. The trace
- The `message_judge` call passes the run's id in its log context (`planRunId`) and the turn, so its row joins the run block. `src/audit/planRunScope.ts` says today that only planner calls record a run and that the cost screens rely on it. Checked: `draftOutcomes.ts` sums the cost of all calls of a run id, so the cost per draft will include the judge, which is the true cost of the draft; `versionCost.ts` counts distinct run ids, which does not change. The comment in `planRunScope.ts` is updated, and both queries get a test case with a judge call.
- The step `validate_message_judge` is recorded with `recordAudit` inside the run scope, with `detail.turn`, `detail.result`, `detail.checks`, `detail.mode`, `detail.outcome` (`scheduled` | `refused` | `limit_reached` | `record_only` | `not_judged`) and `detail.refusalsInRun`.
- `executeTurn` adds the check `message_judge` to the checks of the turn's `validate_message` row. A judge refusal must not also add a `business_rules` failed entry for the same call: line 384 of `plan.ts` adds one for every refused result today, so the judge refusal is marked and skipped there.
- New labels in `web/src/i18n.tsx`: the purpose, the gate title, the check keys. No new trace component.

### 8. The tab
New component `web/src/components/admin/AgentTypeJudge.tsx`, modelled on `AgentTypeChecks.tsx` (cards, own address, copy link). Tab key `judge` in `routePaths.ts`, placed after `checks`. The mode picker is a segmented control with an in-page confirmation (no browser popup).

### 9. Temperature and model
Temperature 0 in `TEMPERATURES`. Start model: Claude Haiku 5.5. Migration 114 writes it as the saved model of the stage for both agent types, because a stage has no default of its own in code: a stage with no saved model follows the platform-wide model. On a deployment with no Anthropic key the saved model is not available, so the stage follows the platform-wide model, as every stage does. The judge can run on another provider than the planner; the request is built provider-neutral through `runLlmCall` like every stage.

### 10. The judge call under its turn in the trace
A model call has no turn of its own in the trace, and the judge call belongs to one turn of a run. Migration 114 adds `llm_calls.plan_turn`; the judge call records its turn there, and the trace (`stepBlocks.ts` · `turnOfRow`) puts the call under the line of that turn, next to the `validate_message_judge` step. The step is a warning in the trace for every outcome except a scheduled message.

## Risks / Trade-offs

- [The judge fails a good message] → The planner loses a turn and writes again. The quote rule, the limit of two refusals and the "record only" start reduce the harm. The admin reads the refusals in the trace before switching to blocking.
- [The judge passes a bad message] → Same as today. The judge only adds a chance to stop it.
- [Cost: every message costs one more call of about the planner's input size, with no cache hit on the first call of a client] → The request is not marked for the cache: a judge call is usually the only one of its run, so writing the cache would cost more than a later read saves. Haiku is the start model. Mode "off" stops the cost at once.
- [Speed: the message is scheduled a few seconds later] → Accepted. A reply already waits for the planner.
- [Injection: client text reaches a model whose answer can block or pass a message] → The judge can only pass or refuse a message. Passing equals today's behaviour. A forced refusal costs at most two turns per run, because of the limit.
- [Ten tabs must fit in one row at 1440 pixels on the annual report agent, and two labels are long] → Checked in a browser during the build. If they do not fit, the tab row gets smaller gaps; the labels stay.
- [The annual report agent ends many runs with `ask_next_questionnaire_question`, which the judge does not read] → Stated as out of scope. The reply there is short and the question is written by code.

## Migration Plan

1. Deploy with migration 114: both agent types on "record only". The judge runs on Haiku 5.5, the model the migration saves for the stage. No message is refused.
2. The admin reads judge results in the trace for some days.
3. The admin switches an agent type to "blocking" on the judge tab.
4. Rollback: set the mode to "off" on the tab. No deploy is needed. The migration only adds settings rows.

## Open Questions

- After the first week on "record only": should `one_request` or `answers_client` join the list? Each needs a question that does not depend on the planner's instructions.
- Should the judge also read the reply of `ask_next_questionnaire_question` on the annual report agent? This is a later change.
