## Why

The admin agents tab (`#/agents`) lists the agent types, but a row cannot be opened. To read what one agent type tells the model, the admin must open the LLM stages tab, where the planner text of both agent types is mixed in one stage and the input sections are one long sentence. With two agent types (declaration of capital, annual report) the admin needs one screen per agent type.

## What Changes

- A row of the agents table becomes clickable and opens a dedicated screen of that agent type at `#/agents/<agentType>`.
- The screen shows the planner's system instructions of that agent type as separate blocks, in the order the model receives them: the prompt template (`prompt.md`), the scheduling contract, the input-safety rule, the `send_at` calendar.
- The screen shows the sections of the planner's input, in the order the model receives them, each with its name, what it holds and when it is present. Sections this agent type never sends are not listed.
- The screen shows the other parts that differ between agent types: the planner's tools, the intake questions, and the document types of the catalog.
- The screen is read-only. Nothing on it can be edited.
- A new admin-only endpoint serves this data from the same constants the planner uses.

Assumptions recorded here because the request did not state them:
- Read-only. Editing a prompt from the admin panel is not part of this change.
- The screen describes the agent type (code), not one accountant's instance and not one client's real request. A real request stays on the LLM calls screen.
- The LLM stages tab stays as it is.

## Capabilities

### New Capabilities
- `admin-agent-type-page`: the admin screen of one agent type: how it is opened, and which system-instruction blocks, input sections, tools, intake questions and document types it shows.

### Modified Capabilities

None.

## Impact

- Server: `src/agents/declarationOfCapital/prompt.ts` (the system prompt and the input section order become named lists that the planner and the new screen both read), a new describer module, a new handler and route `GET /api/admin/agent-types/:agentType` (admin only).
- Web: `web/src/components/admin/route.ts`, `AdminAgents.tsx`, `AdminDashboard.tsx`, a new `AdminAgentType.tsx`, `web/src/api.ts`, `web/src/i18n.tsx`, styles.
- Docs: `docs/agents.md` (admin screens), `docs/pipeline.md` if a planner function is renamed or added.
- No database change. No change to what the model receives: the planner request must stay byte-identical.
