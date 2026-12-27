-- The read-only admin (openspec `admin-viewer-permissions`): a person who
-- opens every admin screen and views any accountant's workspace, and changes
-- nothing. A second flag next to users.is_admin, so every place that reads
-- is_admin keeps meaning "full admin". The admin level of a person is derived:
-- full when is_admin, viewer when is_admin_viewer, none otherwise. A person is
-- never both.
ALTER TABLE users ADD COLUMN is_admin_viewer boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD CONSTRAINT users_one_admin_level CHECK (NOT (is_admin AND is_admin_viewer));
