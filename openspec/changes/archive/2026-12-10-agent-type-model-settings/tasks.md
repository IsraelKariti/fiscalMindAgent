## 1. Storage and lookup

- [x] 1.1 Migration `097_agent_type_model_settings.sql`: for `declaration_of_capital` and `annual_report_assistant`, copy every `llm_model:<purpose>`, `llm_backup_model:<purpose>` and `anthropic_cache_ttl` row of `app_settings` to the key with the agent type, then delete the old rows; run `npm run db:migrate` locally
- [x] 1.2 `src/llm/modelSettings.ts`: keys and functions take the agent type (`getGeminiModel(purpose, agentType)`, `getPurposeModel(s)`, `getPurposeBackupModel(s)`, `resolveBackupModel`, `savePurposeModel`, `savePurposeBackupModel`, `getAnthropicCacheTtl(agentType)`, `saveAnthropicCacheTtl`); a stage with no saved model follows the platform-wide model
- [x] 1.3 One function that gives the agent type of an agent instance id (query on `agent_instances`, in-process map); unit test
- [x] 1.4 `runLlmCall` (`src/llm/llmCall.ts`): resolve the agent type from `opts.log.agentInstanceId` and read primary, backup and cache lifetime for that type; no instance and no pinned model → platform default plus a warning log; check all seven callers pass an instance id
- [x] 1.5 `plannerHeld(clientId)` (`src/orchestration/outageRecovery.ts`): use the models of the client's agent type
- [x] 1.6 Tests: two agent types with different planner models resolve differently; backup and cache lifetime per type; unset stage follows the platform model; update existing model-settings tests — in tests/modelSettings.test.ts and tests/agentTypeModelsDb.test.ts (npm run test:db)

## 2. Admin API

- [x] 2.1 `GET /api/admin/agent-types/:agentType/models`: the stages this agent type runs (no questionnaire mapping when the profile's intake is questions), primary, usable backup, options, cache lifetime, Anthropic available; 404 for an unknown type
- [x] 2.2 `PUT .../models/purpose`, `PUT .../models/purpose/backup`, `PUT .../models/cache-ttl` with the same checks as today (unknown model, same-provider backup, invalid lifetime), admin-only
- [x] 2.3 Remove `PUT /api/admin/model/purpose`, `/purpose/backup`, `/cache-ttl`; `GET /api/admin/model` no longer returns per-stage values; `PUT /api/admin/model` checks backup conflicts across all agent types
- [x] 2.4 `adminGetAgentType` passes the cache lifetime of this agent type to `describeAgentType`
- [x] 2.5 `describeLlmStages` (`src/llm/llmStages.ts`): models per agent type for each stage
- [x] 2.6 API tests for 2.1–2.3 (per-type save, refusals, non-admin, unknown type) — DONE AS: live checks on the dev stack (404 unknown type, 400 same-provider backup, 400 primary that collides with the backup, 400 stage the type does not run, 400 invalid lifetime, 404 old route, 401 without a session); the repo has no automated route test harness

## 3. Web

- [x] 3.1 `route.ts`: `agentType` route carries the tab; `#/agents/<agentType>/models` parses and prints; agents tab stays highlighted
- [x] 3.2 `AdminAgentType.tsx`: tabs under the header (prompt, models); the prompt tab holds the current content unchanged
- [x] 3.3 Models tab: move the pickers out of `AdminSettings.tsx` into a component used by the tab (primary, backup, cache lifetime, saved/error notice), Hebrew, right to left, one card per stage, full width; `api.ts` calls for the new routes
- [x] 3.4 `AdminSettings.tsx`: remove the "language model" section and its state; remove unused `api.ts` calls and `i18n.tsx` strings, add the new strings
- [x] 3.5 `AdminLlmStages.tsx`: one model line per agent type per stage

## 4. Docs and wrap-up

- [x] 4.1 `docs/agents.md` (models per agent type, lookup order), `evals/README.md` and `.claude/skills/run-evals` (the query for the configured models uses the agent type keys)
- [x] 4.2 `npm run typecheck`, `npm test`, `npm run build:gui`
- [x] 4.3 Browser check on the dev stack (headless Playwright with a minted cookie): both tabs, a save on one agent type does not change the other, refresh keeps the tab, `#/settings` has no model section, `#/llm-stages` shows both agent types
- [x] 4.4 Manual check steps for the user
