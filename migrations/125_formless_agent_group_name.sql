-- The accountant sees the name of the group of an agent, never its flavour
-- (openspec `agent-type-groups`). An agent of `capital_declaration_formless`
-- that was turned on before this change carries the old default name
-- "הצהרת הון ללא שאלון"; it becomes the name of the capital declaration group,
-- "הצהרת הון", the name a new agent of either flavour is created with.
--
-- Only the old default text is replaced, so the statement re-applies cleanly
-- and a name that is any other text stays as it is. Nothing is turned on or
-- off here: the rule of one turned-on flavour per group is checked when an
-- admin turns an agent on.
UPDATE agent_instances
SET name = 'הצהרת הון', updated_at = now()
WHERE agent_type = 'capital_declaration_formless'
  AND name = 'הצהרת הון ללא שאלון';
