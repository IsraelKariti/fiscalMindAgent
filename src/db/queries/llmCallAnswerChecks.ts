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
 *
 * Nothing here sets two answers against each other: every answer has a grade
 * of its own, and every model a score over the answers it gave.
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

/** The grade of an answer: no check failed, at least one failed, or no result of the current version. */
export type AnswerGrade = 'passed' | 'failed' | 'waiting';

const CALL_TURNS = `CASE WHEN json_typeof(lc.sent_bodies) = 'array' THEN json_array_length(lc.sent_bodies) ELSE 1 END`;

/** The result of entry `e` of an answer as it is counted: turned over when the admin marked it wrong. `a` names the row that holds `reviews`. */
const EFFECTIVE = `CASE WHEN a.reviews->(e->>'key')->>'right' = 'false' AND e->>'result' IN ('passed', 'failed')
                        THEN CASE e->>'result' WHEN 'passed' THEN 'failed' ELSE 'passed' END
                        ELSE e->>'result' END`;

/**
 * The test set, one row per answer: the answer of every saved run (its model
 * is the run's model), and the original answer of every turn that has a saved
 * run, once per turn (its model is the call's model). Each row carries its
 * result of the version in $1, if it has one (`checks_id` NULL = it waits).
 * `open_run_id` is the run whose address opens the answer: the run itself, or
 * the newest run of the turn for an original answer. `answered_at` is when the
 * answer was given: the time of the run, or of the call.
 */
const ANSWERS = `(
    SELECT r.call_id, r.turn, r.id AS run_id, r.id AS open_run_id, 'rerun'::text AS kind, r.model, r.created_at AS answered_at,
           r.run_number, r.runs_on_model, c.id AS checks_id, c.results, c.reviews, c.judge
    FROM ${NUMBERED_RUNS} r
    LEFT JOIN llm_call_answer_checks c ON c.run_id = r.id AND c.checks_version = $1
    UNION ALL
    SELECT t.call_id, t.turn, NULL::uuid, t.open_run_id, 'original'::text, oc.model, oc.created_at,
           NULL::int, NULL::int, c.id, c.results, c.reviews, c.judge
    FROM (SELECT DISTINCT ON (call_id, turn) call_id, turn, id AS open_run_id
          FROM llm_call_reruns ORDER BY call_id, turn, created_at DESC, id DESC) t
    JOIN llm_calls oc ON oc.id = t.call_id
    LEFT JOIN llm_call_answer_checks c ON c.call_id = t.call_id AND c.turn = t.turn AND c.run_id IS NULL AND c.checks_version = $1
  )`;

/** The test set with, per answer, the keys of the checks that count as failed, in the order of the list (NULL while the answer waits). */
const GRADED = `(
    SELECT a.*,
           CASE WHEN a.checks_id IS NULL THEN NULL
                ELSE ARRAY(SELECT e->>'key' FROM jsonb_array_elements(a.results) WITH ORDINALITY AS x(e, place)
                           WHERE ${EFFECTIVE} = 'failed' ORDER BY place)
           END AS failed_keys
    FROM ${ANSWERS} a
  )`;

const GRADE = `CASE WHEN g.checks_id IS NULL THEN 'waiting' WHEN cardinality(g.failed_keys) > 0 THEN 'failed' ELSE 'passed' END`;

/** The score of one model over the answers it gave. */
export interface ModelScoreRow {
  model: string;
  /** Every answer of the model in the test set. */
  answers: number;
  /** Its answers with a result of the current version, and how many of those failed no check. */
  judged: number;
  passed: number;
  /** Its answers with no result of the current version. */
  waiting: number;
}

/** One row per model that gave an answer of the test set, the model with the most answers first; `model` keeps one model only. */
export async function modelScores(version: number, model?: string): Promise<ModelScoreRow[]> {
  const { rows } = await pool.query<ModelScoreRow>(
    `SELECT g.model,
            COUNT(*)::int AS answers,
            COUNT(g.checks_id)::int AS judged,
            (COUNT(*) FILTER (WHERE g.checks_id IS NOT NULL AND cardinality(g.failed_keys) = 0))::int AS passed,
            (COUNT(*) FILTER (WHERE g.checks_id IS NULL))::int AS waiting
     FROM ${GRADED} g
     WHERE ($2::text IS NULL OR g.model = $2)
     GROUP BY g.model
     ORDER BY COUNT(*) DESC, g.model`,
    [version, model ?? null],
  );
  return rows;
}

