-- The settings of the third agent type, `capital_declaration_formless`
-- (openspec `capital-declaration-formless`): the capital declaration's work
-- for a client who filled no form. The type itself needs no row (agent_type is
-- TEXT, validated in code) and no instance is created here: an admin enables
-- it per accountant.
--
-- Every per-agent-type setting starts as a copy of the capital declaration's
-- value at the time of this migration, so the new type behaves like the
-- capital declaration on day one and an admin changes it for the type alone:
--
--  * app_settings `llm_model:<agentType>:<stage>` and
--    `llm_backup_model:<agentType>:<stage>` : one row per stage the capital
--    declaration has a saved model for, except `questionnaire_schema_mapping`
--    (the new type has no form to map, so it does not run that stage).
--  * app_settings `anthropic_cache_ttl:<agentType>` : the cache lifetime.
--  * app_settings `message_judge_mode:<agentType>` : `record_only`, as both
--    existing types started (114): the judge runs and records, and refuses
--    no message.
--
-- ON CONFLICT DO NOTHING: a value an admin already saved is kept, and the
-- migration re-applies cleanly.
INSERT INTO app_settings (key, value)
SELECT 'llm_model:capital_declaration_formless:' || substr(s.key, length('llm_model:declaration_of_capital:') + 1), s.value
FROM app_settings s
WHERE s.key LIKE 'llm\_model:declaration\_of\_capital:%'
  AND s.key <> 'llm_model:declaration_of_capital:questionnaire_schema_mapping'
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_settings (key, value)
SELECT 'llm_backup_model:capital_declaration_formless:' || substr(s.key, length('llm_backup_model:declaration_of_capital:') + 1), s.value
FROM app_settings s
WHERE s.key LIKE 'llm\_backup\_model:declaration\_of\_capital:%'
  AND s.key <> 'llm_backup_model:declaration_of_capital:questionnaire_schema_mapping'
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_settings (key, value)
SELECT 'anthropic_cache_ttl:capital_declaration_formless', s.value
FROM app_settings s
WHERE s.key = 'anthropic_cache_ttl:declaration_of_capital'
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_settings (key, value)
VALUES ('message_judge_mode:capital_declaration_formless', 'record_only')
ON CONFLICT (key) DO NOTHING;
