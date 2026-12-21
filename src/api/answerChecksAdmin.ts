import { z } from 'zod';
import type { RequestHandler } from 'express';
import {
  ANSWER_CHECKS,
  ANSWER_CHECKS_VERSION,
  JUDGE_CHECKS,
  JUDGE_RESULTS,
  answerText,
  checkOfKey,
  executeWriteChecks,
  parseAnswer,
  requestInputText,
  requestInstructionsText,
  reviewFault,
  type AnswerToCheck,
  type CheckTarget,
} from '../llm/answerChecks.js';
import { originalAnswerOfTurn } from '../llm/callRerun.js';
import { recordAudit } from '../audit/audit.js';
import * as answerChecks from '../db/queries/llmCallAnswerChecks.js';
import type { AnswerChecksRow, PairChecksSummaryRow } from '../db/queries/llmCallAnswerChecks.js';
import { logger } from '../util/logger.js';

/**
 * The admin routes of the rule checks of the "model comparison" tab (openspec
 * `model-comparison-checks`). The app answers the code checks; the judge
 * checks are answered by a Claude Code session that works in the admin's
 * signed-in session: it reads the waiting answers, the request of a turn and
 * one answer here, and writes its results back. No route here sends anything
 * to a model, and none changes anything for a client.
 */

/** A saved result as the routes return it; `outdated` = written under an older version of the list, so it counts as not checked. */
export function toAdminChecks(row: AnswerChecksRow) {
  return {
    id: row.id,
    version: row.checks_version,
    outdated: row.checks_version !== ANSWER_CHECKS_VERSION,
    judge: row.judge,
    createdAt: row.created_at,
    results: row.results.map((entry) => {
      const review = row.reviews[entry.key];
      // `name` is the check's Hebrew name, for the screens: the list lives in answerChecks.ts only.
      return {
        key: entry.key,
        kind: entry.kind,
        name: checkOfKey(entry.key)?.nameHe ?? entry.key,
        result: entry.result,
        note: entry.note,
        evidence: entry.evidence,
        review: review ? { right: review.right, at: review.at } : null,
      };
    }),
  };
}

/** The check results of a comparison's two answers, for the comparison route: each side null while it has no saved result. */
export async function checksOfComparison(target: { callId: string; turn: number; runId: string }) {
  const rows = await answerChecks.getForComparison(target);
  return { version: ANSWER_CHECKS_VERSION, original: rows.original ? toAdminChecks(rows.original) : null, rerun: rows.rerun ? toAdminChecks(rows.rerun) : null };
}

/** The checks line of a pair's summary card: how many answers of each model failed at least one check. */
export function toPairChecksSummary(row: PairChecksSummaryRow | undefined, totalRuns: number) {
  const checkedRuns = row?.checked_runs ?? 0;
  return {
    checkedRuns,
    uncheckedRuns: totalRuns - checkedRuns,
    rerunAnswers: checkedRuns,
    rerunFailed: row?.rerun_failed ?? 0,
    originalAnswers: row?.original_answers ?? 0,
    originalFailed: row?.original_failed ?? 0,
  };
}

/** The checks line of every pair, keyed "<fromModel> <model>", for the summary route. */
export async function pairChecksSummaries(): Promise<Map<string, PairChecksSummaryRow>> {
  const rows = await answerChecks.summaryByPair(ANSWER_CHECKS_VERSION);
  return new Map(rows.map((row) => [`${row.from_model} ${row.model}`, row]));
}

const UuidSchema = z.string().uuid();
const TurnSchema = z.coerce.number().int().min(1).max(1000);

/** The answer the address names: `:callId/:turn`, with `?runId=` for a saved run and none for the original answer. Null for a malformed address. */
function targetOf(req: Parameters<RequestHandler>[0]): CheckTarget | null {
  const callId = UuidSchema.safeParse(req.params.callId);
  const turn = TurnSchema.safeParse(req.params.turn);
  const rawRun = req.query.runId;
  const runId = rawRun === undefined || rawRun === '' ? null : UuidSchema.safeParse(rawRun);
  if (!callId.success || !turn.success || (runId !== null && !runId.success)) return null;
  return { callId: callId.data, turn: turn.data, runId: runId === null ? null : runId.data };
}

/** What a check reads of an answer; null when the answer does not exist. */
async function answerToCheck(target: CheckTarget): Promise<AnswerToCheck | null> {
  const row = await answerChecks.getAnswerSource(target);
  if (!row) return null;
  return {
    body: row.body,
    response: target.runId === null ? originalAnswerOfTurn(row.call_response, target.turn) : (row.run_response ?? ''),
    endingTools: Array.isArray(row.ending_tools) ? row.ending_tools.filter((name): name is string => typeof name === 'string') : null,
  };
}

const optionalModel = z.string().min(1).max(200).optional();

const MAX_WAITING = 200;