/** One answer of the test set as a line of its call's card shows it. */
export interface GradedAnswerRow {
  call_id: string;
  turn: number;
  /** Null for the original answer of the turn. */
  run_id: string | null;
  open_run_id: string;
  kind: 'original' | 'rerun';
  model: string;
  answered_at: Date;
  /** The run's number among the runs of its call, turn and model; null for an original answer. */
  run_number: number | null;
  runs_on_model: number | null;
  grade: AnswerGrade;
  /** The keys of the checks that count as failed; empty unless the grade is 'failed'. */
  failed_keys: string[];
}

/** One call of the test set as its list card shows it, with its answers. */
export interface GradedCallRow {
  call_id: string;
  /** The newest saved run of the call: its address opens the call. */
  open_run_id: string;
  call_created_at: Date;
  model: string;
  /** The call's stored answer, to cut its first words from. */
  response: string | null;
  client_name: string | null;
  call_turns: number;
  /** By turn; within a turn the original answer first, then the runs, oldest first. */
  answers: GradedAnswerRow[];
}

/**
 * The calls of the test set — every call with a saved run — the call with the
 * newest run first; `offset` continues after a page. A call comes once,
 * however many models answered it, with every answer of it that is in the
 * test set and that answer's grade.
 */
export async function gradedCalls(version: number, opts: { offset: number; limit: number }): Promise<GradedCallRow[]> {
  const { rows: calls } = await pool.query<Omit<GradedCallRow, 'answers'>>(
    `SELECT p.call_id, p.open_run_id, lc.created_at AS call_created_at, lc.model, lc.response,
            cl.name AS client_name, ${CALL_TURNS} AS call_turns
     FROM (SELECT r.call_id, MAX(r.created_at) AS newest_run_at,
                  (ARRAY_AGG(r.id ORDER BY r.created_at DESC, r.id DESC))[1] AS open_run_id
           FROM llm_call_reruns r
           GROUP BY r.call_id
           ORDER BY newest_run_at DESC, r.call_id
           LIMIT $1 OFFSET $2) p
     JOIN llm_calls lc ON lc.id = p.call_id
     LEFT JOIN clients cl ON cl.id = lc.client_id
     ORDER BY p.newest_run_at DESC, p.call_id`,
    [opts.limit, opts.offset],
  );
  if (calls.length === 0) return [];
  const { rows: answers } = await pool.query<GradedAnswerRow>(
    `SELECT g.call_id, g.turn, g.run_id, g.open_run_id, g.kind, g.model, g.answered_at,
            g.run_number, g.runs_on_model, ${GRADE} AS grade, COALESCE(g.failed_keys, '{}') AS failed_keys
     FROM ${GRADED} g
     WHERE g.call_id = ANY($2::uuid[])
     ORDER BY g.call_id, g.turn, (g.kind = 'rerun'), g.answered_at, g.run_id`,
    [version, calls.map((call) => call.call_id)],
  );
  return calls.map((call) => ({ ...call, answers: answers.filter((answer) => answer.call_id === call.call_id) }));
}

/** The grade of every saved run of one call, by run id. */
export async function runGradesOfCall(version: number, callId: string): Promise<Map<string, AnswerGrade>> {
  const { rows } = await pool.query<{ run_id: string; grade: AnswerGrade }>(
    `SELECT g.run_id, ${GRADE} AS grade FROM ${GRADED} g WHERE g.call_id = $2 AND g.run_id IS NOT NULL`,
    [version, callId],
  );
  return new Map(rows.map((row) => [row.run_id, row.grade]));
}

/** The counts of one check over the judged answers of one model. */
export interface ModelCheckCountRow {
  model: string;
  key: string;
  failed: number;
  /** The answers where the check passed or failed. */
  decided: number;
  /** The results the admin marked, and how many of them as right. */
  reviewed: number;
  agreed: number;
}

