## Why

In the planner input of the annual report agent, the INTAKE QUESTIONS AND ANSWERS section sits after REQUIRED DOCUMENTS. The answers are the cause and the document list is the result, so the agent reads the result first. The answers also stop changing once every question is answered, while the document list keeps changing until the end of the collection, so today a block that changes often stands before a block that almost never changes.

## What Changes

- The INTAKE QUESTIONS AND ANSWERS section moves up inside the stable sections: it sits directly after CLIENT IDENTITY and directly before INTAKE STATUS.
- The stable sections of the annual report agent are then, in order: CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS.
- The text of the section does not change. The group of the section (stable) does not change. The cache marks stay where they are: the last stable section is still WEBSITE DOWNLOADS.
- The admin's agent type screen shows the block at its new place with no separate edit, because it reads the same layout list.
- The declaration of capital agent has no such section, so its input does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `intake-questions`: the requirement "The planner sees every question and its state" says the section sits after the document list. It changes to: directly after the client identity section and before the intake status section.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: one entry of `PLANNER_INPUT_LAYOUT` moves, and its `presentWhen` note says why it stands there.
- `tests/fixtures/plannerInput/annualReport-input.txt` and `annualReport-blocks.json`: the pinned input of the annual report agent is written again.
- `tests/plannerInputLayout.test.ts`: one new assertion on the order of the stable sections of the annual report agent.
- `docs/pipeline.md`: the row of `buildIntakeQuestionsSection` says "placed after the documents section".
- No database change, no API change, no change to the declaration of capital agent.
- Model behavior: the annual report planner reads its sections in a new order. The planner evals of the annual report agent (about $15 per run) are the check for this; running them is the owner's decision.
