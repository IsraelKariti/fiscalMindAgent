## Why

When a model answers, code checks the answer before anything uses it. A failed check refuses the tool call, drops the match or rejects the file. The admin meets these checks one at a time, as a text inside a call (for example `refused: set_company of …: the company "מגדל" is not written in the quote — quote the client's words that name it`), and has no place that lists them. The agent type screen shows the prompt, the variables, the documents, the stages, the functions and the models, but not the checks.

The checks are also hard to list from the code. Roughly 200 of them are single lines (`throw new Error(...)`, `refuse(...)`, `check('key', ...)`) inside long functions, spread over the files of both agent types. About 45 have a key; the rest of the planner's rules share the one key `business_rules` and have no name at all.

## What Changes

- The agent type screen gets a seventh tab, "בדיקות קוד", after the stages tab, on both agent types. Address: `#/agents/<agentType>/checks`.
- The tab shows one card per code check of a model answer, grouped by the stage whose answer it checks, in stage order. The planner group can be narrowed to one tool.
- A card shows: the Hebrew name of the check, its id, one Hebrew line on what it checks, its stage, its tools (planner only), what happens when it fails, and the code of the check: the text of its file, with the path of the file.
- Every card has its own address, `#/agents/<agentType>/checks/<checkId>`, and a copy-link control. An address with a stage key opens the group of that stage.
- On a stage card, the key of the code check (for example `validate_message`) becomes a link to the group of that stage on the new tab.
- Every code check of a model answer becomes one function in its own file: the condition and the failure text of that check, and nothing else. The code that runs today inside the long functions calls these files. The file name is the id of the check in camelCase.
- Every check gets a stable id and one entry in one list in the backend. A test fails when a check file has no entry, when an entry has no file, when no code calls the function of a file, or when a failure text is written outside a check file.
- What the system does stays the same. The failure texts move into the check files as they are, character for character. No text a model receives changes and no audit row changes.
- Not included: checks of a text that came from the client and not from a model (`injection_detection_regex`), and a link from a refused call in the conversation trace to its card.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the screen has seven tabs; a new code checks tab with its cards and addresses; the stage card links its code check to the new tab.
- `code-gates`: every code check of a model answer has a stable id and one entry in one list, and the code of every check is its own file.

## Impact

- Backend, new: about 200 small check files in three folders (`src/agents/declarationOfCapital/checks/<stageKey>/`, `src/agents/annualReport/checks/planner/`, `src/agents/shared/checks/injection_detection_llm/`); the list of checks in `src/agents/shared/codeChecks.ts`; the description of the checks of one agent type; `GET /api/admin/agent-types/:agentType/checks` (admin only).
- Backend, refactored: every file that holds a check today calls the check files and keeps no failure text of its own. `src/agents/declarationOfCapital/`: `decisionSchema.ts`, `decisionJudge.ts`, `fileTies.ts`, `standaloneStep.ts`, `plan.ts`, `formIntakeRules.ts`, `analyzeFileRules.ts`, `splitFileRules.ts`, `verifyChecks.ts`, `spouseIdentity.ts`, `vehicleDeclaration.ts`, `documentTypes/`. `src/agents/annualReport/tools/`. `src/agents/shared/injectionScanRules.ts`.
- Build: `scripts/copyPromptAssets.mjs` also copies the check files, so the production server can show their code.
- Web: a new `AgentTypeChecks.tsx`, the route and the tab list in `routePaths.ts`, `AdminAgentType.tsx`, `AgentTypeStages.tsx` (the link), `api.ts`, `i18n.tsx`.
- Docs: `CLAUDE.md` ("Code check links"), `docs/agents.md`, `docs/pipeline.md`, the `add-llm-stage` skill.
- No database change, no migration, no new dependency, no change of a prompt. No paid AI tests are needed, because no request and no answer text changes; unit tests pin the refusal texts before the code moves.
