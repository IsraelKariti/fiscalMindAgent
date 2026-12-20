import { pool } from '../pool.js';

/**
 * The saved reruns of the admin "model comparison" screen (migration 110,
 * openspec `admin-model-comparison`): one row per rerun of a stored planner
 * turn that the model answered. Apart from `llm_calls` on purpose — no usage
 * screen, client cost or spend cap reads this table.
 */

export interface LlmCallRerunRow {
  id: string;
  created_at: Date;
  call_id: string;
  turn: number;
  from_model: string;
  model: string;
  response: string;
  duration_ms: number;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  cached_tokens: number;
  cache_write_5m_tokens: number;
  cache_write_1h_tokens: number;
  input_price_per_token: number | null;
  output_price_per_token: number | null;
  thinking_price_per_token: number | null;
  cached_price_per_token: number | null;
  cache_write_5m_price_per_token: number | null;
  cache_write_1h_price_per_token: number | null;
  cost: number | null;
  created_by: string | null;
}

export interface InsertLlmCallRerun {
  callId: string;
  turn: number;
  fromModel: string;
  model: string;
  response: string;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
  inputPricePerToken: number | null;
  outputPricePerToken: number | null;
  thinkingPricePerToken: number | null;
  cachedPricePerToken: number | null;
  cacheWrite5mPricePerToken: number | null;
  cacheWrite1hPricePerToken: number | null;
  cost: number | null;
  createdBy: string | null;
}

/** The columns of a run, the token counts as numbers (BIGINT comes back as text otherwise). */
const RUN_COLUMNS = `id, created_at, call_id, turn, from_model, model, response, duration_ms,
  input_tokens::float8 AS input_tokens, output_tokens::float8 AS output_tokens,
  thinking_tokens::float8 AS thinking_tokens, cached_tokens::float8 AS cached_tokens,
  cache_write_5m_tokens::float8 AS cache_write_5m_tokens, cache_write_1h_tokens::float8 AS cache_write_1h_tokens,
  input_price_per_token, output_price_per_token, thinking_price_per_token, cached_price_per_token,
  cache_write_5m_price_per_token, cache_write_1h_price_per_token, cost, created_by`;

/** Saves one answered rerun and returns the stored row. */
export async function insert(run: InsertLlmCallRerun): Promise<LlmCallRerunRow> {
  const { rows } = await pool.query<LlmCallRerunRow>(
    `INSERT INTO llm_call_reruns (
       call_id, turn, from_model, model, response, duration_ms,
       input_tokens, output_tokens, thinking_tokens, cached_tokens, cache_write_5m_tokens, cache_write_1h_tokens,
       input_price_per_token, output_price_per_token, thinking_price_per_token, cached_price_per_token,
       cache_write_5m_price_per_token, cache_write_1h_price_per_token, cost, created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
     RETURNING ${RUN_COLUMNS}`,
    [
      run.callId,
      run.turn,
      run.fromModel,
      run.model,
      run.response,
      run.durationMs,
      run.inputTokens,
      run.outputTokens,
      run.thinkingTokens,
      run.cachedTokens,
      run.cacheWrite5mTokens,
      run.cacheWrite1hTokens,
      run.inputPricePerToken,
      run.outputPricePerToken,
      run.thinkingPricePerToken,
      run.cachedPricePerToken,
      run.cacheWrite5mPricePerToken,
      run.cacheWrite1hPricePerToken,
      run.cost,
      run.createdBy,
    ],
  );
  return rows[0]!;
}

/** Every saved run of one call, all its turns, newest first. */
export async function listForCall(callId: string): Promise<LlmCallRerunRow[]> {
  const { rows } = await pool.query<LlmCallRerunRow>(`SELECT ${RUN_COLUMNS} FROM llm_call_reruns WHERE call_id = $1 ORDER BY created_at DESC`, [callId]);
  return rows;
}

/** One call that has saved runs, as the list of the empty screen shows it. */
export interface RerunCallRow {
  call_id: string;
  call_created_at: Date;
  client_name: string | null;
  /** The model of the original call. */
  from_model: string;
  /** The models the call was rerun on, each once, the newest run first. */
  models: string[];
  last_run_at: Date;
}

/**
 * The calls that have at least one saved run, ordered by their newest run,
 * newest first. `before` continues after a page: only calls whose newest run
 * is strictly older than it.
 */
export async function listCalls(opts: { before?: Date; limit: number }): Promise<RerunCallRow[]> {
  const params: unknown[] = [];
  const having = opts.before ? `HAVING MAX(r.created_at) < $${params.push(opts.before)}` : '';
  const limit = `LIMIT $${params.push(opts.limit)}`;
  const { rows } = await pool.query<RerunCallRow>(
    `SELECT r.call_id,
            lc.created_at AS call_created_at,
            c.name AS client_name,
            lc.model AS from_model,
            (SELECT array_agg(m.model ORDER BY m.last_at DESC)
               FROM (SELECT r2.model, MAX(r2.created_at) AS last_at FROM llm_call_reruns r2 WHERE r2.call_id = r.call_id GROUP BY r2.model) m) AS models,
            MAX(r.created_at) AS last_run_at
     FROM llm_call_reruns r
     JOIN llm_calls lc ON lc.id = r.call_id
     LEFT JOIN clients c ON c.id = lc.client_id
     GROUP BY r.call_id, lc.created_at, c.name, lc.model
     ${having}
     ORDER BY MAX(r.created_at) DESC
     ${limit}`,
    params,
  );
  return rows;
}
