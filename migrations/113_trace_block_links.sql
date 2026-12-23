-- The recorded links the admin trace groups its rows by (openspec
-- `conversation-step-blocks`). A row joins a block only by an id it recorded,
-- never by its time, so three links that were missing are stored from now on:
--
--  * llm_calls.message_id      : the client message an injection screen call
--    read. NULL for every other call and for rows written before this column.
--  * audit_events.plan_run_id  : the planner run a code step was written in —
--    the id the run's planner call (llm_calls.plan_run_id) and its draft
--    (messages.plan_run_id) already carry. NULL outside a run.
--  * audit_events.llm_call_id  : the LLM call an adapter step belongs to
--    (translate_request, restore_answer, fallback_model, api_key_switch) — the
--    id of that call's llm_calls row. NULL on every other step.
--
-- No FK, like the other references of these two tables (036, 059): history
-- must survive the deletion of what it refers to, and an FK action on
-- audit_events would trip its append-only trigger. Old rows are not rewritten.
ALTER TABLE llm_calls ADD COLUMN message_id UUID;

ALTER TABLE audit_events
  ADD COLUMN plan_run_id UUID,
  ADD COLUMN llm_call_id UUID;

CREATE INDEX llm_calls_message_idx ON llm_calls (message_id) WHERE message_id IS NOT NULL;
CREATE INDEX audit_events_plan_run_idx ON audit_events (plan_run_id) WHERE plan_run_id IS NOT NULL;
CREATE INDEX audit_events_llm_call_idx ON audit_events (llm_call_id) WHERE llm_call_id IS NOT NULL;
