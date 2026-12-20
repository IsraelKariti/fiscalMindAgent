-- The judgment of a saved rerun (openspec `admin-model-comparison`): whether
-- the rerun's answer is "equal enough" to the original answer of the same turn.
-- The app never computes it: a Claude Code session that works in the admin's
-- session writes it through PUT /api/admin/llm-call-reruns/:runId/judgment.
--
-- A run has at most one judgment and a new one replaces it, so it is columns
-- of the run and not a table of its own. All NULL = "not judged yet". The
-- audit event `admin.llm_call_rerun_judged` keeps every write.
ALTER TABLE llm_call_reruns
  -- 'equal' = equal enough, 'different' = not equal.
  ADD COLUMN judgment_verdict TEXT CHECK (judgment_verdict IN ('equal', 'different')),
  -- Why, as the judge wrote it (1-2000 characters, checked by the route).
  ADD COLUMN judgment_reason TEXT,
  ADD COLUMN judged_at TIMESTAMPTZ,
  -- The admin whose session wrote it.
  ADD COLUMN judged_by UUID REFERENCES users(id) ON DELETE SET NULL,
  -- A judgment is whole or absent: verdict, reason and time together.
  ADD CONSTRAINT llm_call_reruns_judgment_whole CHECK (
    (judgment_verdict IS NULL AND judgment_reason IS NULL AND judged_at IS NULL)
    OR (judgment_verdict IS NOT NULL AND judgment_reason IS NOT NULL AND judged_at IS NOT NULL)
  );
