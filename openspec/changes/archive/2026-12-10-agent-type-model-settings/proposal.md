## Why

Today one list of models serves every agent: "Planner = Claude Sonnet 5.5" is used by the capital declaration agent and by the annual report agent alike, and the list sits on the general settings screen. The two agents have different prompts and different work, so the admin wants to choose the models of each agent on its own, on that agent's screen.

## What Changes

- Each agent type has its own models: per stage a primary model and an optional backup model, and its own Anthropic cache lifetime. A change to one agent type does not touch the other.
- **BREAKING** (admin UI and admin API): the "language model" section leaves the general settings screen (`#/settings`). The platform-wide per-stage routes (`PUT /api/admin/model/purpose`, `/purpose/backup`, `/cache-ttl`) are replaced by routes under `/api/admin/agent-types/:agentType/models`.
- The agent type screen (`#/agents/<agentType>`) gets tabs. The "prompt" tab holds everything the screen shows today. The "models" tab holds the model pickers and the cache lifetime picker of this agent type. The open tab is part of the address.
- At deploy, a migration copies the models that are saved today to every agent type, so no call changes its model until an admin changes one.
- A call that belongs to no agent type (the key check, the outage probe) keeps its pinned model as today.
- The stages page (`#/llm-stages`) shows the model of each stage per agent type.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `llm-model-settings`: the models and the cache lifetime are chosen per agent type, not once for the platform; the pickers move from the settings screen to the agent type screen.
- `admin-agent-type-page`: the screen has tabs (prompt, models), the tab is part of the address, and the models tab is editable; the cache marks show the lifetime of this agent type.

## Impact

- Server: `src/llm/modelSettings.ts`, `src/llm/llmCall.ts` (model lookup by the call's agent type), `src/llm/llmStages.ts`, `src/orchestration/outageRecovery.ts` (`plannerHeld`), `src/api/admin.ts`, `src/api/router.ts`, one migration on `app_settings`.
- Web: `web/src/components/admin/AdminSettings.tsx` (section removed), `AdminAgentType.tsx` (tabs, models tab), `AdminLlmStages.tsx`, `route.ts`, `api.ts`, `i18n.tsx`.
- Docs and tools: `docs/agents.md`, `evals/README.md` and the `run-evals` skill (where to read the configured models).
- Not affected: the fallback rules, the outage holds, the spend cap, the evals harness (it pins its models).
