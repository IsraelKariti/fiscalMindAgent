import { z } from 'zod';
import type { RequestHandler } from 'express';
import {
  ANSWER_CHECKS,
  ANSWER_CHECKS_VERSION,
  JUDGE_CHECKS,
  JUDGE_RESULTS,
  answerPreviewOf,
  answerText,
  checkOfKey,
  executeWriteChecks,
  gradeOf,
  parseAnswer,
  pagesOfText,
  requestInputText,
  requestInstructionsText,
  reviewFault,
  type AnswerToCheck,
  type CheckTarget,
} from '../llm/answerChecks.js';
import { originalAnswerOfTurn } from '../llm/callRerun.js';
import { recordAudit } from '../audit/audit.js';
import * as answerChecks from '../db/queries/llmCallAnswerChecks.js';
import type { AnswerChecksRow, AnswerGrade, ModelScoreRow } from '../db/queries/llmCallAnswerChecks.js';
import { logger } from '../util/logger.js';

/**
 * The admin routes of the rule checks of the "model comparison" tab (openspec
 * `model-comparison-checks`). The app answers the code checks; the judge
 * checks are answered by a Claude Code session that works in the admin's
 * signed-in session: it reads the waiting answers, the request of a turn and
 * one answer here, and writes its results back. No route here sends anything
 * to a model, and none changes anything for a client.
 *
 * Every answer is graded on its own and every model is scored over the answers
 * it gave: no route here sets two answers, or two models, against each other.
 */

/** The checks an answer failed, as a card names them: the key and the Hebrew name. */
function namedChecks(keys: readonly string[]) {
  return keys.map((key) => ({ key, name: checkOfKey(key)?.nameHe ?? key }));
}

/**
 * A saved result as the routes return it. `outdated` = written under an older
 * version of the list, so its answer waits again. `grade` is the grade of the
 * answer by this result alone, with the checks it failed.
 */
export function toAdminChecks(row: AnswerChecksRow) {
  const outdated = row.checks_version !== ANSWER_CHECKS_VERSION;
  const graded = gradeOf(row.results, row.reviews);
  const grade: AnswerGrade = outdated ? 'waiting' : graded.grade;
  return {
    id: row.id,
    version: row.checks_version,
    outdated,
    grade,
    failedChecks: outdated ? [] : namedChecks(graded.failed),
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

/** The grade of every saved run of one call, by run id; a run that is not in the map waits. */
export function gradesOfCallRuns(callId: string): Promise<Map<string, AnswerGrade>> {
  return answerChecks.runGradesOfCall(ANSWER_CHECKS_VERSION, callId);
}

/** The score of a model as the routes return it. */
function toModelScore(row: ModelScoreRow) {
  return { model: row.model, answers: row.answers, judged: row.judged, passed: row.passed, waiting: row.waiting };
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
 * GET /api/admin/llm-call-checks/waiting?model=&limit= — the answers that wait
 * for a judge: every saved run's answer, and the original answer of a turn
 * once, that have no result of the current list version. Of one model (an
 * answer belongs to the model that gave it), or of every model when `model`
 * is left out. Ordered by call and turn, the original before the runs.
 * `runId: null` is the original answer. Equal `instructionsKey`s = the same
 * instructions text.
 */
export const adminListWaitingAnswers: RequestHandler = async (req, res) => {
  const query = z.object({ model: optionalModel, limit: z.coerce.number().int().min(1).max(MAX_WAITING).default(50) }).safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: `model is a model name, and limit is 1 to ${MAX_WAITING}.` });
    return;
  }
  const rows = await answerChecks.waitingAnswers(ANSWER_CHECKS_VERSION, { model: query.data.model ?? null, limit: query.data.limit + 1 });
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
 * With `&page=N` it gives page N of that text after a first line
 * `PAGE N OF M`: a judge's reading tool returns a limited amount of text per
 * read, so a long request is read page by page. Without `page`: the whole text.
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
  const text = part.data === 'instructions' ? requestInstructionsText(source.body) : requestInputText(source.body);
  if (req.query.page === undefined) {
    res.type('text/plain; charset=utf-8').send(text);
    return;
  }
  const page = z.coerce.number().int().min(1).safeParse(req.query.page);
  if (!page.success) {
    res.status(400).json({ error: 'page must be a whole number from 1.' });
    return;
  }
  const pages = pagesOfText(text);
  const wanted = pages[page.data - 1];
  if (wanted === undefined) {
    res.status(404).json({ error: `This text has ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}.` });
    return;
  }
  res.type('text/plain; charset=utf-8').send(`PAGE ${page.data} OF ${pages.length}\n\n${wanted}`);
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

/**
 * GET /api/admin/llm-call-checks/models — the score of every model that gave
 * an answer of the test set: its answers, how many are judged, how many of the
 * judged failed no check, and how many wait; and per check, how many of the
 * model's answers passed it out of the answers it was decided for. The model
 * with the most answers first. The score cards of the main screen.
 */
export const adminListModelScores: RequestHandler = async (_req, res) => {
  const [rows, counts] = await Promise.all([answerChecks.modelScores(ANSWER_CHECKS_VERSION), answerChecks.modelCheckCounts(ANSWER_CHECKS_VERSION)]);
  res.json({
    version: ANSWER_CHECKS_VERSION,
    models: rows.map((row) => ({
      ...toModelScore(row),
      // In the order of the list; a check that was decided for no answer of the model is left out.
      checks: ANSWER_CHECKS.flatMap((check) => {
        const count = counts.find((c) => c.model === row.model && c.key === check.key);
        return count && count.decided > 0 ? [{ key: check.key, kind: check.kind, name: check.nameHe, explain: check.explainHe, passed: count.decided - count.failed, decided: count.decided }] : [];
      }),
    })),
  });
};

const CALLS_PAGE = 50;

/**
 * GET /api/admin/llm-call-checks/calls?offset= — the calls of the test set,
 * the call with the newest saved run first, 50 per page. A call comes ONCE,
 * however many models answered it: with `preview`, the first words of its
 * original answer, and `answers`, every answer of it that is in the test set
 * — the original answer of each turn with a saved run, then that turn's runs,
 * oldest first — each with ONE model and its own grade. `openRunId` of the
 * call is its newest run; `openRunId` of an answer is the run whose address
 * opens it (the run itself, or the newest run of the turn for an original
 * answer). `nextOffset` is null on the last page.
 */
export const adminListGradedCalls: RequestHandler = async (req, res) => {
  const query = z.object({ offset: z.coerce.number().int().min(0).max(100_000).default(0) }).safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: 'offset is a number from 0.' });
    return;
  }
  const rows = await answerChecks.gradedCalls(ANSWER_CHECKS_VERSION, { offset: query.data.offset, limit: CALLS_PAGE + 1 });
  res.json({
    calls: rows.slice(0, CALLS_PAGE).map((call) => ({
      callId: call.call_id,
      openRunId: call.open_run_id,
      callCreatedAt: call.call_created_at,
      clientName: call.client_name,
      model: call.model,
      callTurns: call.call_turns,
      preview: answerPreviewOf(call.response),
      answers: call.answers.map((answer) => ({
        turn: answer.turn,
        runId: answer.run_id,
        openRunId: answer.open_run_id,
        kind: answer.kind,
        model: answer.model,
        answeredAt: answer.answered_at,
        runNumber: answer.run_number,
        runsOnModel: answer.runs_on_model,
        grade: answer.grade,
        failedChecks: namedChecks(answer.failed_keys),
      })),
    })),
    nextOffset: rows.length > CALLS_PAGE ? query.data.offset + CALLS_PAGE : null,
  });
};

