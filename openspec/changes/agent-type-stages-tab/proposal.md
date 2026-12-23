## Why

An agent sends six kinds of requests to a model (the six LLM stages). The agent type screen (`#/agents/<agentType>`) shows the instructions of only two of them: the planner on the prompt tab and the file check (`file_content_extraction`) on the documents tab. The admin who opens the agent's screen does not see that the other stages exist, and does not see their instructions.

The other stages are visible only on the global "LLM stages" screen. That screen is in English, mixes the agent types in one card, and shows the file classification instructions with the wording of the declaration of capital only. It has no address per stage and no link from the agent's screen.

## What Changes

- The agent type screen gets a new tab, "שלבים", fourth in the row: prompt, variables, documents, stages, models.
- The tab shows one card per LLM stage this agent type runs, in the order of the "LLM stages" screen. A stage the agent type never runs is not shown (the annual report agent has no `questionnaire_schema_mapping` card).
- A closed card shows the Hebrew name of the stage, its key (for example `file_classification`) and one line that says what the stage does.
- An open card shows, for this agent type:
  - when the stage runs;
  - the name of the code check that checks its answer;
  - the model and the backup model the stage runs on now, read-only, with a link to the models tab;
  - the full instructions the stage sends, with the `{{variables}}` highlighted and not filled, and a copy control. A stage that has two texts (the `injection_detection_llm` stage: one for a text, one for a file) shows both, each under its own title;
  - the variables of these instructions, each with its meaning in Hebrew;
  - the build of the user message;
  - the answer the model must give, as a table of fields.
- The instructions are the ones of this agent type. The `file_classification` card of the annual report agent shows the annual report wording about the tax year, not the wording of the declaration of capital.
- The two stages whose instructions another tab already shows whole do not show them again. The `planner` card links to the prompt tab. The `file_content_extraction` card links to the documents tab. Both cards still show when the stage runs, its code check and its models.
- The tab and every card have their own address: `#/agents/<agentType>/stages` and `#/agents/<agentType>/stages/<stageKey>`. Each card has a copy-link control.
- The tab is read-only. Nothing the models receive changes.

Not in this change:

- The global "LLM stages" screen. It stays as it is.
- Changing a model from this tab. The models tab does that.
- Editing a text from the screen.
- The list of the requests each stage sent (the "LLM calls" screen).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the requirement "The screen has tabs" changes (a fifth tab, its place in the order, its address); new requirements describe the stages tab, the content of a stage card, the two cards that link to another tab, and the address of a card.

## Impact

- Backend: one new read-only admin route, `GET /api/admin/agent-types/:agentType/stages`, and one function that builds its answer from the stage list the "LLM stages" screen already reads (`src/llm/llmStages.ts`), the stages of the agent type (`llmStagesOfAgentType`) and its profile (`src/agents/shared/`, `src/api/admin.ts`, `src/api/router.ts`).
- Backend: `src/llm/llmStages.ts` gets a stable key per instructions text of a stage and the Hebrew meanings of the variables of the stage instructions. The answer of `GET /api/admin/llm-stages` keeps every field it has today.
- Frontend: a new tab component, the route (`web/src/components/admin/routePaths.ts`), the API client (`web/src/api.ts`), Hebrew strings (`web/src/i18n.tsx`), styles.
- Tests: `tests/adminRoute.test.ts`, a new test for the answer of the route.
- Docs: `docs/agents.md` (the tabs of the screen), `CLAUDE.md` (how to read a pasted stage link).
- No database migration, no LLM call, no change to any prompt, no change to the planner request or its cache.