/**
 * Per model and check: how many of the model's answers failed it, out of the
 * answers it was decided for (the rest of the decided ones passed it), and the
 * admin's marks. Of one model, or of every model when `model` is left out.
 */
export async function modelCheckCounts(version: number, model?: string): Promise<ModelCheckCountRow[]> {
  const { rows } = await pool.query<ModelCheckCountRow>(
    `WITH entries AS (
       SELECT a.model, e->>'key' AS key, ${EFFECTIVE} AS result, a.reviews->(e->>'key')->>'right' AS review_right
       FROM ${ANSWERS} a
       CROSS JOIN LATERAL jsonb_array_elements(a.results) e
       WHERE ($2::text IS NULL OR a.model = $2) AND a.checks_id IS NOT NULL
     )
     SELECT model, key,
            (COUNT(*) FILTER (WHERE result = 'failed'))::int AS failed,
            (COUNT(*) FILTER (WHERE result IN ('passed', 'failed')))::int AS decided,
            (COUNT(*) FILTER (WHERE review_right IS NOT NULL))::int AS reviewed,
            (COUNT(*) FILTER (WHERE review_right = 'true'))::int AS agreed
     FROM entries
     GROUP BY model, key`,
    [version, model ?? null],
  );
  return rows;
}

/** The names of the judges that wrote the counted results of one model's answers. */
export async function modelJudges(version: number, model: string): Promise<string[]> {
  const { rows } = await pool.query<{ judge: string }>(
    `SELECT DISTINCT a.judge FROM ${ANSWERS} a WHERE a.model = $2 AND a.checks_id IS NOT NULL ORDER BY a.judge`,
    [version, model],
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
 * The answers of the test set with no result of the current version, of one
 * model or of every model (`model` null). Ordered by call and turn, the
 * original answer before the runs.
 */
export async function waitingAnswers(version: number, opts: { model: string | null; limit: number }): Promise<WaitingAnswerRow[]> {
  const { rows } = await pool.query<WaitingAnswerRow>(
    `SELECT a.call_id, a.turn, a.run_id,
            left(md5(coalesce((lc.sent_bodies->(a.turn - 1)->'system')::text, '') || coalesce((lc.sent_bodies->(a.turn - 1)->'tools')::text, '')), 12) AS instructions_key
     FROM ${ANSWERS} a
     JOIN llm_calls lc ON lc.id = a.call_id
     WHERE a.checks_id IS NULL AND ($2::text IS NULL OR a.model = $2)
     ORDER BY a.call_id, a.turn, a.kind, a.answered_at, a.run_id
     LIMIT $3`,
    [version, opts.model, opts.limit],
  );
  return rows;
}

/** One answer that failed a check, as its card shows it. */
export interface FailedAnswerRow {
  call_id: string;
  turn: number;
  run_id: string | null;
  open_run_id: string;
  kind: 'original' | 'rerun';
  call_turns: number;
  call_created_at: Date;
  client_name: string | null;
  run_number: number | null;
  runs_on_model: number | null;
  note: string | null;
  evidence: string | null;
}

/** The answers of one model that failed one check (the admin's marks counted), newest first. */
export async function failedAnswers(version: number, opts: { model: string; key: string; limit: number }): Promise<FailedAnswerRow[]> {
  const { rows } = await pool.query<FailedAnswerRow>(
    `SELECT a.call_id, a.turn, a.run_id, a.open_run_id, a.kind,
            ${CALL_TURNS} AS call_turns, lc.created_at AS call_created_at, cl.name AS client_name,
            a.run_number, a.runs_on_model, e->>'note' AS note, e->>'evidence' AS evidence
     FROM ${ANSWERS} a
     CROSS JOIN LATERAL jsonb_array_elements(a.results) e
     JOIN llm_calls lc ON lc.id = a.call_id
     LEFT JOIN clients cl ON cl.id = lc.client_id
     WHERE a.model = $2 AND a.checks_id IS NOT NULL AND e->>'key' = $3 AND ${EFFECTIVE} = 'failed'
     ORDER BY a.answered_at DESC, a.call_id, a.turn, a.run_id
     LIMIT $4`,
    [version, opts.model, opts.key, opts.limit],
  );
  return rows;
}
