## Why

The planner of the declaration of capital agent marks a document type as required with one call, and adds each concrete item (a bank account, a fund) with another call. The code accepts the decision only when both come in the same turn. The model sends them in two turns.

Evidence:

- Production, 2026-12-24: turn 1 held the decision alone and was refused; turn 2 held the two items alone and was refused.
- The new AI test case `dec_66` (the same client message), Claude Haiku 5.5: the decision in turn 1, the item in turn 2.
- The two stored full runs of the AI tests: in 6 of the 7 runs that decided a row as required, the decision stood alone in its turn.

Two causes:

1. The instructions tell the model to do it in two steps. The description of the decision tool says "required (then add_instance for each concrete item)". The prompt section of this action says the same in Hebrew ("and then call …").
2. The AI tests do not show the problem. For this agent the test tool answers every call with a fixed text ("resolved required") and judges the calls of all turns as one. So a decision in turn 1 and its item in turn 2 pass, while the app refuses both. The annual report agent's tests already judge each step with the live checks.

Since `refusal-notes-name-the-tools` the refusal tells the model what to send, so a run recovers. It still loses one turn for every such decision.

## What Changes

- The description of the decision tool and the prompt section of the clarify action say that the decision and the call for each of its items go in the same turn, and that a required decision alone is refused. The word "then" is removed from both.
- The AI tests of the declaration of capital planner judge each turn with the checks of the app, before the model's next turn:
  - a call the checks refuse is answered with the real refusal text;
  - an accepted change is visible to the checks of the next turns (a row decided in turn 1 is a decided row in turn 2);
  - only the outcome of a file check stays a fixed text of the test case.
- A refusal that the model puts right later in the run does not fail a case. It is counted as a corrected refusal and shown in the report.
- A test case may set the highest number of corrected refusals it accepts. The three cases that decide a row as required (`dec_03`, `dec_35`, `dec_66`) accept none: they fail when the decision and its items come in two turns.
- Stored answers are judged the same way when they are judged again.
- Two faults of the app, found while the tests were built against it, are fixed (declaration of capital agent only):
  - After a turn that changed the list with no file attach, the checks of the next turn still read the old list. A second item added one turn after its row was decided was refused with "is not marked required yet".
  - An accepted add call that named no file was answered "done": no id of the row it created, and no step in the trace. In a turn with a file attach the add result also left the id out.

Not changed: the checks and their refusal texts, the tools and their parameters, the annual report agent.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: the decision tool says its items come in the same turn; the AI tests of the declaration of capital planner judge a run turn by turn with the live checks.

## Impact

- `src/agents/declarationOfCapital/decisionTools.ts` (the description of `set_required`; the declaration of capital agent receives it under the name `decide_if_document_type_is_required`).
- `src/agents/declarationOfCapital/prompt/action_1_clarify.md`.
- `src/agents/declarationOfCapital/plan.ts` (the two faults) and the new `intakeState.ts` (the function that builds the list state, moved out of `plan.ts` so the tests call the same one).
- New `evals/capitalRun.ts` (a run with the client in memory, as `evals/annualRun.ts` is for the annual report agent); `evals/stages.ts` (the executor and the judge of a declaration of capital case); `evals/cases/planner.json` (three cases); `evals/README.md`.
- The system prompt of the declaration of capital planner changes once, so its cache is written again once.
- The pass counts of the AI tests will change: runs that pass today only because all turns are judged as one will fail. The stored runs are judged again for free to give the new starting numbers.
- The paid `planner` AI tests run only after the owner says yes.

## Non-goals

- Accepting a required decision without an item, or holding it until a later turn.
- One tool that takes the decision and its items together (the tools stay flat).
- The annual report agent: its add tool works alone and decides the row itself.
