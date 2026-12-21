import { pool } from '../pool.js';

/**
 * The saved reruns of the admin "model comparison" screen (migration 110,
 * openspec `admin-model-comparison`): one row per rerun of a stored planner
 * turn that the model answered. Apart from `llm_calls` on purpose — no usage
 * screen, client cost or spend cap reads this table. The four judgment
 * columns of migration 111 are no longer read or written: every answer is
 * graded on its own by the rule checks (`llmCallAnswerChecks.ts`).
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

/**
 * Every saved run with its number among the runs of the same call, turn and
 * model. Computed over the whole table, so a filter or a page never changes a
 * number; a run is never deleted alone (only with all the runs of its call,
 * `deleteRunsOfCall`, or with the call itself), so a number never changes
 * later either. The id breaks a tie of two runs saved at one instant.
 */
export const NUMBERED_RUNS = `(SELECT n.*,
          (ROW_NUMBER() OVER (PARTITION BY n.call_id, n.turn, n.model ORDER BY n.created_at, n.id))::int AS run_number,
          (COUNT(*) OVER (PARTITION BY n.call_id, n.turn, n.model))::int AS runs_on_model
   FROM llm_call_reruns n)`;

/** One saved run with its answer and its number, and what a comparison needs of its call. */
export interface ComparisonRow extends LlmCallRerunRow {
  run_number: number;
  runs_on_model: number;
  call_created_at: Date;
  client_name: string | null;
  /** How many turns of the call store a request. */
  call_turns: number;
  /** The call's stored answer, all its turns. */
  call_response: string | null;
}

/** One comparison by the id of its saved run: the run, its number and its call's answer; null when no run has this id. */
export async function getComparison(runId: string): Promise<ComparisonRow | null> {
  const { rows } = await pool.query<ComparisonRow>(
    `WITH run AS (SELECT ${RUN_COLUMNS}, run_number, runs_on_model FROM ${NUMBERED_RUNS} numbered WHERE id = $1)
     SELECT run.*,
            lc.created_at AS call_created_at,
            c.name AS client_name,
            CASE WHEN json_typeof(lc.sent_bodies) = 'array' THEN json_array_length(lc.sent_bodies) ELSE 1 END AS call_turns,
            lc.response AS call_response
     FROM run
     JOIN llm_calls lc ON lc.id = run.call_id
     LEFT JOIN clients c ON c.id = lc.client_id`,
    [runId],
  );
  return rows[0] ?? null;
}

/**
 * Takes a call out of the test set: deletes every saved run of the call, all
 * its turns and all models, and returns how many there were. The check results
 * of those runs go with them (`llm_call_answer_checks.run_id` cascades); the
 * call and the check results of its original answers stay.
 */
export async function deleteRunsOfCall(callId: string): Promise<number> {
  const { rowCount } = await pool.query('DELETE FROM llm_call_reruns WHERE call_id = $1', [callId]);
  return rowCount ?? 0;
}
