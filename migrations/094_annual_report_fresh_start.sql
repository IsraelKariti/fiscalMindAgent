-- A fresh start for the annual report agent (openspec `annual-report-agent`).
--
-- The agent type id `annual_report_assistant` belonged to the agent's first
-- version (an email agent, retired by migration 041; its instance rows were
-- kept, disabled). The platform has ONE annual report agent: the new collector
-- (src/agents/annualReport/) is its next version and reuses the id. The first
-- version's clients are not usable by the new engine and the owner wants none
-- of their history, so this migration removes, for every instance of the type:
--
--   * every client, live or soft-deleted, with everything that hangs off it
--     (messages, documents, files, fetch sessions, scheduled jobs, team
--     questions, answers — every table that references clients(id) does so
--     with ON DELETE CASCADE);
--   * the cost records: llm_calls and llm_usage_daily;
--   * the logs: audit_events, and the anomaly alerts scoped to those
--     instances or clients.
--
-- It then clears what the first version left on the instance row (settings,
-- tax year, the agent mailbox). No agent_instances row is deleted and none is
-- enabled: the admin enables the new agent per accountant.
--
-- audit_events is append-only (trigger `audit_events_no_rewrite`, migration
-- 031). The trigger is disabled for this purge only and enabled again below;
-- the migration runner wraps the file in one transaction, so either all of it
-- happens or none, and no other session ever sees the table without its
-- trigger enforced on its own writes (DISABLE TRIGGER takes an exclusive lock
-- on the table until commit). The trigger must stay disabled while the
-- clients are deleted too: audit_events.client_id is ON DELETE SET NULL,
-- which is an UPDATE of audit rows.
--
-- The blobs of those clients' files live in blob storage, not here. Their
-- keys are saved in blob_purge_queue before the file rows go, so
-- scripts/purgeAnnualReportBlobs.ts can remove the blobs at any time after
-- this migration (it empties the queue as it goes).

CREATE TABLE blob_purge_queue (
  blob_key TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TEMP TABLE ar_purge_instances ON COMMIT DROP AS
  SELECT id FROM agent_instances WHERE agent_type = 'annual_report_assistant';

CREATE TEMP TABLE ar_purge_clients ON COMMIT DROP AS
  SELECT id FROM clients WHERE agent_instance_id IN (SELECT id FROM ar_purge_instances);

CREATE TEMP TABLE ar_purge_counts (what TEXT PRIMARY KEY, n BIGINT NOT NULL) ON COMMIT DROP;

INSERT INTO ar_purge_counts VALUES
  ('instances', (SELECT count(*) FROM ar_purge_instances)),
  ('clients', (SELECT count(*) FROM ar_purge_clients));

-- Cost records.
WITH gone AS (
  DELETE FROM llm_calls
  WHERE client_id IN (SELECT id FROM ar_purge_clients)
     OR agent_instance_id IN (SELECT id FROM ar_purge_instances)
  RETURNING 1
)
INSERT INTO ar_purge_counts SELECT 'llm_calls', count(*) FROM gone;

WITH gone AS (
  DELETE FROM llm_usage_daily
  WHERE agent_instance_id IN (SELECT id FROM ar_purge_instances)
  RETURNING 1
)
INSERT INTO ar_purge_counts SELECT 'llm_usage_daily', count(*) FROM gone;

-- Logs. An alert is scoped by a free-text key: the instance id or the client id.
WITH gone AS (
  DELETE FROM anomaly_alerts
  WHERE scope_key IN (SELECT id::text FROM ar_purge_instances)
     OR scope_key IN (SELECT id::text FROM ar_purge_clients)
  RETURNING 1
)
INSERT INTO ar_purge_counts SELECT 'anomaly_alerts', count(*) FROM gone;

ALTER TABLE audit_events DISABLE TRIGGER audit_events_no_rewrite;

WITH gone AS (
  DELETE FROM audit_events
  WHERE client_id IN (SELECT id FROM ar_purge_clients)
     OR agent_instance_id IN (SELECT id FROM ar_purge_instances)
  RETURNING 1
)
INSERT INTO ar_purge_counts SELECT 'audit_events', count(*) FROM gone;

-- The blob keys of the files that are about to go.
WITH queued AS (
  INSERT INTO blob_purge_queue (blob_key, reason)
  SELECT blob_key, '094_annual_report_fresh_start' FROM document_files WHERE client_id IN (SELECT id FROM ar_purge_clients)
  ON CONFLICT (blob_key) DO NOTHING
  RETURNING 1
)
INSERT INTO ar_purge_counts SELECT 'blobs_queued', count(*) FROM queued;

-- The clients, with every child row (ON DELETE CASCADE).
DELETE FROM clients WHERE id IN (SELECT id FROM ar_purge_clients);

ALTER TABLE audit_events ENABLE TRIGGER audit_events_no_rewrite;

-- What the first version left on the instance rows. The rows stay, disabled.
DELETE FROM agent_mailboxes WHERE agent_instance_id IN (SELECT id FROM ar_purge_instances);

UPDATE agent_instances
SET settings = '{}'::jsonb, tax_year = NULL, enabled = false, updated_at = now()
WHERE id IN (SELECT id FROM ar_purge_instances);

-- One audit entry says what was removed (written after the trigger is back).
INSERT INTO audit_events (actor_type, action, severity, detail)
SELECT 'system', 'admin.annual_report_history_purged', 'warning',
       jsonb_build_object('migration', '094_annual_report_fresh_start', 'removed', (SELECT jsonb_object_agg(what, n) FROM ar_purge_counts))
WHERE (SELECT count(*) FROM ar_purge_instances) > 0;
