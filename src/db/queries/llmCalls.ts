import { pool } from '../pool.js';

/**
 * Per-call LLM observability (049): one row per LLM API call with the exact
 * request, the response, token counts by kind, and the per-token prices at
 * call time. Written from generate.ts for every call site that passes a log
 * context; read only by the admin panel.
 */

export interface LlmCallRow {
  id: string;
  created_at: Date;
  user_id: string | null;
  agent_instance_id: string | null;
  client_id: string | null;
  /** The received file the call read (splitting, classification, extraction); NULL otherwise and on rows older than migration 059. */
  client_file_id: string | null;
  /** The planning cycle the call belongs to (076); NULL outside the planner and on rows older than 076. */
  plan_run_id: string | null;
  /** The client message a screen call read (113); NULL for every other call and on rows older than 113. */
  message_id: string | null;
  /** The turn of the planner run a message judge call belongs to (114); NULL for every other call and on rows older than 114. */
  plan_turn: number | null;
  /** The short git commit of the build that made the call (078); NULL on rows older than 078. */
  app_version: string | null;
  /** The fallback mark (081): the primary model this backup call replaced; NULL on a call that was not a fallback. */
  fallback_from_model: string | null;
  fallback_from_provider: string | null;
  /** Why the primary did not serve the call: 'status 400', 'timeout', 'network', 'error' or 'provider held'. */
  fallback_reason: string | null;
  /** The last 4 characters of the accountant's dedicated Anthropic key the call was sent on (089); NULL for the generic key, another provider and older rows. */
  dedicated_key_hint: string | null;
  /** The file's stored name, joined at read time; NULL when the call read no file or the file is gone. */
  client_filename: string | null;
  purpose: string;
  provider: string;
  model: string;
  status: 'ok' | 'error';
  error: string | null;
  attempts: number;
  duration_ms: number | null;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  cached_tokens: number;
  /** Tokens written into the provider's prompt cache (085), a subset of input_tokens; 0 on older rows. */
  cache_write_tokens: number;
  /** The cache-write rate that applied; NULL when the request asked for no cache. */
  cache_write_price_per_token: number | null;
  /** Cache-write tokens per lifetime (086); their sum is cache_write_tokens. Older rows: all under their cache_ttl. */
  cache_write_5m_tokens: number;
  cache_write_1h_tokens: number;
  /** The cache-write rate of each lifetime at call time (086); NULL when the request asked for no cache. */
  cache_write_5m_price_per_token: number | null;
  cache_write_1h_price_per_token: number | null;
  /** The cache lifetime the request asked for on its instructions; NULL when it asked for none. */
  cache_ttl: '5m' | '1h' | null;
  /** The provider's usage block(s) as returned, one per model turn; NULL on failed calls and older rows. */
  raw_usage: unknown[] | null;
  input_price_per_token: number | null;
  output_price_per_token: number | null;
  thinking_price_per_token: number | null;
  cached_price_per_token: number | null;
  cost: number | null;
  request: Record<string, unknown>;
  response: string | null;
}

/** The list view's row — everything except the (potentially large) payloads. */
export type LlmCallListRow = Omit<LlmCallRow, 'request' | 'response' | 'raw_usage'> & { client_name: string | null };

export interface InsertLlmCall {
  userId: string | null;
  agentInstanceId: string | null;
  clientId: string | null;
  /** The received file the call read, when it read exactly one. */
  clientFileId: string | null;
  /** The planning cycle the call belongs to (076); null outside the planner. */
  planRunId: string | null;
  /** The client message a screen call read (113); left out for every other call. */
  messageId?: string | null;
  /** The turn of the planner run a message judge call judged a message of (114); left out for every other call. */
  planTurn?: number | null;
  /** The short git commit of this process's build (078). */
  appVersion: string | null;
  purpose: string;
  provider: string;
  /** The fallback mark (081): set on a backup model's call only. */
  fallbackFromModel: string | null;
  fallbackFromProvider: string | null;
  fallbackReason: string | null;
  /** The last 4 characters of the dedicated Anthropic key the call was sent on (089); null for the generic key and other providers. */
  dedicatedKeyHint?: string | null;
  model: string;
  status: 'ok' | 'error';
  error: string | null;
  attempts: number;
  durationMs: number | null;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  cacheWritePricePerToken: number | null;
  /** Cache-write tokens and rates per lifetime (086); the two counts add up to cacheWriteTokens. */
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
  cacheWrite5mPricePerToken: number | null;
  cacheWrite1hPricePerToken: number | null;
  cacheTtl: '5m' | '1h' | null;
  rawUsage: unknown[] | null;
  /** The request body of every model turn as sent, planner calls only (openspec `llm-call-modal-raw-payload`); null otherwise. */
  sentBodies?: unknown[] | null;
  inputPricePerToken: number | null;
  outputPricePerToken: number | null;
  thinkingPricePerToken: number | null;
  cachedPricePerToken: number | null;
  cost: number | null;
  request: Record<string, unknown>;
  response: string | null;
}