/**
 * GET /api/admin/llm-call-checks/waiting?fromModel=&model=&limit= — the
 * answers that wait for a judge: every saved run's answer, and the original
 * answer of a turn once, that have no result of the current list version. For
 * one model pair, or for all pairs when the two models are left out. Ordered
 * by call and turn, the original before the runs. `runId: null` is the
 * original answer. Equal `instructionsKey`s = the same instructions text.
 */
export const adminListWaitingAnswers: RequestHandler = async (req, res) => {
  const query = z.object({ fromModel: optionalModel, model: optionalModel, limit: z.coerce.number().int().min(1).max(MAX_WAITING).default(50) }).safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: `fromModel and model are model names, and limit is 1 to ${MAX_WAITING}.` });
    return;
  }
  const rows = await answerChecks.waitingAnswers(ANSWER_CHECKS_VERSION, { fromModel: query.data.fromModel ?? null, model: query.data.model ?? null, limit: query.data.limit + 1 });
  res.json({
    version: ANSWER_CHECKS_VERSION,
    answers: rows.slice(0, query.data.limit).map((row) => ({ callId: row.call_id, turn: row.turn, runId: row.run_id, instructionsKey: row.instructions_key })),
    more: rows.length > query.data.limit,
  });
};

/**
 * GET /api/admin/llm-call-checks/request/:callId/:turn?part=instructions|input —
 * what the model was asked on a turn, as plain text: the instructions (the
 * system text and the tools), or the input (the messages in order; a later
 * turn holds the earlier tool calls and their results). Two parts, because the
 * instructions are the same for most calls and a judge reads them once.
 */
export const adminGetCheckRequest: RequestHandler = async (req, res) => {
  const target = targetOf(req);
  const part = z.enum(['instructions', 'input']).safeParse(req.query.part);
  if (!part.success) {
    res.status(400).json({ error: "part must be 'instructions' or 'input'." });
    return;
  }
  // The original answer's source is enough: the request is the same for every answer of the turn.
  const source = target ? await answerChecks.getAnswerSource({ ...target, runId: null }) : null;
  if (!source) {
    res.status(404).json({ error: 'This call stores no request for that turn.' });
    return;
  }
  res.type('text/plain; charset=utf-8').send(part.data === 'instructions' ? requestInstructionsText(source.body) : requestInputText(source.body));
};

/**
 * GET /api/admin/llm-call-checks/answer/:callId/:turn[?runId=] — one answer to
 * judge, with the judge checks' questions and the version of the list. It
 * names no model and gives no other answer of the turn: the original answer
 * and a run's answer come in the same form.
 */
export const adminGetAnswerToJudge: RequestHandler = async (req, res) => {
  const target = targetOf(req);
  const found = target ? await answerToCheck(target) : null;
  if (!found) {
    res.status(404).json({ error: 'Answer not found.' });
    return;
  }
  res.json({
    version: ANSWER_CHECKS_VERSION,
    answer: answerText(parseAnswer(found.response)),
    questions: JUDGE_CHECKS.map((check) => ({ key: check.key, question: check.judgeQuestion })),
    results: JUDGE_RESULTS,
  });
};

/**
 * PUT /api/admin/llm-call-checks/answer/:callId/:turn[?runId=] — writes the
 * check result of one answer: `{ version, judge, results: [{ key, result,
 * note, evidence }] }` with one entry per judge check. The work is
 * `executeWriteChecks` (answerChecks.ts): the entries are tested, a failure's
 * quote is looked for in the answer and in the request, the code checks are
 * computed, and all of it is saved as one result in place of an older one.
 * 404 for an answer that does not exist, 409 for another list version, 400
 * for entries that are not exactly the judge checks.
 */
export const adminWriteAnswerChecks: RequestHandler = async (req, res) => {
  const target = targetOf(req);
  if (!target) {
    res.status(404).json({ error: 'Answer not found.' });
    return;
  }
  const body = (typeof req.body === 'object' && req.body !== null ? req.body : {}) as { version?: unknown; judge?: unknown; results?: unknown };
  const adminUserId = req.realUserId ?? null;
  const outcome = await executeWriteChecks<AnswerChecksRow>(
    {
      getAnswer: answerToCheck,
      save: (result) => answerChecks.save(result),
      // No client id, so the event stays out of the client's conversation trace.
      audit: ({ callId, ...detail }) =>
        recordAudit({ actorType: 'admin', action: 'admin.llm_call_answer_checked', actorUserId: adminUserId, targetType: 'llm_call', targetId: callId, detail }),
    },
    { ...target, version: body.version, judge: body.judge, results: body.results, adminUserId },
  );
  if (outcome.status === 404) {
    res.status(404).json({ error: 'Answer not found.' });
    return;
  }
  if (outcome.status === 409) {
    res.status(409).json({ error: `The check list is at version ${outcome.currentVersion}. Read the answer and its questions again.`, currentVersion: outcome.currentVersion });
    return;
  }
  if (outcome.status === 400) {
    res.status(400).json({ error: outcome.error });
    return;
  }
  logger.info('llm call answer checked', { adminUserId, callId: target.callId, turn: target.turn, runId: target.runId, judge: outcome.result.judge });
  res.json({ checks: toAdminChecks(outcome.result) });
};

