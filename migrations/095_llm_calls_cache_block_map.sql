-- Cache map of a planner call (openspec `planner-cache-block-map`).
-- Anthropic reports only token counts for a call, never which part of the
-- request was read from the prompt cache. A background job works out where
-- the cache read of the first model turn ended and stores it here.
--
-- llm_calls:
--   cache_block_map  NULL until the job has run. Then one of:
--     { "state": "done", "source": "usage" | "counted",
--       "readEnd": { "kind": "none" | "instructions" | "input", "block": n },
--       "readTokens": n, "countedTokens": n | null, "countRequests": n }
--     { "state": "failed", "error": "..." }
--   Only an Anthropic planner call with a stored first-turn request body and
--   a first-turn usage block gets one; every other row stays NULL.
ALTER TABLE llm_calls ADD COLUMN cache_block_map JSONB;

-- The one-time run over the old calls and its restart check read only the
-- rows that still wait for a map.
CREATE INDEX llm_calls_cache_block_map_missing_idx
  ON llm_calls (created_at DESC)
  WHERE cache_block_map IS NULL AND provider = 'anthropic' AND sent_bodies IS NOT NULL AND raw_usage IS NOT NULL;
