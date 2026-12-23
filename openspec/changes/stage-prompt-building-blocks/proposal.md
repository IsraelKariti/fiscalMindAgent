## Why

The stages tab of the agent type screen shows the instructions of a stage with their `{{name}}` variables, but it hides the second half of every request: the code that builds the value of each variable. The admin sees `{{catalog}}` and one line of meaning, and cannot see which function builds it, which texts that function reads, or what the value looks like. The `file_content_extraction` card shows no instructions at all, only a sentence that points to the documents tab. And on the documents tab the three catalog texts of a document type (item name, description, recognition guidance) sit beside the file check instructions with no word on which calls read them, so the admin takes them for parts of the file check.

A request to a model has two building blocks: a fixed text with variables, and the functions that build the values. Both must be visible. This change does it for the five stages that are not the planner, on both agent types (the declaration of capital and the annual report); the planner is a later change.

## What Changes

- **The functions get their own tab.** The agent type screen gets a "functions" tab ("פונקציות") between the stages tab and the models tab, on both agent types. It shows one card per function that builds the value of a stage variable for this agent type: the name of the function, one Hebrew line on what it does, the stages and variables that use it (links to the stage cards), the texts and data it reads (for example "the item name and the description of each document type of the catalog"), an example of its value, and its code. Every card has its own address: `#/agents/<agentType>/functions/<functionName>`.
- **Every variable of a stage shows where its value comes from.** On a stage card each variable shows, beside its meaning, one Hebrew line on where the value comes from; and, when code builds the value, the name of the function as a link to its card on the functions tab. The code is shown on the functions tab only.
- **Every variable shows an example value.** On the stage card and on the function card, the real function runs on example input of this agent type (its catalog, the last ended tax year, the first document list of a new client), and the card shows the result in a block that opens. The card says in Hebrew what the example was built from.
- **The file check card shows its instructions.** The `file_content_extraction` card gets a document type picker. It shows the full instructions, the variables, the user message and the answer form of the chosen document type, and a link to the card of that type on the documents tab. It no longer shows the sentence that only points to the documents tab. The planner card is unchanged.
- **Every catalog text names who reads it.** On a document type card of the documents tab, the item name, the description, the recognition guidance and the papers each show a line that names the stages that get the text (with the variable or the input section that carries it, and a link to the stage card), the code steps that copy it into a list item, and whether the file check instructions of this type hold a fixed copy of it.
- **Every function that builds a variable value is its own file.** The functions move to a `promptValues` folder, one function per file, with no change in what they return. Values that the request builders compute inline today (the list items of the classification call, the two key lists) become named functions there. The functions tab shows the code by showing that file. No request to a model changes.

Not in this change: the planner card, the variables of the user message, a way to edit a text or a function, the global "LLM stages" screen (`#/llm-stages`), and the mortgage rule itself.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: a sixth tab, the functions tab, with one card per function and an address per card; the stage card shows the source, the function and an example of every variable; the file check card shows the instructions of a chosen document type in place of a link; a catalog text on the documents tab names its readers; every function that builds a variable value is its own file.

## Impact

- **Code moved, same behavior:** `catalogLines` (from `formIntakeCall.ts`), `documentTypesBlock` and the inline list item lines and key lists (from `analyzeFile.ts`), `paperContext` and the description fallback (from `extractionCall.ts`), `makeFenceToken` (from `shared/promptSafety.ts`). The old modules re-export what other code imports. The six request builders of the five stages (`buildInjectionScreenCall`, `buildFileScreenCall`, `buildFormIntakeCall`, `buildFileSplitCall`, `buildAnalysisCall`, `buildExtractionCall`) must send the same requests, character for character.
- **Build:** `scripts/copyPromptAssets.mjs` also copies the `.ts` files of `promptValues` folders into `dist/src`, so production can show the code.
- **Server:** a new registry of variable sources per stage; `src/agents/shared/agentTypeStages.ts` and `src/agents/shared/agentTypeDocuments.ts` return more; `src/llm/llmStages.ts` drops `shownOn: 'documents'`. The two admin routes (`GET /api/admin/agent-types/:agentType/stages` and `.../documents`) keep their addresses and return more fields. A new admin route `GET /api/admin/agent-types/:agentType/functions` serves the functions tab.
- **GUI:** a new `web/src/components/admin/AgentTypeFunctions.tsx`; `AdminAgentType.tsx`, `routePaths.ts` and `route.ts` (the new tab and its address); `AgentTypeStages.tsx`, `AgentTypeDocuments.tsx`, `web/src/api.ts`, `web/src/i18n.tsx`, `web/src/styles.css`.
- **Tests and docs:** `tests/agentTypeStages.test.ts`, `tests/agentTypeDocuments.test.ts`, `tests/adminRoute.test.ts`, a new test of the registry and of the functions tab data; `docs/agents.md`, `CLAUDE.md` ("Stage links" and a new "Function links" part), the `add-llm-stage` skill.
- No database change, no new dependency, no change of a prompt text, no LLM call from the screen.
