-- Separate admin permissions (openspec `granular-permissions`). The single
-- "read-only admin" level of migration 116 is replaced by a set of rows per
-- person: one row = one thing the person may see or do. The list of keys is
-- code (src/api/permissions/catalog.ts); a key the code does not know is
-- ignored when read. A full admin (users.is_admin) holds every row and has no
-- rows here. The admin level of a person is derived: full when is_admin,
-- limited when he has at least one row, none otherwise.
CREATE TABLE user_permissions (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission text NOT NULL,
  granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, permission)
);
CREATE INDEX user_permissions_permission_idx ON user_permissions (permission);

-- Every read-only admin keeps what he had: every screen, "view as" and every
-- reading row, and no row of an action (PRESET_SEES_EVERYTHING of the catalog;
-- tests/permissionCatalog.test.ts fails when the two lists differ).
INSERT INTO user_permissions (user_id, permission)
  SELECT u.id, p
  FROM users u, unnest(ARRAY[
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
  ]) AS p
  WHERE u.is_admin_viewer;

ALTER TABLE users DROP CONSTRAINT users_one_admin_level;
ALTER TABLE users DROP COLUMN is_admin_viewer;