/** Priced spend (SUM(cost), unpriced rows count as 0) of calls since `since`, platform-wide or for one instance — the budget cap's meter. */
export async function spentSince(since: Date, agentInstanceId?: string): Promise<number> {
  const { rows } = await pool.query<{ spent: string | null }>(
    agentInstanceId
      ? 'SELECT SUM(cost)::float8 AS spent FROM llm_calls WHERE created_at >= $1 AND agent_instance_id = $2'
      : 'SELECT SUM(cost)::float8 AS spent FROM llm_calls WHERE created_at >= $1',
    agentInstanceId ? [since, agentInstanceId] : [since],
  );
  return Number(rows[0]?.spent ?? 0) || 0;
}

/** Priced spend (SUM(cost), unpriced rows count as 0) of every call of each client, keyed by client id — the admin clients table's cost column. */
export async function costByClient(clientIds: string[]): Promise<Map<string, number>> {
  if (clientIds.length === 0) return new Map();
  const { rows } = await pool.query<{ client_id: string; spent: string | null }>(
    'SELECT client_id, SUM(cost)::float8 AS spent FROM llm_calls WHERE client_id = ANY($1) GROUP BY client_id',
    [clientIds],
  );
  return new Map(rows.map((r) => [r.client_id, Number(r.spent ?? 0) || 0]));
}

/**
 * Writes the call row and returns its id. `id` is the id the call path made
 * before the call was sent (the code steps recorded around the call already
 * name it); without one the database makes it.
 */
