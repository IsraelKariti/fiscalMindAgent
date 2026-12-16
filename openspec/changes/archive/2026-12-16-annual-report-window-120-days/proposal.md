## Why

Every agent starts with a collection window of 14 days. Collecting the documents of an annual report takes months, so after 14 days the annual report agent would stop the conversation and hand the client back to the accountant much too early.

## What Changes

- The default collection window depends on the agent type: 120 days for the annual report agent, 14 days for the capital declaration agent (unchanged).
- A newly activated annual report agent starts with a window of 120 days.
- Existing annual report agents that still carry 14 days move to 120 days, once, at deploy. An agent whose window was set to any other number keeps it.
- Clients that already have a due date keep it. The new window counts only for clients whose first message is delivered after the change.
- The admin can still change the window per agent (1 to 365 days), as today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `collection-window`: the default window of an agent instance is set by its agent type (annual report 120, capital declaration 14) instead of 14 for all.

## Impact

- Database: one data migration (101) that updates existing annual report instances from 14 to 120. No schema change.
- Server: the query that creates an agent instance (`src/db/queries/agentInstances.ts`).
- Docs: the "Collection window" entry in `docs/agents.md`.
- No change to the admin page, the prompt, the overdue scan or the handoff notice. They already read the stored window or the client's due date.
