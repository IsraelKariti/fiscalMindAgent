## Context

Models live in the `app_settings` table: `llm_model:<purpose>`, `llm_backup_model:<purpose>`, `anthropic_cache_ttl`, and the platform-wide `gemini_model` (no picker in the UI today; it is the fallback of a stage with no model). `runLlmCall` (`src/llm/llmCall.ts`) reads them per call with `getGeminiModel(stage)`, `resolveBackupModel(stage, primary)` and `getAnthropicCacheTtl()`. A call does not know its agent type, but its log context carries `agentInstanceId`, and an instance has exactly one agent type that never changes.

Other readers: `describeLlmStages` (stages page), `plannerHeld(clientId)` (outage recovery), `adminGetAgentType` (cache marks on the agent type screen), and the admin model routes.

The agent type screen (`AdminAgentType.tsx`, `#/agents/<agentType>`) is one long read-only page. The model pickers are a section of `AdminSettings.tsx`.

## Goals / Non-Goals

**Goals:**
- One set of models and one cache lifetime per agent type, edited on that agent type's screen.
- No model changes at deploy.
- The agent type screen has tabs; refresh keeps the open tab.

**Non-Goals:**
- Models per accountant or per client.
- Editing the prompt (the prompt tab stays read-only).
- Changing the fallback rules, the holds or the spend cap.
- A UI for the platform-wide default model (`gemini_model`): it stays the fallback, as today.

## Decisions

1. **Storage: the same `app_settings` table, keys with the agent type.** `llm_model:<agentType>:<purpose>`, `llm_backup_model:<agentType>:<purpose>`, `anthropic_cache_ttl:<agentType>`. No new table: the values are a handful of strings and the read path already exists. Alternative: a new `agent_type_models` table. Rejected: more code for the same data.

2. **Migration copies, then removes the old keys.** For each registered agent type (`declaration_of_capital`, `annual_report_assistant`) the migration inserts a copy of every existing `llm_model:<purpose>`, `llm_backup_model:<purpose>` and `anthropic_cache_ttl` row, then deletes the old rows. The agent type list in the SQL is literal. A type added later starts with no saved models and follows the platform default until the admin picks.

3. **Lookup order for one call:** the agent type's model for the stage → the platform-wide model (`gemini_model`) → the server default. Backup: the agent type's backup for the stage, or none. Cache lifetime: the agent type's value, or 5 minutes.

4. **The call finds its agent type from its instance.** `runLlmCall` resolves the agent type from `opts.log.agentInstanceId` (one query on `agent_instances`, kept in an in-process map because an instance never changes its type). Alternative: every caller passes `agentType`. Rejected: seven call sites, and a forgotten one would silently use the default. A call with no instance (key check, outage probe) pins its model already and reads no setting. A call with no instance and no pinned model uses the platform default, and logs a warning.

5. **`plannerHeld(clientId)`** resolves the agent type from the client's instance, the same way. Without a client id it keeps today's behavior on the platform default.

6. **API under the agent type.** `GET /api/admin/agent-types/:agentType/models` returns the stages of this type (primary, backup shown as none when unusable, options, cache lifetime, whether Anthropic is available). `PUT .../models/purpose`, `PUT .../models/purpose/backup`, `PUT .../models/cache-ttl` save, with the same checks as today (unknown model, same-provider backup). The three old platform routes are removed; `GET/PUT /api/admin/model` (the platform default) stays.

7. **Stages shown per agent type.** The models tab lists only the stages this agent type runs: the annual report agent has no questionnaire mapping stage (its intake is questions in the chat), so that stage is not shown for it. The list comes from the collector profile (`intake`).

8. **Tabs and address.** `#/agents/<agentType>` opens the prompt tab; `#/agents/<agentType>/models` opens the models tab. The header card of the agent type stays above the tabs. The prompt tab holds everything the screen shows today, unchanged. The models tab reuses the picker code that moves out of `AdminSettings.tsx`, in the admin layout rules (Hebrew, right to left, one card per stage, full width).

9. **Stages page.** `#/llm-stages` shows, for each stage, one model line per agent type that runs it (primary and backup).

10. **Evals.** The harness pins its models and is not affected. The `run-evals` skill and `evals/README.md` say to read the configured models from the keys of the agent type under test.

## Risks / Trade-offs

- [A new agent type has no models and silently follows the platform default] → the models tab shows "default" on such a stage, so the admin sees it.
- [The in-process instance→type map is stale if an instance is deleted] → instances are never deleted (repo rule), and the type of an instance never changes.
- [Two processes (web, worker) read settings per call] → unchanged from today; a save applies from the next call.
- [Old bookmarks or scripts call the removed routes] → admin-only routes with one caller (the settings screen), which is updated in the same change.

## Migration Plan

One SQL migration (copy, then delete old keys) runs in the deploy flow before the new code serves calls. Rollback: redeploy the old code and re-save the models on the settings screen (the old keys are gone); to make rollback safer the migration is written so the old rows are deleted only after the copies exist.

## Open Questions

(none)
