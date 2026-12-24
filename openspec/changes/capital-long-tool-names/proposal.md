## Why

The tools of the declaration of capital planner have short names: `set_required`, `add_instance`, `tie_file`. A person who reads the trace cannot tell what such a tool does. The owner opened a refused `set_required` step and asked what the tool is about. The annual report agent already has names that say what each tool does (`mark_document_type_as_not_required`); its engine support is built and the declaration of capital agent does not use it yet.

## What Changes

- The declaration of capital planner offers its fifteen tools under long names. A tool that both agent types have gets the same name in both. Three tools exist only here and get new names: `decide_if_document_type_is_required` (was `set_required`), `record_property_purchase_cost_stated_by_client` (was `state_cost`), `record_vehicle_details_stated_by_client` (was `state_vehicle`). The full list is in the `planner-answer-tools` delta.
- Every text the model of this agent type reads names the tools by the long names: the system instructions, the tool descriptions, the loop rule, the result of every call and every refusal.
- The trace stores the steps of new runs under the long names. Steps stored before keep their short names and stay readable, with the same icon, label and details.
- The tools tab of the agent type screen shows the long name and, in small text, the shared name. An old address with a short name opens the same card.
- Not changed: what any tool does, its parameters, the checks, the order of execution, the annual report agent, and the shared names the code and the code checks use. **BREAKING** for the model only: a call by a short name is refused as a tool that is not offered.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: a new requirement that lists the long names of the declaration of capital agent and says that every text the model reads uses them.
- `conversation-trace`: the requirement "Every accepted tool call is executed and recorded as its own step" — a step is named after the name the model called, for both agent types.
- `admin-agent-type-page`: a new requirement — a tool card shows the offered name and the shared name, and an old address still opens the card.

## Impact

- Server: a new name list and tool list for the agent type (`src/agents/declarationOfCapital/`), `profile.ts`, the ten prompt section files of the agent type that name tools, `src/agents/shared/prompt/scheduling_contract.md`, the tool descriptions in `decisionTools.ts`, the refusal and result texts in `checks/planner/`, `decisionSchema.ts`, `decisionJudge.ts`, `plan.ts` and `toolStepDetails.ts`, the ending tools of `src/llm/answerChecks.ts`.
- Web: `stepGlyph.ts` and `stepSummary.ts` (the three new names), the tools tab.
- Tests and AI tests: `evals/cases/planner.json`, `evals/stages.ts`, the unit tests that name tools. A paid run of the planner AI tests is needed after the change and waits for the owner's yes.
- Docs: `docs/agents.md`, `docs/pipeline.md`, the "Tool links" section of `CLAUDE.md`.
- The system instructions change once, so the first planner call after the deploy writes the prompt cache again. No migration.
