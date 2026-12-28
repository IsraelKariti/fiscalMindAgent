-- The data pages for analysis (openspec `analytics-api-access`): four new
-- permissions, `data.*`, each opens rows with no personal data for a person's
-- own script (src/api/analysisData/). The list of keys is code
-- (src/api/permissions/catalog.ts).
--
-- "Sees everything, changes nothing" now holds the four new rows too
-- (PRESET_SEES_EVERYTHING of the catalog). A person who holds every one of its
-- 37 rows today gets the four new rows, so his page still shows that level.
-- The 37 keys are the list of migration 117; tests/permissionCatalog.test.ts
-- fails when the two lists differ, and when the lists of 117 and 118 together
-- are not the shortcut of the catalog.
INSERT INTO user_permissions (user_id, permission)
  SELECT holder.user_id, p
  FROM (
    SELECT user_id
    FROM user_permissions
    WHERE permission = ANY (ARRAY[
      'screen.overview', 'screen.accountants', 'screen.agent_types', 'screen.usage',
      'screen.site_access', 'screen.twilio', 'screen.versions', 'screen.fallbacks',
      'screen.audit', 'screen.review', 'screen.llm_calls', 'screen.model_testing',
      'screen.llm_stages', 'screen.permissions', 'screen.settings', 'view_as.start',
      'see.clients', 'see.test_clients', 'see.deleted_clients', 'see.agent_dashboard',
      'see.client_details', 'see.conversation', 'see.files', 'see.documents',
      'see.client_dashboard', 'see.team_questions', 'see.answers', 'see.questionnaire_form',
      'see.llm_calls', 'see.code_steps', 'see.cost', 'see.fetch_evidence',
      'see.message_analytics', 'see.document_cost', 'see.settings_connections',
      'see.settings_client_sources', 'see.settings_staff'
    ]::text[])
    GROUP BY user_id
    HAVING count(*) = 37
  ) AS holder,
  unnest(ARRAY[
    'data.usage', 'data.clients', 'data.documents', 'data.downloads'
  ]) AS p
ON CONFLICT DO NOTHING;

-- A data page returns its rows oldest first and continues after the last row
-- of the previous reply (the date, then the id). These three tables had no
-- index that starts with the date, so a read of every row would sort the whole
-- table for each reply. `llm_calls` and `audit_events` already have one.
CREATE INDEX messages_created_idx ON messages (created_at, id);
CREATE INDEX client_documents_created_idx ON client_documents (created_at, id);
CREATE INDEX client_files_created_idx ON client_files (created_at, id);
