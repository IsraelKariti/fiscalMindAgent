-- The counted tokens of request starts (openspec `cache-map-section-blocks`).
-- The cache map of a planner call needs the token count of its request cut at
-- every block border. A start (the model, the tools, the instructions and the
-- first k input blocks) is named by a hash, so a start that two calls share is
-- counted once: a later call of a client asks only for its new blocks.
CREATE TABLE IF NOT EXISTS llm_prefix_token_counts (
  model       TEXT        NOT NULL,
  prefix_hash TEXT        NOT NULL,
  tokens      INTEGER     NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (model, prefix_hash)
);