export async function insert(call: InsertLlmCall, id?: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO llm_calls (
       user_id, agent_instance_id, client_id, client_file_id, plan_run_id, purpose, provider, model,
       status, error, attempts, duration_ms,
       input_tokens, output_tokens, thinking_tokens, cached_tokens,
       input_price_per_token, output_price_per_token, thinking_price_per_token, cached_price_per_token,
       cost, request, response, app_version,
       fallback_from_model, fallback_from_provider, fallback_reason,
       cache_write_tokens, cache_write_price_per_token, cache_ttl, raw_usage,
       cache_write_5m_tokens, cache_write_1h_tokens, cache_write_5m_price_per_token, cache_write_1h_price_per_token,
       dedicated_key_hint, sent_bodies, message_id, plan_turn, id
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,COALESCE($40::uuid, gen_random_uuid()))
     RETURNING id`,
    [
      call.userId,
      call.agentInstanceId,
      call.clientId,
      call.clientFileId,
      call.planRunId,
      call.purpose,
      call.provider,
      call.model,
      call.status,
      call.error,
      call.attempts,
      call.durationMs,
      call.inputTokens,
      call.outputTokens,
      call.thinkingTokens,
      call.cachedTokens,
      call.inputPricePerToken,
      call.outputPricePerToken,
      call.thinkingPricePerToken,
      call.cachedPricePerToken,
      call.cost,
      JSON.stringify(call.request),
      call.response,
      call.appVersion,
      call.fallbackFromModel,
      call.fallbackFromProvider,
      call.fallbackReason,
      call.cacheWriteTokens,
      call.cacheWritePricePerToken,
      call.cacheTtl,
      call.rawUsage ? JSON.stringify(call.rawUsage) : null,
      call.cacheWrite5mTokens,
      call.cacheWrite1hTokens,
      call.cacheWrite5mPricePerToken,
      call.cacheWrite1hPricePerToken,
      call.dedicatedKeyHint ?? null,
      call.sentBodies && call.sentBodies.length > 0 ? JSON.stringify(call.sentBodies) : null,
      call.messageId ?? null,
      call.planTurn ?? null,
      id ?? null,
    ],
  );
  return rows[0]!.id;
}

export interface LlmCallFilters {
  agentInstanceId?: string;
  clientId?: string;
  purpose?: string;
  model?: string;
  /** Return calls created strictly before this instant (keyset pagination). */
  before?: Date;
  /** Page size; omitted = every matching call (the conversation viewer needs the whole trail). */
  limit?: number;
}

/** Newest-first page of calls without payloads — the admin browser's list. */
export async function list(filters: LlmCallFilters): Promise<LlmCallListRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (clause: string, value: unknown) => {
    params.push(value);
    where.push(`${clause} $${params.length}`);
  };
  if (filters.agentInstanceId) add('lc.agent_instance_id =', filters.agentInstanceId);
  if (filters.clientId) add('lc.client_id =', filters.clientId);
  if (filters.purpose) add('lc.purpose =', filters.purpose);
  if (filters.model) add('lc.model =', filters.model);
  if (filters.before) add('lc.created_at <', filters.before);
  const limit = filters.limit === undefined ? '' : `LIMIT $${params.push(filters.limit)}`;
  const { rows } = await pool.query<LlmCallListRow>(
    `SELECT lc.id, lc.created_at, lc.user_id, lc.agent_instance_id, lc.client_id,
            lc.client_file_id, df.filename AS client_filename, lc.plan_run_id, lc.message_id, lc.plan_turn,
            lc.purpose, lc.provider, lc.model, lc.status, lc.error, lc.attempts, lc.duration_ms,
            lc.input_tokens::float8 AS input_tokens,
            lc.output_tokens::float8 AS output_tokens,
            lc.thinking_tokens::float8 AS thinking_tokens,
            lc.cached_tokens::float8 AS cached_tokens,
            lc.input_price_per_token, lc.output_price_per_token,
            lc.thinking_price_per_token, lc.cached_price_per_token,
            lc.cost, lc.app_version, lc.fallback_from_model, lc.fallback_from_provider, lc.fallback_reason,
            lc.dedicated_key_hint,
            lc.cache_write_tokens::float8 AS cache_write_tokens, lc.cache_write_price_per_token, lc.cache_ttl,
            lc.cache_write_5m_tokens::float8 AS cache_write_5m_tokens, lc.cache_write_1h_tokens::float8 AS cache_write_1h_tokens,
            lc.cache_write_5m_price_per_token, lc.cache_write_1h_price_per_token,
            c.name AS client_name
     FROM llm_calls lc
     LEFT JOIN clients c ON c.id = lc.client_id
     LEFT JOIN client_files df ON df.id = lc.client_file_id
     ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY lc.created_at DESC
     ${limit}`,
    params,
  );
  return rows;
}

/** Only the file a call read — for serving that document by call id without loading the payloads. */
export async function getFileRef(id: string): Promise<{ client_file_id: string | null } | null> {
  const { rows } = await pool.query<{ client_file_id: string | null }>('SELECT client_file_id FROM llm_calls WHERE id = $1', [id]);
  return rows[0] ?? null;
}

/**
 * The request bodies a call stored, one per model turn (openspec
 * `llm-call-modal-raw-payload`), with what the route needs to answer; null
 * when no such call. Its own query: the bodies are as large as the request
 * and only the call modal's raw-request section reads them.
 */
export async function getSentBodies(id: string): Promise<{ purpose: string; provider: string; model: string; sent_bodies: unknown[] | null } | null> {
  const { rows } = await pool.query<{ purpose: string; provider: string; model: string; sent_bodies: unknown[] | null }>(
    'SELECT purpose, provider, model, sent_bodies FROM llm_calls WHERE id = $1',
    [id],
  );
  return rows[0] ?? null;
}

/** One call with its full request/response payloads — the admin drill-down. */
export async function getById(id: string): Promise<LlmCallRow | null> {
  const { rows } = await pool.query<LlmCallRow>(
    `SELECT lc.id, lc.created_at, lc.user_id, lc.agent_instance_id, lc.client_id,
            lc.client_file_id, df.filename AS client_filename, lc.plan_run_id, lc.message_id, lc.plan_turn,
            lc.purpose, lc.provider, lc.model, lc.status, lc.error, lc.attempts, lc.duration_ms,
            lc.input_tokens::float8 AS input_tokens,
            lc.output_tokens::float8 AS output_tokens,
            lc.thinking_tokens::float8 AS thinking_tokens,
            lc.cached_tokens::float8 AS cached_tokens,
            lc.input_price_per_token, lc.output_price_per_token,
            lc.thinking_price_per_token, lc.cached_price_per_token,
            lc.cost, lc.app_version, lc.fallback_from_model, lc.fallback_from_provider, lc.fallback_reason,
            lc.dedicated_key_hint,
            lc.cache_write_tokens::float8 AS cache_write_tokens, lc.cache_write_price_per_token, lc.cache_ttl, lc.raw_usage,
            lc.cache_write_5m_tokens::float8 AS cache_write_5m_tokens, lc.cache_write_1h_tokens::float8 AS cache_write_1h_tokens,
            lc.cache_write_5m_price_per_token, lc.cache_write_1h_price_per_token,
            lc.request, lc.response
     FROM llm_calls lc
     LEFT JOIN client_files df ON df.id = lc.client_file_id
     WHERE lc.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * What the cache map of a call is worked out and shown from (openspec
 * `planner-cache-block-map`): the first model turn's request body and usage
 * block only, never the later turns, plus the stored map and the key the
 * call was sent on.
 */
export interface CacheMapCallRow {
  id: string;
  purpose: string;
  provider: string;
  model: string;
  user_id: string | null;
  dedicated_key_hint: string | null;
  first_body: unknown;
  first_usage: unknown;
  cache_block_map: unknown;
}

export async function getCacheMapRow(id: string): Promise<CacheMapCallRow | null> {
  const { rows } = await pool.query<CacheMapCallRow>(
    `SELECT id, purpose, provider, model, user_id, dedicated_key_hint,
            sent_bodies->0 AS first_body, raw_usage->0 AS first_usage, cache_block_map
     FROM llm_calls WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Stores the cache map of a call; a later write replaces an earlier one. */
export async function setCacheBlockMap(id: string, map: unknown): Promise<void> {
  await pool.query('UPDATE llm_calls SET cache_block_map = $2 WHERE id = $1', [id, JSON.stringify(map)]);
}

/**
 * The calls that get a cache map and have none yet, or have one from before
 * the token numbers (a done map with a version below 2; openspec
 * `cache-map-section-blocks`), newest first: Anthropic calls of the given
 * stages with a stored first-turn body and a first-turn usage block. A map
 * that records a failure is final and is not listed. Keyset pages: pass the
 * last row's `created_at` back as `before`.
 */
export async function listIdsMissingCacheBlockMap(purposes: readonly string[], limit: number, before?: Date): Promise<{ id: string; created_at: Date }[]> {
  const { rows } = await pool.query<{ id: string; created_at: Date }>(
    `SELECT id, created_at FROM llm_calls
     WHERE (cache_block_map IS NULL
            OR (cache_block_map->>'state' = 'done' AND COALESCE((cache_block_map->>'version')::int, 1) < 2))
       AND provider = 'anthropic' AND purpose = ANY($1)
       AND sent_bodies IS NOT NULL AND json_typeof(sent_bodies->0) = 'object'
       AND raw_usage IS NOT NULL AND jsonb_typeof(raw_usage->0) = 'object'
       AND ($3::timestamptz IS NULL OR created_at < $3)
     ORDER BY created_at DESC
     LIMIT $2`,
    [purposes, limit, before ?? null],
  );
  return rows;
}

/** The stored token counts of request starts on a model, by hash (migration 096). */
export async function getPrefixTokenCounts(model: string, hashes: readonly string[]): Promise<Map<string, number>> {
  if (hashes.length === 0) return new Map();
  const { rows } = await pool.query<{ prefix_hash: string; tokens: number }>(
    'SELECT prefix_hash, tokens FROM llm_prefix_token_counts WHERE model = $1 AND prefix_hash = ANY($2)',
    [model, hashes],
  );
  return new Map(rows.map((r) => [r.prefix_hash, r.tokens]));
}

/** Stores the token count of a request start; a start that is already stored keeps its count. */
export async function putPrefixTokenCount(model: string, hash: string, tokens: number): Promise<void> {
  await pool.query('INSERT INTO llm_prefix_token_counts (model, prefix_hash, tokens) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [model, hash, tokens]);
}
