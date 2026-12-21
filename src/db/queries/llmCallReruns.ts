import type { JudgmentVerdict } from '../../llm/callRerun.js';
import { pool } from '../pool.js';

/**
 * The saved reruns of the admin "model comparison" screen (migration 110,
 * openspec `admin-model-comparison`): one row per rerun of a stored planner
 * turn that the model answered. Apart from `llm_calls` on purpose — no usage
 * screen, client cost or spend cap reads this table. A run can carry one
 * judgment (migration 111), written through the admin judgment route only.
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
  /** The judgment (migration 111): all three null while the run is not judged yet. */
  judgment_verdict: JudgmentVerdict | null;
  judgment_reason: string | null;
  judged_at: Date | null;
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
  cache_write_5m_price_per_token, cache_write_1h_price_per_token, cost, created_by,
  judgment_verdict, judgment_reason, judged_at`;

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
 * Writes the judgment of one run, in place of any earlier one, and returns
 * the run; null when no run has this id. Touches the judgment columns only.
 */
export async function setJudgment(runId: string, judgment: { verdict: JudgmentVerdict; reason: string; judgedBy: string | null }): Promise<LlmCallRerunRow | null> {
  const { rows } = await pool.query<LlmCallRerunRow>(
    `UPDATE llm_call_reruns
     SET judgment_verdict = $2, judgment_reason = $3, judged_at = now(), judged_by = $4
     WHERE id = $1
     RETURNING ${RUN_COLUMNS}`,
    [runId, judgment.verdict, judgment.reason, judgment.judgedBy],
  );
  return rows[0] ?? null;
}

/** One saved run as the list of the screen shows it: the run without its answer, with what the list says about its call. */
export interface SavedRunRow {
  id: string;
  created_at: Date;
  call_id: string;
  turn: number;
  /** How many turns of the call store a request: the list names the turn only when there are several. */
  call_turns: number;
  call_created_at: Date;
  client_name: string | null;
  /** The model of the original call. */
  from_model: string;
  /** The model the run was sent to. */
  model: string;
  judgment_verdict: JudgmentVerdict | null;
  judgment_reason: string | null;
  judged_at: Date | null;
  /** The run's place by time among the saved runs of its call, turn and model (the oldest is 1), and how many there are. */
  run_number: number;
  runs_on_model: number;
}

/**
 * Every saved run with its number among the runs of the same call, turn and
 * model. Computed over the whole table, so a filter or a page never changes a
 * number; a run is never deleted alone (only with its call), so a number never
 * changes later either. The id breaks a tie of two runs saved at one instant.
 */
export const NUMBERED_RUNS = `(SELECT n.*,
          (ROW_NUMBER() OVER (PARTITION BY n.call_id, n.turn, n.model ORDER BY n.created_at, n.id))::int AS run_number,
          (COUNT(*) OVER (PARTITION BY n.call_id, n.turn, n.model))::int AS runs_on_model
   FROM llm_call_reruns n)`;

/**
 * The saved runs, newest first, one row per run. `before` continues after a
 * page: only runs strictly older than it. `judged: false` keeps the runs that
 * wait for a judgment (what a judging session asks for); `judged: true` the
 * judged ones.
 */
export async function listRuns(opts: { before?: Date; limit: number; judged?: boolean }): Promise<SavedRunRow[]> {
  const params: unknown[] = [];
  const where: string[] = [];
  if (opts.before) where.push(`r.created_at < $${params.push(opts.before)}`);
  if (opts.judged !== undefined) where.push(`r.judgment_verdict IS ${opts.judged ? 'NOT NULL' : 'NULL'}`);
  const limit = `LIMIT $${params.push(opts.limit)}`;
  const { rows } = await pool.query<SavedRunRow>(
    `SELECT r.id, r.created_at, r.call_id, r.turn,
            CASE WHEN json_typeof(lc.sent_bodies) = 'array' THEN json_array_length(lc.sent_bodies) ELSE 1 END AS call_turns,
            lc.created_at AS call_created_at,
            c.name AS client_name,
            r.from_model, r.model,
            r.judgment_verdict, r.judgment_reason, r.judged_at,
            r.run_number, r.runs_on_model
     FROM ${NUMBERED_RUNS} r
     JOIN llm_calls lc ON lc.id = r.call_id
     LEFT JOIN clients c ON c.id = lc.client_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY r.created_at DESC
     ${limit}`,
    params,
  );
  return rows;
}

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

/** The judgments of one pair of models, counted over every saved run of the pair. */
export interface JudgmentSummaryRow {
  /** The model of the original calls. */
  from_model: string;
  /** The model the runs were sent to. */
  model: string;
  total: number;
  /** Runs judged "equal enough". */
  equal: number;
  /** Runs judged "not equal". */
  different: number;
}

/** One row per pair of original model and rerun model that has a saved run, the pair of the newest run first. */
export async function judgmentSummary(): Promise<JudgmentSummaryRow[]> {
  const { rows } = await pool.query<JudgmentSummaryRow>(
    `SELECT from_model, model,
            COUNT(*)::int AS total,
            (COUNT(*) FILTER (WHERE judgment_verdict = 'equal'))::int AS equal,
            (COUNT(*) FILTER (WHERE judgment_verdict = 'different'))::int AS different
     FROM llm_call_reruns
     GROUP BY from_model, model
     ORDER BY MAX(created_at) DESC`,
  );
  return rows;
}
