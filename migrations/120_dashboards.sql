-- The dashboards of the admin panel (openspec `admin-dashboards`). A dashboard
-- is one HTML file that an admin builds on his own machine and pushes to the
-- platform. It is data, not code: one row holds the whole file.
--
-- `name` and `description` are read from the file (its <title> and its
-- <meta name="description">) on every push, so the file is the whole dashboard.
-- `created_by_label` is the name or the email of the creator at the time of the
-- push: the card still names him after his account is removed (created_by NULL).
CREATE TABLE dashboards (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  description      text,
  html             text NOT NULL,
  size_bytes       integer NOT NULL,
  created_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by_label text NOT NULL,
  updated_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
-- The cards are listed with the dashboard that changed last first.
CREATE INDEX dashboards_updated_at_idx ON dashboards (updated_at DESC);
