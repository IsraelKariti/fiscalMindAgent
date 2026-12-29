-- The admin mark (openspec `explicit-admin-mark`). Until now a person was a
-- limited admin for as long as he held at least one row of user_permissions.
-- From now on a full admin makes a person an admin on purpose, and the mark is
-- stored on its own: a limited admin is a person with this flag, with zero or
-- more rows. The admin level of a person: full when is_admin, limited when
-- is_limited_admin, none otherwise. A person is never both.
ALTER TABLE users ADD COLUMN is_limited_admin boolean NOT NULL DEFAULT false;

-- Everyone who holds a row today keeps his access: he gets the mark.
UPDATE users u
  SET is_limited_admin = true
  WHERE NOT u.is_admin
    AND EXISTS (SELECT 1 FROM user_permissions p WHERE p.user_id = u.id);

-- A full admin holds every permission and has no rows (there should be none).
DELETE FROM user_permissions p
  USING users u
  WHERE u.id = p.user_id AND u.is_admin;

ALTER TABLE users ADD CONSTRAINT users_one_admin_level CHECK (NOT (is_admin AND is_limited_admin));
