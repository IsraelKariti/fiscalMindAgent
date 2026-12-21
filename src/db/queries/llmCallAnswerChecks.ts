import type { CheckEntry, CheckReview, ChecksToSave, CheckTarget } from '../../llm/answerChecks.js';
import { pool } from '../pool.js';
import { NUMBERED_RUNS } from './llmCallReruns.js';

/**
 * The rule checks of the admin "model comparison" tab (migration 112,
 * openspec `model-comparison-checks`): one row per judged answer — the
 * original answer of a call's turn (`run_id` NULL) or the answer of a saved
 * rerun — holding every check of the list. A Claude Code session writes the
 * rows through the admin route; nothing here calls a model.
 *
 * Every count takes the current version of the list as a parameter: a row of
 * an older version counts as "not checked".
 */

export interface AnswerChecksRow {
  id: string;
  created_at: Date;
  call_id: string;
  turn: number;
  /** Null for the original answer of the turn. */
  run_id: string | null;
  checks_version: number;
  judge: string;
  results: CheckEntry[];
  reviews: Record<string, CheckReview>;
  created_by: string | null;
}

const COLUMNS = 'id, created_at, call_id, turn, run_id, checks_version, judge, results, reviews, created_by';

/** What a check reads of an answer: the stored request of its turn, the call's whole answer, its ending tools, and the run's answer when the answer is a run's. */
export interface AnswerSourceRow {
  body: unknown;
  call_response: string | null;
  ending_tools: unknown;
  run_response: string | null;
}

/**
 * The source of one answer; null when the call does not exist, it stores no
 * request for the turn, or `runId` is not a saved run of that call and turn.
 */
export async function getAnswerSource(target: CheckTarget): Promise<AnswerSourceRow | null> {
  const { rows } = await pool.query<AnswerSourceRow & { run_found: boolean }>(
    `SELECT CASE WHEN json_typeof(lc.sent_bodies) = 'array' THEN lc.sent_bodies->($2::int - 1) END AS body,
            lc.response AS call_response,
            lc.request->'continuation'->'terminalTools' AS ending_tools,
            r.response AS run_response,
            (r.id IS NOT NULL) AS run_found
     FROM llm_calls lc
     LEFT JOIN llm_call_reruns r ON r.id = $3::uuid AND r.call_id = lc.id AND r.turn = $2::int
     WHERE lc.id = $1`,
    [target.callId, target.turn, target.runId],
  );
  const row = rows[0];
  if (!row || row.body === null || row.body === undefined) return null;
  if (target.runId !== null && !row.run_found) return null;
  return row;
}

/** Saves the result of one answer in place of an older one; the older one's reviews go with it. */
export async function save(result: ChecksToSave): Promise<AnswerChecksRow> {
  // Two unique indexes, one per kind of answer: the conflict target names the one that applies.
  const conflict = result.runId === null ? '(call_id, turn) WHERE run_id IS NULL' : '(run_id) WHERE run_id IS NOT NULL';
  const { rows } = await pool.query<AnswerChecksRow>(
    `INSERT INTO llm_call_answer_checks (call_id, turn, run_id, checks_version, judge, results, created_by)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
     ON CONFLICT ${conflict} DO UPDATE
       SET checks_version = EXCLUDED.checks_version, judge = EXCLUDED.judge, results = EXCLUDED.results,
           reviews = '{}'::jsonb, created_by = EXCLUDED.created_by, created_at = now()
     RETURNING ${COLUMNS}`,
    [result.callId, result.turn, result.runId, result.version, result.judge, JSON.stringify(result.results), result.createdBy],
  );
  return rows[0]!;
}

