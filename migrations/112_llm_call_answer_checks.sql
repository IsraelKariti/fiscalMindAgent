-- The rule checks of the admin "model comparison" tab (openspec
-- `model-comparison-checks`): a fixed list of yes/no questions asked about one
-- planner answer alone — the original answer of a call's turn, or the answer of
-- a saved rerun of that turn. One row per answer, the newest result only.
--
-- The app computes the code checks; a Claude Code session answers the judge
-- checks and writes them through
-- PUT /api/admin/llm-call-checks/answer/:callId/:turn. The app sends nothing to
-- a model for the checks, so the row has no token, price or cost column.
CREATE TABLE llm_call_answer_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- The call and the model turn (1-based) the judged answer belongs to.
  call_id UUID NOT NULL REFERENCES llm_calls(id) ON DELETE CASCADE,
  turn INT NOT NULL,
  -- The saved rerun whose answer was judged; NULL = the original answer of the turn.
  run_id UUID REFERENCES llm_call_reruns(id) ON DELETE CASCADE,
  -- The version of the check list the result was written under: a result of an
  -- older version counts as "not checked".
  checks_version INT NOT NULL,
  -- The name the judging session gave itself (its model id).
  judge TEXT NOT NULL,
  -- Every check of the list: [{ key, kind, result, note, evidence }], result one
  -- of 'passed' | 'failed' | 'not_applicable' | 'undecided'.
  results JSONB NOT NULL,
  -- The admin's marks on judge checks: { <key>: { right, by, at } }. A result
  -- marked right:false counts as the opposite result.
  reviews JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- The admin whose session wrote the result.
  created_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- One result per answer: a rerun's answer, or the original answer of a turn.
CREATE UNIQUE INDEX llm_call_answer_checks_run_idx ON llm_call_answer_checks (run_id) WHERE run_id IS NOT NULL;
CREATE UNIQUE INDEX llm_call_answer_checks_original_idx ON llm_call_answer_checks (call_id, turn) WHERE run_id IS NULL;
