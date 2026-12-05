-- The DOCUMENT TYPE REQUIREMENTS section of the planner query now holds every
-- document type of the catalog (openspec `planner-static-type-requirements`),
-- so nothing is stored per client. This drops the per-client list that
-- migration 091 added for the first version of that change. Nothing reads it.
ALTER TABLE clients DROP COLUMN IF EXISTS planner_type_keys;