/**
 * PUT /api/admin/llm-call-checks/:id/reviews/:key — the admin's mark on one
 * judge check of a saved result: `{ right: true | false }`, or `{ right: null }`
 * to take it back. A result marked wrong counts as the opposite result. 404 for
 * an unknown result or check, 400 for a code check and for a result that is
 * neither passed nor failed.
 */
export const adminReviewAnswerCheck: RequestHandler = async (req, res) => {
  const id = UuidSchema.safeParse(req.params.id);
  const key = String(req.params.key ?? '');
  const body = z.object({ right: z.boolean().nullable() }).safeParse(req.body);
  const row = id.success ? await answerChecks.getById(id.data) : null;
  const fault = row ? reviewFault(row.results, key) : 'unknown_key';
  if (!row || fault === 'unknown_key') {
    res.status(404).json({ error: 'Check result not found.' });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: '`right` must be true, false or null.' });
    return;
  }
  if (fault === 'not_reviewable') {
    res.status(400).json({ error: 'Only a judge check that passed or failed can be reviewed.' });
    return;
  }
  const saved = await answerChecks.setReview(row.id, key, body.data.right, req.realUserId ?? null);
  res.json({ checks: toAdminChecks(saved ?? row) });
};

const PairSchema = z.object({ fromModel: z.string().min(1).max(200), model: z.string().min(1).max(200) });

/**
 * GET /api/admin/llm-call-checks/pair?fromModel=&model= — the rule checks of
 * one model pair, counted over its checked runs (the runs whose own answer and
 * whose turn's original answer both have a result of the current version): per
 * check, for each model, how many answers failed it out of the answers it was
 * decided for; for a judge check also the admin's marks. Each checked run is
 * one answer of the rerun model; each of their turns is one answer of the
 * original model.
 */
export const adminGetPairChecks: RequestHandler = async (req, res) => {
  const pair = PairSchema.safeParse(req.query);
  if (!pair.success) {
    res.status(400).json({ error: 'fromModel and model are required.' });
    return;
  }
  const { fromModel, model } = pair.data;
  const [summary, counts, judges] = await Promise.all([
    answerChecks.summaryByPair(ANSWER_CHECKS_VERSION, pair.data),
    answerChecks.pairCheckCounts(ANSWER_CHECKS_VERSION, fromModel, model),
    answerChecks.pairJudges(ANSWER_CHECKS_VERSION, fromModel, model),
  ]);
  const totals = summary[0];
  const countOf = (key: string, side: 'original' | 'rerun') => counts.find((row) => row.key === key && row.side === side);
  res.json({
    version: ANSWER_CHECKS_VERSION,
    fromModel,
    model,
    runs: totals?.runs ?? 0,
    ...toPairChecksSummary(totals, totals?.runs ?? 0),
    judges,
    checks: ANSWER_CHECKS.map((check) => {
      const rerun = countOf(check.key, 'rerun');
      const original = countOf(check.key, 'original');
      return {
        key: check.key,
        kind: check.kind,
        name: check.nameHe,
        question: check.questionHe,
        rerun: { failed: rerun?.failed ?? 0, decided: rerun?.decided ?? 0 },
        original: { failed: original?.failed ?? 0, decided: original?.decided ?? 0 },
        review: check.kind === 'judge' ? { reviewed: (rerun?.reviewed ?? 0) + (original?.reviewed ?? 0), agreed: (rerun?.agreed ?? 0) + (original?.agreed ?? 0) } : null,
      };
    }),
  });
};

const MAX_FAILED = 200;

/**
 * GET /api/admin/llm-call-checks/failed?fromModel=&model=&check= — the answers
 * of a pair that failed one check, per model, each with what its card shows
 * and the note of the failure. `runId` opens the comparison; for an original
 * answer it is the newest checked run of the pair on that turn.
 */
export const adminListFailedAnswers: RequestHandler = async (req, res) => {
  const query = PairSchema.extend({ check: z.string() }).safeParse(req.query);
  if (!query.success || !checkOfKey(query.data.check)) {
    res.status(400).json({ error: 'fromModel, model and a check of the list are required.' });
    return;
  }
  const { fromModel, model, check } = query.data;
  const side = (which: 'original' | 'rerun') => answerChecks.failedAnswers(ANSWER_CHECKS_VERSION, { fromModel, model, key: check, side: which, limit: MAX_FAILED });
  const [rerun, original] = await Promise.all([side('rerun'), side('original')]);
  const card = (row: (typeof rerun)[number]) => ({
    runId: row.run_id,
    callId: row.call_id,
    turn: row.turn,
    callTurns: row.call_turns,
    callCreatedAt: row.call_created_at,
    clientName: row.client_name,
    runNumber: row.run_number,
    runsOnModel: row.runs_on_model,
    note: row.note,
    evidence: row.evidence,
  });
  res.json({ check, rerun: rerun.map(card), original: original.map(card) });
};
