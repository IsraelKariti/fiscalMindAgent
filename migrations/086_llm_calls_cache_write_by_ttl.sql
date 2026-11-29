-- Cache-write tokens per lifetime on a call (openspec `planner-message-caching`).
-- One planner call can now write the provider's cache with both lifetimes:
-- the instructions and the old conversation with the admin's lifetime, the
-- end of the newest message with 5 minutes. The two have different prices,
-- so one count and one price per call can no longer explain the cost.
--
-- llm_calls:
--   cache_write_5m_tokens / cache_write_1h_tokens
--       tokens written with each lifetime; SUBSETS of input_tokens. Their
--       sum is cache_write_tokens, which stays as the total.
--   cache_write_5m_price_per_token / cache_write_1h_price_per_token
--       the cache-write rate of each lifetime at call time; NULL when the
--       request carried no cache request.
-- cache_ttl stays: the lifetime the request asked for on its instructions.
ALTER TABLE llm_calls ADD COLUMN cache_write_5m_tokens BIGINT NOT NULL DEFAULT 0;
ALTER TABLE llm_calls ADD COLUMN cache_write_1h_tokens BIGINT NOT NULL DEFAULT 0;
ALTER TABLE llm_calls ADD COLUMN cache_write_5m_price_per_token DOUBLE PRECISION;
ALTER TABLE llm_calls ADD COLUMN cache_write_1h_price_per_token DOUBLE PRECISION;

-- Older rows wrote everything with the one lifetime they recorded.
UPDATE llm_calls
   SET cache_write_1h_tokens = cache_write_tokens,
       cache_write_1h_price_per_token = cache_write_price_per_token
 WHERE cache_ttl = '1h';
UPDATE llm_calls
   SET cache_write_5m_tokens = cache_write_tokens,
       cache_write_5m_price_per_token = cache_write_price_per_token
 WHERE cache_ttl = '5m';
