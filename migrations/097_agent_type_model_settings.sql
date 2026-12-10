-- Models per agent type (openspec `agent-type-model-settings`). The models of
-- the LLM stages and the Anthropic cache lifetime were one platform-wide set of
-- app_settings rows. Each agent type now has its own rows, keyed with the agent
-- type. Every agent type starts with the values saved before, so no call
-- changes its model at deploy. The old rows are deleted after the copies exist.
INSERT INTO app_settings (key, value)
SELECT 'llm_model:' || t.agent_type || ':' || substr(s.key, length('llm_model:') + 1), s.value
FROM app_settings s
CROSS JOIN (VALUES ('declaration_of_capital'), ('annual_report_assistant')) AS t(agent_type)
WHERE s.key LIKE 'llm\_model:%' AND s.key NOT LIKE 'llm\_model:%:%'
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_settings (key, value)
SELECT 'llm_backup_model:' || t.agent_type || ':' || substr(s.key, length('llm_backup_model:') + 1), s.value
FROM app_settings s
CROSS JOIN (VALUES ('declaration_of_capital'), ('annual_report_assistant')) AS t(agent_type)
WHERE s.key LIKE 'llm\_backup\_model:%' AND s.key NOT LIKE 'llm\_backup\_model:%:%'
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_settings (key, value)
SELECT 'anthropic_cache_ttl:' || t.agent_type, s.value
FROM app_settings s
CROSS JOIN (VALUES ('declaration_of_capital'), ('annual_report_assistant')) AS t(agent_type)
WHERE s.key = 'anthropic_cache_ttl'
ON CONFLICT (key) DO NOTHING;

DELETE FROM app_settings
WHERE key = 'anthropic_cache_ttl'
   OR (key LIKE 'llm\_model:%' AND key NOT LIKE 'llm\_model:%:%')
   OR (key LIKE 'llm\_backup\_model:%' AND key NOT LIKE 'llm\_backup\_model:%:%');