const ModelSchema = z.object({ model: z.string().min(1).max(200) });

/**
 * GET /api/admin/llm-call-checks/model?model= — the rule checks of one model,
 * counted over its judged answers: its score, and per check how many of its
 * answers passed it (and failed it) out of the answers it was decided for; for a judge check
 * also the admin's marks. The checks screen of a model.
 */
export const adminGetModelChecks: RequestHandler = async (req, res) => {
  const query = ModelSchema.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: 'model is required.' });
    return;
  }
  const { model } = query.data;
  const [scores, counts, judges] = await Promise.all([
    answerChecks.modelScores(ANSWER_CHECKS_VERSION, model),
    answerChecks.modelCheckCounts(ANSWER_CHECKS_VERSION, model),
    answerChecks.modelJudges(ANSWER_CHECKS_VERSION, model),
  ]);
  res.json({
    version: ANSWER_CHECKS_VERSION,
    ...toModelScore(scores[0] ?? { model, answers: 0, judged: 0, passed: 0, waiting: 0 }),
    judges,
    checks: ANSWER_CHECKS.map((check) => {
      const count = counts.find((row) => row.key === check.key);
      return {
        key: check.key,
        kind: check.kind,
        name: check.nameHe,
        question: check.questionHe,
        passed: (count?.decided ?? 0) - (count?.failed ?? 0),
        failed: count?.failed ?? 0,
        decided: count?.decided ?? 0,
        review: check.kind === 'judge' ? { reviewed: count?.reviewed ?? 0, agreed: count?.agreed ?? 0 } : null,
      };
    }),
  });
};

const MAX_FAILED = 200;

/**
 * GET /api/admin/llm-call-checks/failed?model=&check= — the answers of one
 * model that failed one check, newest first, each with what its card shows and
 * the note of the failure. `openRunId` opens the answer's call on its turn.
 */
export const adminListFailedAnswers: RequestHandler = async (req, res) => {
  const query = ModelSchema.extend({ check: z.string() }).safeParse(req.query);
  if (!query.success || !checkOfKey(query.data.check)) {
    res.status(400).json({ error: 'model and a check of the list are required.' });
    return;
  }
  const { model, check } = query.data;
  const rows = await answerChecks.failedAnswers(ANSWER_CHECKS_VERSION, { model, key: check, limit: MAX_FAILED });
  res.json({
    check,
    answers: rows.map((row) => ({
      callId: row.call_id,
      turn: row.turn,
      runId: row.run_id,
      openRunId: row.open_run_id,
      kind: row.kind,
      callTurns: row.call_turns,
      callCreatedAt: row.call_created_at,
      clientName: row.client_name,
      runNumber: row.run_number,
      runsOnModel: row.runs_on_model,
      note: row.note,
      evidence: row.evidence,
    })),
  });
};
