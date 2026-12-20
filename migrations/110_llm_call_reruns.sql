-- The saved reruns of the admin "model comparison" screen (openspec
-- `admin-model-comparison`): an admin sends the stored request of one turn of a
-- planner call again with only the model name changed, and reads the new
-- answer beside the original. One row per rerun that the model answered; a
-- failed rerun leaves no row (the audit event `admin.llm_call_rerun` records it).
--
-- Deliberately NOT rows of llm_calls: every usage screen, the client's cost,
-- the cost per version and the spend cap sum that table, and an admin's
-- experiment must not move them.
--
-- The request is not stored: it is llm_calls.sent_bodies[turn - 1] of the call
-- with `model` replaced, so it can always be rebuilt. The token and price
-- columns carry the names and the convention of llm_calls (cached and
-- cache-write tokens are subsets of input_tokens; prices are USD per single
-- token at run time, NULL when the price list had no entry).
CREATE TABLE llm_call_reruns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- The call that was rerun; its saved reruns go with it.
  call_id UUID NOT NULL REFERENCES llm_calls(id) ON DELETE CASCADE,
  -- The model turn whose stored request was sent again (1-based).
  turn INT NOT NULL,
  -- The model of the original call, and the model the rerun was sent to.
  from_model TEXT NOT NULL,
  model TEXT NOT NULL,
  -- The answer, in the format llm_calls.response holds for a tool-call answer:
  -- a JSON list of { turn, text } and { name, args, id, turn } items.
  response TEXT NOT NULL,
  duration_ms INT NOT NULL,
  input_tokens BIGINT NOT NULL DEFAULT 0,
  output_tokens BIGINT NOT NULL DEFAULT 0,
  thinking_tokens BIGINT NOT NULL DEFAULT 0,
  cached_tokens BIGINT NOT NULL DEFAULT 0,
  cache_write_5m_tokens BIGINT NOT NULL DEFAULT 0,
  cache_write_1h_tokens BIGINT NOT NULL DEFAULT 0,
  input_price_per_token DOUBLE PRECISION,
  output_price_per_token DOUBLE PRECISION,
  thinking_price_per_token DOUBLE PRECISION,
  cached_price_per_token DOUBLE PRECISION,
  cache_write_5m_price_per_token DOUBLE PRECISION,
  cache_write_1h_price_per_token DOUBLE PRECISION,
  cost DOUBLE PRECISION,
  -- The admin who ran it.
  created_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- The saved runs of one call, newest first (the right side of the screen).
CREATE INDEX llm_call_reruns_call_idx ON llm_call_reruns (call_id, created_at DESC);
-- The calls that have saved runs, by their newest run (the list of the empty screen).
CREATE INDEX llm_call_reruns_created_idx ON llm_call_reruns (created_at DESC);
