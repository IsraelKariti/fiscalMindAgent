## Why

The block `INTAKE QUESTIONS` of the planner's input holds, for each fixed question of the annual report agent, the question and also the answer recorded so far. Its name says only "questions", so the name does not tell the model or the admin that the answers are there.

## What Changes

- The block is renamed to `INTAKE QUESTIONS AND ANSWERS`. **Changed**: today its name is `INTAKE QUESTIONS`.
- The content of the block does not change.
- Every text that names the block uses the new name: the sections of the annual report agent's system instructions, the input-safety block, the sentence of `INTAKE STATUS` about unanswered questions, and the description of the `record_answer` tool.
- The agent type screen shows the new name on the block card.

Only the annual report agent has this block. The capital declaration agent is not changed.

Not in this change: the id of the instructions section `intake_questions` (its file name and its address stay), and the stored LLM calls in `evals/data/`, which keep the old name as history.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the three requirements that name the block use the new name ("The screen shows every block in the order it is sent", "The template block is shown as parts", "The screen shows the intake questions and the document types").

## Impact

- `src/agents/declarationOfCapital/prompt.ts` (`INTAKE_QUESTIONS_SECTION`), `src/agents/declarationOfCapital/decisionTools.ts` (`record_answer` description).
- `src/agents/annualReport/prompt/`: `opening.md`, `goal.md`, `intake_questions.md`, `message_wording.md`, `action_3_end_run.md`.
- Tests and stored requests in `tests/fixtures/`; `docs/agents.md`, `docs/pipeline.md`.
- The system instructions of the annual report agent change, so the planner evals should be run before production relies on it. They were not run in this change, by the owner's decision.
