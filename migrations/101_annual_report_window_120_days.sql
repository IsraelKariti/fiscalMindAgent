-- Annual report agents chase a client for 120 days (openspec
-- `collection-window`). New instances get that default when they are created
-- (src/db/queries/agentInstances.ts, enableInstance); this moves the existing
-- ones that still carry the old default of 14 (070). Any other number was set
-- by an admin and stays. Disabled rows are included: enabling one again keeps
-- its stored window. Clients that already have a due date keep it.
UPDATE agent_instances
SET collection_window_days = 120, updated_at = now()
WHERE agent_type = 'annual_report_assistant' AND collection_window_days = 14;
