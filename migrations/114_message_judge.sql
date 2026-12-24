-- The message judge (openspec `message-judge`): a second model reads a message
-- the planner wrote before the message is scheduled.
--
--  * app_settings `message_judge_mode:<agentType>` : off | record_only |
--    blocking. Both agent types start on `record_only`: the judge runs and its
--    results are recorded, and no message is refused. An admin changes the mode
--    on the judge tab of the agent type.
--  * app_settings `llm_model:<agentType>:message_judge` : the primary model of
--    the new stage. Both agent types start on Claude Haiku 5.5. On a deployment
--    that has no Anthropic key the stage falls back to the server's default
--    model (modelSettings.ts · getPurposeModel), as every stage does.
--  * llm_calls.plan_turn : the turn of the planner run a `message_judge` call
--    belongs to, so the admin trace shows the call under the line of that turn
--    (openspec `conversation-step-blocks`). NULL for every other call and for
--    rows written before this column.
--
-- ON CONFLICT DO NOTHING: a value an admin already saved is kept.
INSERT INTO app_settings (key, value)
SELECT 'message_judge_mode:' || t.agent_type, 'record_only'
FROM (VALUES ('declaration_of_capital'), ('annual_report_assistant')) AS t(agent_type)
ON CONFLICT (key) DO NOTHING;

INSERT INTO app_settings (key, value)
SELECT 'llm_model:' || t.agent_type || ':message_judge', 'claude-haiku-5-5'
FROM (VALUES ('declaration_of_capital'), ('annual_report_assistant')) AS t(agent_type)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE llm_calls ADD COLUMN plan_turn INTEGER;
