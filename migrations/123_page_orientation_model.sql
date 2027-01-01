-- The model of the new stage `page_orientation` (openspec
-- `upright-scanned-pages`): app_settings `llm_model:<agentType>:page_orientation`.
-- Both agent types start on Claude Sonnet 5.5, the owner's choice after the
-- eval run of 2027-01-01 (evals/results/page-orientation.json): it listed the
-- right pages in 11 of 11 cases, and answers in about 4 seconds, so a scanned
-- file waits little before it is split and classified. On a deployment that
-- has no Anthropic key the stage falls back to the server's default model
-- (modelSettings.ts · getPurposeModel), as every stage does.
--
-- ON CONFLICT DO NOTHING: a value an admin already saved is kept.
INSERT INTO app_settings (key, value)
SELECT 'llm_model:' || t.agent_type || ':page_orientation', 'claude-sonnet-5-5'
FROM (VALUES ('declaration_of_capital'), ('annual_report_assistant')) AS t(agent_type)
ON CONFLICT (key) DO NOTHING;
