## Why

The annual report agent took its tools from the capital declaration agent. There, the model once returned one big answer that code translated into actions, and the tools still carry that shape:

- Two tools work only together. `set_required(required)` is refused unless `add_instance` is called in the same step, and `add_instance` is refused on a line that is not settled yet. A model that makes one call per step can never satisfy this. Every one of the 41 real planner runs recorded locally since 2026-10-01 made one call per step.
- A message can leave before the agent knows what happened. When the message comes in the same step as another call, the message is sent even if the other call was refused, or the file it speaks about was rejected.
- The AI tests hide both problems. They judge all the calls of a run as if they came in one step, so a run that fails in the real system passes the test.
- The tool names are short and unclear ("set required", "add instance").

## What Changes

This change is for the annual report agent only.

- **BREAKING** (model-facing) The two linked tools are replaced by two tools that each work alone: one adds one required document to the client's list, one marks a document type as not required. Adding works on an open line, on a line that was marked not required, and on a type that already has documents.
- **BREAKING** (model-facing) Every tool except the three reminder tools gets a long name that says what it does (the table is in the capability `annual-report-planner-tools`). The trace shows the new names. Steps stored under the old names stay readable.
- Every tool checks its own call: its own parameters, against what the client's list and the run look like at that moment. A refused call changes nothing and never blocks another call.
- A call that ends the run must be the only call of its step. When it comes together with other calls, the other calls run, the ending call is refused and nothing is sent. The model reads the results and ends the run in a later step.
- The result of a call says what to do next in four places where one call must be followed by another: an answer was recorded, a file was rejected, the office was asked, the last open item was settled.
- A document is not added twice: adding a name that is already on the list under the same type is refused, and the answer names the existing document.
- A run may take 50 steps instead of 12, because a client can answer many of the 17 questions in one message and each answer is its own call.
- Attaching a received file is one call. Today the instructions ask for two calls (`tie_file` and `mark_collected`).
- The AI tests of this agent judge each step the way the real system does, with the real refusals.
- The capital declaration agent does not change: same tools, same instructions, same 12 steps. It has the first two problems too; that is a separate decision.

## Capabilities

### New Capabilities
- `annual-report-planner-tools`: the tools of the annual report planner: their names and parameters, how each call is judged alone, the rule that an ending call stands alone in its step, the next step named in a result, the step limit, and how the AI tests judge a run.

### Modified Capabilities
- `annual-report-agent`: the fixed tool list of the type.
- `planner-answer-tools`: the shared tool set, the one-message rule and the step limit apply to the annual report type only where `annual-report-planner-tools` does not say otherwise.
- `verification-reply`: a message in the same step as a file is refused for the annual report type, not sent.
- `conversation-trace`: steps carry the new tool names; old steps stay readable.
- `intake-questions`: the answer-recording tool has its new name.
- `admin-agent-type-page`: the annual report's tool cards and instruction parts show the new names.

## Impact

- Code: a new folder `src/agents/annualReport/tools/`, the step runner in `src/agents/declarationOfCapital/plan.ts`, the profile (`collectorProfileTypes.ts`), the step limit in `src/llm/llmCall.ts`, the trace names in `src/audit/audit.ts` and `web/src/`, the admin lookup in `src/api/llmAdmin.ts`.
- Instructions: the annual report's section files that name tools, and the input texts built in `prompt.ts`.
- AI tests: `evals/stages.ts` and the cases `ar_01` to `ar_20`.
- No database change.
- Cost: a run that changes the list and answers takes at least two steps. Recorded runs already do this, so no rise is expected there. The first request after the deploy writes the prompt cache again.
- Depends on `annual-report-weekly-reminders`: this change builds on its tool list and must be archived after it.