export async function getById(id: string): Promise<AnswerChecksRow | null> {
  const { rows } = await pool.query<AnswerChecksRow>(`SELECT ${COLUMNS} FROM llm_call_answer_checks WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

/** The saved results of a comparison's two answers, whatever their version: the run's answer and the original answer of its turn. */
export async function getForComparison(target: { callId: string; turn: number; runId: string }): Promise<{ original: AnswerChecksRow | null; rerun: AnswerChecksRow | null }> {
  const { rows } = await pool.query<AnswerChecksRow>(
    `SELECT ${COLUMNS} FROM llm_call_answer_checks
     WHERE run_id = $3 OR (call_id = $1 AND turn = $2 AND run_id IS NULL)`,
    [target.callId, target.turn, target.runId],
  );
  return { original: rows.find((row) => row.run_id === null) ?? null, rerun: rows.find((row) => row.run_id !== null) ?? null };
}

/** Sets the admin's mark on one check of a result, or removes it (`right` null); null when no result has this id. */
export async function setReview(id: string, key: string, right: boolean | null, by: string | null): Promise<AnswerChecksRow | null> {
  const { rows } = await pool.query<AnswerChecksRow>(
    `UPDATE llm_call_answer_checks
     SET reviews = CASE WHEN $3::boolean IS NULL THEN reviews - $2::text
                        ELSE jsonb_set(reviews, ARRAY[$2::text], jsonb_build_object('right', $3::boolean, 'by', $4::text, 'at', now()))
                   END
     WHERE id = $1
     RETURNING ${COLUMNS}`,
    [id, key, right, by],
  );
  return rows[0] ?? null;
}

/** The result of entry `e` of row `c` as it is counted: turned over when the admin marked it wrong. */
const EFFECTIVE = `CASE WHEN c.reviews->(e->>'key')->>'right' = 'false' AND e->>'result' IN ('passed', 'failed')
                        THEN CASE e->>'result' WHEN 'passed' THEN 'failed' ELSE 'passed' END
                        ELSE e->>'result' END`;

/**
 * The checked runs: a saved run whose own answer and whose turn's original
 * answer both have a result of the version in $1. Both models of a pair are
 * counted on these runs only, so they are counted on the same turns.
 */
const CHECKED = `SELECT r.id AS run_id, r.call_id, r.turn, r.from_model, r.model, r.created_at,
                        rc.id AS rerun_checks_id, oc.id AS original_checks_id
                 FROM llm_call_reruns r
                 JOIN llm_call_answer_checks rc ON rc.run_id = r.id AND rc.checks_version = $1
                 JOIN llm_call_answer_checks oc ON oc.call_id = r.call_id AND oc.turn = r.turn AND oc.run_id IS NULL AND oc.checks_version = $1`;

/** The checks of one model pair in one line: how many answers of each model failed at least one check. */
export interface PairChecksSummaryRow {
  from_model: string;
  model: string;
  /** Every saved run of the pair. */
  runs: number;
  /** The checked runs: each is one answer of the rerun model. */
  checked_runs: number;
  rerun_failed: number;
  /** The turns of the checked runs: each is one answer of the original model. */
  original_answers: number;
  original_failed: number;
}

/** One row per model pair that has a saved run; `pair` keeps one pair only. */
export async function summaryByPair(version: number, pair?: { fromModel: string; model: string }): Promise<PairChecksSummaryRow[]> {
  const { rows } = await pool.query<PairChecksSummaryRow>(
    `WITH checked AS (${CHECKED}),
          failing AS (
            SELECT c.id FROM llm_call_answer_checks c
            WHERE c.checks_version = $1
              AND EXISTS (SELECT 1 FROM jsonb_array_elements(c.results) e WHERE ${EFFECTIVE} = 'failed')
          )
     SELECT r.from_model, r.model,
            COUNT(*)::int AS runs,
            COUNT(ch.run_id)::int AS checked_runs,
            (COUNT(ch.run_id) FILTER (WHERE ch.rerun_checks_id IN (SELECT id FROM failing)))::int AS rerun_failed,
            COUNT(DISTINCT ch.original_checks_id)::int AS original_answers,
            (COUNT(DISTINCT ch.original_checks_id) FILTER (WHERE ch.original_checks_id IN (SELECT id FROM failing)))::int AS original_failed
     FROM llm_call_reruns r
     LEFT JOIN checked ch ON ch.run_id = r.id
     WHERE ($2::text IS NULL OR r.from_model = $2) AND ($3::text IS NULL OR r.model = $3)
     GROUP BY r.from_model, r.model`,
    [version, pair?.fromModel ?? null, pair?.model ?? null],
  );
  return rows;
}

/** The counts of one check for one side of a pair. */
export interface PairCheckCountRow {
  key: string;
  side: 'original' | 'rerun';
  failed: number;
  /** The answers where the check passed or failed. */
  decided: number;
  /** The results the admin marked, and how many of them as right. */
  reviewed: number;
  agreed: number;
}

/** The answers of a pair that are counted: every checked run, and the original answer of each of their turns once. */
const PAIR_ANSWERS = `WITH checked AS (${CHECKED} WHERE r.from_model = $2 AND r.model = $3),
          answers AS (
            SELECT 'rerun'::text AS side, rerun_checks_id AS checks_id FROM checked
            UNION
            SELECT 'original'::text, original_checks_id FROM checked
          )`;

/** Per check and side: how many answers failed it, out of the answers it was decided for, and the admin's marks. */
export async function pairCheckCounts(version: number, fromModel: string, model: string): Promise<PairCheckCountRow[]> {
  const { rows } = await pool.query<PairCheckCountRow>(
    `${PAIR_ANSWERS},
          entries AS (
            SELECT a.side, e->>'key' AS key, ${EFFECTIVE} AS result, c.reviews->(e->>'key')->>'right' AS review_right
            FROM answers a
            JOIN llm_call_answer_checks c ON c.id = a.checks_id
            CROSS JOIN LATERAL jsonb_array_elements(c.results) e
          )
     SELECT key, side,
            (COUNT(*) FILTER (WHERE result = 'failed'))::int AS failed,
            (COUNT(*) FILTER (WHERE result IN ('passed', 'failed')))::int AS decided,
            (COUNT(*) FILTER (WHERE review_right IS NOT NULL))::int AS reviewed,
            (COUNT(*) FILTER (WHERE review_right = 'true'))::int AS agreed
     FROM entries
     GROUP BY key, side`,
    [version, fromModel, model],
  );
  return rows;
}

/** The names of the judges that wrote the counted results of a pair. */
export async function pairJudges(version: number, fromModel: string, model: string): Promise<string[]> {
  const { rows } = await pool.query<{ judge: string }>(
    `${PAIR_ANSWERS}
     SELECT DISTINCT c.judge FROM answers a JOIN llm_call_answer_checks c ON c.id = a.checks_id ORDER BY c.judge`,
    [version, fromModel, model],
  );
  return rows.map((row) => row.judge);
}

/** One answer that waits for a judge. */
export interface WaitingAnswerRow {
  call_id: string;
  turn: number;
  /** Null for the original answer of the turn. */
  run_id: string | null;
  /** A short hash of the instructions and the tools of the turn's request: equal keys = the same instructions text. */
  instructions_key: string;
}

/**
 * The answers with no result of the current version, for one pair or for all
 * (`fromModel` / `model` null): every such run's answer, and the original
 * answer of a turn once, only for a turn that has a saved run. Ordered by call
 * and turn, the original before the runs.
 */
export async function waitingAnswers(version: number, opts: { fromModel: string | null; model: string | null; limit: number }): Promise<WaitingAnswerRow[]> {
  const { rows } = await pool.query<WaitingAnswerRow>(
    `WITH runs AS (
            SELECT r.id, r.call_id, r.turn, r.created_at FROM llm_call_reruns r
            WHERE ($2::text IS NULL OR r.from_model = $2) AND ($3::text IS NULL OR r.model = $3)
          ),
          waiting AS (
            SELECT DISTINCT r.call_id, r.turn, NULL::uuid AS run_id, 0 AS place, NULL::timestamptz AS created_at
            FROM runs r
            WHERE NOT EXISTS (SELECT 1 FROM llm_call_answer_checks c
                              WHERE c.call_id = r.call_id AND c.turn = r.turn AND c.run_id IS NULL AND c.checks_version = $1)
            UNION ALL
            SELECT r.call_id, r.turn, r.id, 1, r.created_at
            FROM runs r
            WHERE NOT EXISTS (SELECT 1 FROM llm_call_answer_checks c WHERE c.run_id = r.id AND c.checks_version = $1)
          )
     SELECT w.call_id, w.turn, w.run_id,
            left(md5(coalesce((lc.sent_bodies->(w.turn - 1)->'system')::text, '') || coalesce((lc.sent_bodies->(w.turn - 1)->'tools')::text, '')), 12) AS instructions_key
     FROM waiting w
     JOIN llm_calls lc ON lc.id = w.call_id
     ORDER BY w.call_id, w.turn, w.place, w.created_at
     LIMIT $4`,
    [version, opts.fromModel, opts.model, opts.limit],
  );
  return rows;
}

/** One answer that failed a check, as its card shows it. `run_id` opens its comparison: for an original answer it is the newest checked run of the pair on that turn. */
export interface FailedAnswerRow {
  run_id: string;
  call_id: string;
  turn: number;
  call_turns: number;
  call_created_at: Date;
  client_name: string | null;
  /** The run's number among the runs of its call, turn and model; null for an original answer. */
  run_number: number | null;
  runs_on_model: number | null;
  note: string | null;
  evidence: string | null;
}

/** The answers of one side of a pair that failed one check (the admin's marks counted), newest call first. */
export async function failedAnswers(version: number, opts: { fromModel: string; model: string; key: string; side: 'original' | 'rerun'; limit: number }): Promise<FailedAnswerRow[]> {
  const original = opts.side === 'original';
  const { rows } = await pool.query<FailedAnswerRow>(
    `WITH checked AS (${CHECKED} WHERE r.from_model = $2 AND r.model = $3),
          failed AS (
            SELECT ${original ? 'DISTINCT ON (ch.original_checks_id)' : ''} ch.run_id, ch.call_id, ch.turn, e->>'note' AS note, e->>'evidence' AS evidence
            FROM checked ch
            JOIN llm_call_answer_checks c ON c.id = ch.${original ? 'original_checks_id' : 'rerun_checks_id'}
            CROSS JOIN LATERAL jsonb_array_elements(c.results) e
            WHERE e->>'key' = $4 AND ${EFFECTIVE} = 'failed'
            ${original ? 'ORDER BY ch.original_checks_id, ch.created_at DESC' : ''}
          )
     SELECT f.run_id, f.call_id, f.turn,
            CASE WHEN json_typeof(lc.sent_bodies) = 'array' THEN json_array_length(lc.sent_bodies) ELSE 1 END AS call_turns,
            lc.created_at AS call_created_at,
            cl.name AS client_name,
            ${original ? 'NULL::int AS run_number, NULL::int AS runs_on_model' : 'n.run_number, n.runs_on_model'},
            f.note, f.evidence
     FROM failed f
     JOIN llm_calls lc ON lc.id = f.call_id
     LEFT JOIN clients cl ON cl.id = lc.client_id
     ${original ? '' : `JOIN ${NUMBERED_RUNS} n ON n.id = f.run_id`}
     ORDER BY lc.created_at DESC, f.run_id
     LIMIT $5`,
    [version, opts.fromModel, opts.model, opts.key, opts.limit],
  );
  return rows;
}
