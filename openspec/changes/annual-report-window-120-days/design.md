## Context

See proposal.md for the motivation. `agent_instances.collection_window_days` has a column default of 14 (migration 070), and `agentInstances.enableInstance` creates a row without naming the column. So every agent type gets 14. Everything after that reads the stored value (`startCollectionWindow`, the admin payload) or the client's due date (planner, overdue scan, handoff notice).

## Goals / Non-Goals

**Goals:**
- One place in code says the default window of each agent type.
- The stored value stays the only value the rest of the system reads.

**Non-Goals:**
- No change to due dates already stored on clients.
- No change to the prompt. It already tells the planner to leave longer gaps between reminders when the due date is far, and shorter ones as it comes near.
- No window field in the activation modal.

## Decisions

1. **The default is written when the row is created.** `src/db/queries/agentInstances.ts` gets a map `DEFAULT_COLLECTION_WINDOW_DAYS` by agent type, next to `DEFAULT_INSTANCE_NAMES`, with 120 for `annual_report_assistant` and 14 for `declaration_of_capital`; a type not in the map gets 14. `enableInstance` puts the value in the INSERT. The `ON CONFLICT` branch does not touch it, so a re-activation keeps the stored window.
   Alternative: a field on `CollectorProfile`. Rejected: the query layer does not load the profiles, and the type's default name already lives in this file.
   Alternative: a NULL column that falls back to the type's default when read. Rejected: every reader would need the fallback.

2. **Migration 101 moves the old default.** `UPDATE agent_instances SET collection_window_days = 120 WHERE agent_type = 'annual_report_assistant' AND collection_window_days = 14`, disabled rows included, because activating one again keeps its stored value. The column default stays 14.

## Risks / Trade-offs

- [An admin chose 14 on purpose for an annual report agent; the stored value does not show the difference] → The migration moves it to 120 too. The admin can set it back on the agent page.
- [Clients contacted before the change keep a due date 14 days after first contact] → Accepted, this is the existing rule for a window change. The accountant can edit a client's due date by hand.

## Migration Plan

The deploy runs migration 101; run `npm run db:migrate` locally. To go back, set the window on the admin page.
