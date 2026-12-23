import type { GateCheck } from '../shared/gateChecks.js';
import { answerSendAt, judgeCreateReminder, judgeRemoveReminder, judgeStopReminders, type FutureReminder } from './weeklyReminder.js';
import {
  changeCount,
  emptyChanges,
  mergeChanges,
  normalizeChanges,
  normalizeFollowUpMessage,
  normalizeSendAt,
  quoteAppearsIn,
  validateDocumentFetch,
  validateSetCompany,
  validateTeamQuestion,
  type CompanySetting,
  type DecisionContext,
  type DocumentFetchAction,
  type DocumentFetchDecision,
  type FollowUpMessage,
  type NormalizedChanges,
  type TeamQuestionDecision,
} from './decisionSchema.js';
import {
  assembleCalls,
  calledName,
  checklistUnits,
  evidenceOf,
  inExecutionOrder,
  isChecklistTool,
  isReminderTool,
  isTerminalTool,
  offeredName,
  parseTurnCalls,
  type ParsedToolCall,
  type ToolCall,
} from './decisionTools.js';
import { answerTextHe, openQuestions, questionOf, replyMax, stepOf, SUMMARY_KEY, type QuestionnaireState } from '../annualReport/questionnaire.js';
import { fenceTokenFault } from '../shared/promptSafety.js';
import { answerAgentHasQuestions } from './checks/planner/answerAgentHasQuestions.js';
import { answerNoneOptionAlone } from './checks/planner/answerNoneOptionAlone.js';
import { answerOneCallPerQuestion } from './checks/planner/answerOneCallPerQuestion.js';
import { answerOptionGiven } from './checks/planner/answerOptionGiven.js';
import { answerOptionsOfQuestion } from './checks/planner/answerOptionsOfQuestion.js';
import { answerQuestionIsDue } from './checks/planner/answerQuestionIsDue.js';
import { answerQuestionKeyKnown } from './checks/planner/answerQuestionKeyKnown.js';
import { answerQuoteGiven } from './checks/planner/answerQuoteGiven.js';
import { answerQuoteInMessage } from './checks/planner/answerQuoteInMessage.js';
import { answerSingleOption } from './checks/planner/answerSingleOption.js';
import { answerSummaryNotApproved } from './checks/planner/answerSummaryNotApproved.js';
import { answerSummaryWasSent } from './checks/planner/answerSummaryWasSent.js';
import { answerTextNotEmpty } from './checks/planner/answerTextNotEmpty.js';
import { answerTextQuestionNoOptions } from './checks/planner/answerTextQuestionNoOptions.js';
import { endingDeclineIsWholeRun } from './checks/planner/endingDeclineIsWholeRun.js';
import { endingGoalDocumentsSettled } from './checks/planner/endingGoalDocumentsSettled.js';
import { endingGoalQuestionsAnswered } from './checks/planner/endingGoalQuestionsAnswered.js';
import { endingGoalSummaryApproved } from './checks/planner/endingGoalSummaryApproved.js';
import { endingSendAtValid } from './checks/planner/endingSendAtValid.js';
import { endingWaitHasReason } from './checks/planner/endingWaitHasReason.js';
import { endingWaitNotAfterChanges } from './checks/planner/endingWaitNotAfterChanges.js';
import { endingWaitNotAfterTeamQuestion } from './checks/planner/endingWaitNotAfterTeamQuestion.js';
import { endingWaitNotOnRedraft } from './checks/planner/endingWaitNotOnRedraft.js';
import { questionAgentHasQuestionnaire } from './checks/planner/questionAgentHasQuestionnaire.js';
import { questionReplyLength } from './checks/planner/questionReplyLength.js';
import { questionSummaryNotApproved } from './checks/planner/questionSummaryNotApproved.js';
import { questionWindowOpen } from './checks/planner/questionWindowOpen.js';
import { reminderAgentHasFixedReminders } from './checks/planner/reminderAgentHasFixedReminders.js';
import { runAskTeamBeforeEnding } from './checks/planner/runAskTeamBeforeEnding.js';
import { runNothingAfterEnding } from './checks/planner/runNothingAfterEnding.js';
import { runOneCallPerRow } from './checks/planner/runOneCallPerRow.js';
import { runOneEnding } from './checks/planner/runOneEnding.js';
import { runOneFetchStep } from './checks/planner/runOneFetchStep.js';
import { runOneTeamQuestion } from './checks/planner/runOneTeamQuestion.js';

/**
 * The pure judging of planner calls (openspec `planner-answer-tools`, "Each
 * call is judged and executed on its own"), shared by plan.ts — which judges a
 * turn and applies what was accepted, reloading the context between turns —
 * and by the evals harness and the tests, which have no database and judge a
 * whole run's calls at once (`judgeRun`). Every judge returns the accepted
 * value or the refusal text the model is answered with.
 */

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, 500);

/** The checklist tools that name one row: a turn may call each once per row. */
const SINGLE_TARGET_TOOLS: ReadonlySet<string> = new Set(['set_required', 'set_company', 'retire_document', 'state_cost', 'state_vehicle']);

/** What the run did before the call being judged — the cross-call rules read it. */
export interface RunJudgeState {
  /** A resolution, addition, retirement, company set or statement was already applied. */
  changesBefore: boolean;
  /** `ask_team` was already accepted in this run. */
  asked: boolean;
  /** A `document_fetch` was already accepted in this run. */
  fetchSet: boolean;
  /** A file was tied or a document collected in this run. */
  tied: boolean;
  /** The run already ended (the terminal tool's name), or null. */
  endedBy: string | null;
}

export function freshRunState(): RunJudgeState {
  return { changesBefore: false, asked: false, fetchSet: false, tied: false, endedBy: null };
}

export type Judged<T> = { ok: true; value: T } | { ok: false; refusal: string };

const refused = (refusal: string): Judged<never> => ({ ok: false, refusal });

export interface JudgedUnits {
  accepted: { calls: ParsedToolCall[]; changes: NormalizedChanges }[];
  refused: { call: ParsedToolCall; reason: string }[];
  /** The accepted units' changes as one, in unit order. */
  merged: NormalizedChanges;
}

/**
 * The checklist calls of a turn as units (decisionTools.ts `checklistUnits`),
 * each judged against the context: a `set_company` call by its own rule
 * (`judgeSetCompany`), any other unit assembled and judged by
 * `normalizeChanges`. A unit the rules refuse answers every call of it with
 * the refusal.
 */
export function judgeChecklistUnits(
  calls: readonly ParsedToolCall[],
  ctx: DecisionContext,
  state: { changesBefore: boolean },
  checks: GateCheck[] = [],
): JudgedUnits {
  const checklist = calls.filter((c) => isChecklistTool(c.name));
  const units = checklistUnits(checklist);
  const accepted: JudgedUnits['accepted'] = [];
  const refusedCalls: JudgedUnits['refused'] = [];
  let changesBefore = state.changesBefore;
  // One call per target per turn for the single-target tools: the second call on the same row is refused by name.
  const targets = new Set<string>();
  for (const unit of units) {
    const head = unit[0]!;
    const targetId = typeof head.args.document_id === 'string' ? head.args.document_id.trim() : '';
    if (SINGLE_TARGET_TOOLS.has(head.name) && targetId !== '') {
      const reason = runOneCallPerRow(head.name, targetId, targets);
      if (reason) {
        for (const call of unit) refusedCalls.push({ call, reason });
        continue;
      }
      targets.add(`${head.name}:${targetId}`);
    }
    try {
      const changes =
        head.name === 'set_company'
          ? { ...emptyChanges(), setCompanies: [judgeSetCompany(head, ctx, checks)] }
          : normalizeChanges(assembleCalls(unit), ctx, { changesBefore }, checks);
      accepted.push({ calls: unit, changes });
      if (changeCount(changes) > 0) changesBefore = true;
    } catch (err) {
      const reason = messageOf(err);
      for (const call of unit) refusedCalls.push({ call, reason });
    }
  }
  return { accepted, refused: refusedCalls, merged: mergeChanges(accepted.map((a) => a.changes)) };
}

/** One `set_company` call, judged from its own parameters (openspec `item-company-clarification`). Throws the refusal, like the rules of the other units. */
export function judgeSetCompany(call: ParsedToolCall, ctx: DecisionContext, checks: GateCheck[]): CompanySetting {
  return validateSetCompany({ documentId: String(call.args.document_id ?? ''), company: String(call.args.company ?? ''), evidence: evidenceOf(call.args), tool: calledName(call) }, ctx, checks);
}

/** The `tie_file` / `mark_collected` calls of a turn: the pairs with validated evidence and the collected ids (never refused as a group). */
export function judgeTies(calls: readonly ParsedToolCall[], ctx: DecisionContext): NormalizedChanges {
  const ties = calls.filter((c) => c.name === 'tie_file' || c.name === 'mark_collected');
  return normalizeChanges(assembleCalls(ties), ctx, { changesBefore: true });
}

/** One `ask_team` call: once per run, before the ending, and the question rules (openspec `team-questions`). */
export function judgeAskTeam(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState): Judged<TeamQuestionDecision> {
  const tool = calledName(call);
  const fault = runAskTeamBeforeEnding(state.endedBy, tool) ?? runOneTeamQuestion(tool, state.asked);
  if (fault) return refused(fault);
  try {
    const { question, why, evidence_message_id } = call.args;
    return { ok: true, value: validateTeamQuestion({ question: String(question ?? ''), why: String(why ?? ''), evidenceMessageId: String(evidence_message_id ?? '') }, ctx, tool) };
  } catch (err) {
    return refused(messageOf(err));
  }
}

/** One `document_fetch` call: once per run, a valid action for the provider's state (applied with the run's message). */
export function judgeDocumentFetch(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState): Judged<DocumentFetchDecision> {
  const fault = runNothingAfterEnding(state.endedBy) ?? runOneFetchStep(calledName(call), state.fetchSet);
  if (fault) return refused(fault);
  try {
    const { action, provider, document_keys } = call.args;
    // The action is one of the enum's values: the shape check (parseTurnCalls) already ran.
    const request = { action: action as DocumentFetchAction, provider: String(provider ?? ''), documentKeys: Array.isArray(document_keys) ? document_keys.map(String) : [] };
    return { ok: true, value: validateDocumentFetch(request, ctx, call.calledAs ? { action: 'action', provider: 'provider', documentKeys: 'document_keys' } : undefined) };
  } catch (err) {
    return refused(messageOf(err));
  }
}

/** What an accepted reminder call does (openspec `weekly-reminder`). */
export type ReminderStep = { kind: 'create'; next: FutureReminder } | { kind: 'remove'; reason: string } | { kind: 'stop'; reason: string };

/** One reminder call: before the ending, and the rule of its tool. `ctx.fixedReminders.next` is the future reminder that waits at the moment of the call. */
export function judgeReminderTool(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState): Judged<ReminderStep> {
  const fault = runNothingAfterEnding(state.endedBy) ?? reminderAgentHasFixedReminders(call.name, Boolean(ctx.fixedReminders));
  if (fault) return refused(fault);
  // The check above refused an agent type without fixed reminders.
  const rules = ctx.fixedReminders!;
  if (call.name === 'create_future_reminder') {
    const created = judgeCreateReminder(call.args, rules);
    return created.ok ? { ok: true, value: { kind: 'create', next: created.value } } : created;
  }
  if (call.name === 'remove_future_reminder') {
    const removed = judgeRemoveReminder(call.args, rules);
    return removed.ok ? { ok: true, value: { kind: 'remove', reason: removed.value.reason } } : removed;
  }
  const stopped = judgeStopReminders(call.args, state.asked || (ctx.openTeamQuestion ?? null) !== null);
  return stopped.ok ? { ok: true, value: { kind: 'stop', reason: stopped.value.reason } } : stopped;
}

/** An accepted message call: the message and its send time. */
export interface JudgedMessage {
  message: FollowUpMessage;
  sendAt: string;
  reasoning: string;
}

/** The one message of a run, as the terminal call carries it: the window and template rules, the send time (picked by code for a type with fixed reminders). */
export function judgeMessage(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState): Judged<JudgedMessage> {
  const ended = runOneEnding(state.endedBy);
  if (ended) return refused(ended);
  try {
    const message = normalizeFollowUpMessage(
      call.name === 'send_whatsapp_text'
        ? { whatsapp_text: String(call.args.text ?? ''), whatsapp_template: null }
        : { whatsapp_text: null, whatsapp_template: { template_id: String(call.args.template_id ?? ''), variables: Array.isArray(call.args.variables) ? call.args.variables.map(String) : [] } },
      ctx,
    );
    if (ctx.fixedReminders) {
      const sendAt = answerSendAt(ctx.windowOpen, ctx.fixedReminders.now, ctx.fixedReminders.timeZone);
      return { ok: true, value: { message, sendAt, reasoning: String(call.args.reasoning ?? '') } };
    }
    const badTime = endingSendAtValid(call.args.send_at);
    if (badTime) return refused(badTime);
    // The check above accepted the value: it is a text in one of the two forms.
    const sendAt = normalizeSendAt(typeof call.args.send_at === 'string' ? call.args.send_at : null)!;
    return { ok: true, value: { message, sendAt, reasoning: String(call.args.reasoning ?? '') } };
  } catch (err) {
    return refused(messageOf(err));
  }
}

/** `client_declined` is the whole run (openspec `client-decline`): refused when the run already did anything else. */
export function judgeDecline(call: ParsedToolCall, state: RunJudgeState): Judged<{ reasoning: string }> {
  const fault = runOneEnding(state.endedBy) ?? endingDeclineIsWholeRun(calledName(call), state, call.calledAs);
  if (fault) return refused(fault);
  return { ok: true, value: { reasoning: String(call.args.reasoning ?? '') } };
}

/**
 * `wait` (openspec `wait-for-team-answer`): the agent ends the run with no
 * message and nothing scheduled. A general decision: no state of the client
 * is required and the reason is not judged beyond being there. Refused when
 * the run owes the client a message: it asked the team, tied a file, changed
 * the checklist or set a fetch step; or when the accountant asked for a
 * message with the manual redraft (`trigger`). For a type with fixed
 * reminders (openspec `weekly-reminder`) it only means that nothing needs an
 * answer; a reminder tool called in the run does not stand in its way.
 */
export function judgeWait(call: ParsedToolCall, state: RunJudgeState, trigger: string | null = null): Judged<{ reason: string }> {
  const ended = runOneEnding(state.endedBy);
  if (ended) return refused(ended);
  const tool = calledName(call);
  const reason = String(call.args.reason ?? '').trim();
  const fault =
    endingWaitHasReason(tool, reason, call.calledAs) ??
    endingWaitNotAfterTeamQuestion(tool, state.asked, call.calledAs) ??
    endingWaitNotAfterChanges(tool, state, call.calledAs) ??
    endingWaitNotOnRedraft(tool, trigger);
  if (fault) return refused(fault);
  return { ok: true, value: { reason } };
}

/** One accepted `record_answer` call: the question, what was chosen and said, the client's words and the message they were found in. */
export interface RecordedAnswer {
  questionKey: string;
  optionIds: string[];
  /** The free-text answer, or what the client added beyond the options; '' = nothing. */
  text: string;
  /** The whole answer in readable Hebrew. */
  answer: string;
  quote: string;
  messageId: string;
}

/**
 * `record_answer` (openspec `intake-questions`): a question that is asked of
 * this client, options the question has, and a quote that appears verbatim in
 * an inbound message the model was shown (a message the injection screen
 * withheld never counts). The reply to the summary is recorded the same way,
 * under its own key. `seen` = the questions already answered in this turn.
 */
export function judgeRecordAnswer(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState, seen: ReadonlySet<string> = new Set()): Judged<RecordedAnswer> {
  const tool = calledName(call);
  const noQuestions = runNothingAfterEnding(state.endedBy) ?? answerAgentHasQuestions(tool, Boolean(ctx.questionnaire));
  if (noQuestions) return refused(noQuestions);
  // The check above refused an agent type without questions.
  const questionnaire = ctx.questionnaire!;
  const { questions, answers } = questionnaire;
  const questionKey = String(call.args.question_key ?? '').trim();
  const unknownKey = answerQuestionKeyKnown(tool, questionKey, questions);
  if (unknownKey) return refused(unknownKey);
  // The check above refused a key that is no question.
  const question = questionOf(questions, questionKey)!;
  const notNow = questionKey === SUMMARY_KEY ? summaryNotWaiting(tool, questionKey, questionnaire) : answerQuestionIsDue(tool, questionKey, questions, question, answers);
  if (notNow) return refused(notNow);
  const twice = answerOneCallPerQuestion(tool, questionKey, seen);
  if (twice) return refused(twice);
  const optionIds = [...new Set(Array.isArray(call.args.option_ids) ? call.args.option_ids.map((id) => String(id).trim()) : [])];
  const text = String(call.args.answer ?? '').trim().slice(0, 1000);
  // A question of kind text: no options, and a text. A question with options: the four faults of the chosen options, in the order checkChoice finds them.
  const fault =
    answerTextQuestionNoOptions(tool, questionKey, question, optionIds) ??
    answerTextNotEmpty(tool, questionKey, question, text) ??
    answerOptionsOfQuestion(tool, questionKey, question, optionIds) ??
    answerOptionGiven(tool, questionKey, question, optionIds) ??
    answerSingleOption(tool, questionKey, question, optionIds) ??
    answerNoneOptionAlone(tool, questionKey, question, optionIds);
  if (fault) return refused(fault);
  const quote = String(call.args.quote ?? '').trim();
  const noQuote = answerQuoteGiven(tool, questionKey, quote);
  if (noQuote) return refused(noQuote);
  const withheld = ctx.intake?.withheldMessageIds ?? new Set<string>();
  const messages = [...(ctx.intake?.inboundTexts ?? new Map<string, string>())].filter(([id]) => !withheld.has(id)).reverse();
  const bodies = messages.map(([, body]) => body);
  const notFound = answerQuoteInMessage(tool, questionKey, quote, bodies);
  if (notFound) return refused(notFound);
  // The check above refused a quote that is in no message.
  const found = messages.find(([, body]) => quoteAppearsIn(quote, body))!;
  return { ok: true, value: { questionKey, optionIds, text, answer: answerTextHe(question, { optionIds, text }), quote: quote.slice(0, 1000), messageId: found[0] } };
}

/** Why the summary cannot be answered now, or null when it waits for the client: approved already, or not sent yet. */
function summaryNotWaiting(tool: string, questionKey: string, questionnaire: QuestionnaireState): string | null {
  const step = stepOf(questionnaire);
  return answerSummaryNotApproved(tool, questionKey, step.kind === 'approved') ?? answerSummaryWasSent(tool, questionKey, step.kind === 'ask' ? step.question.key : null);
}

/**
 * The question tool (openspec `annual-report-planner-tools`, "One tool replies
 * and asks the next question"): code picks and writes the question, the model
 * only a short reply before it. Refused once the summary is approved and
 * outside the 24h window, where no question can be sent.
 */
export function judgeAskNext(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState): Judged<{ reply: string; reasoning: string }> {
  const tool = calledName(call);
  const noQuestionnaire = runOneEnding(state.endedBy) ?? questionAgentHasQuestionnaire(tool, Boolean(ctx.questionnaire));
  if (noQuestionnaire) return refused(noQuestionnaire);
  // The check above refused an agent type without a questionnaire.
  const questionnaire = ctx.questionnaire!;
  const closed =
    questionSummaryNotApproved(tool, questionnaire.approved, offeredName('send_whatsapp_text', ctx.tools)) ??
    questionWindowOpen(tool, ctx.windowOpen, offeredName('send_whatsapp_template', ctx.tools));
  if (closed) return refused(closed);
  const reply = String(call.args.reply_before_question ?? '').trim();
  const fault = questionReplyLength(tool, reply, replyMax(questionnaire)) ?? fenceTokenFault(reply, ctx.fenceToken, 'reply_before_question');
  if (fault) return refused(fault);
  return { ok: true, value: { reply, reasoning: String(call.args.reasoning ?? '') } };
}

/** The goal state `goal_complete` is judged on: the live checklist the caller supplies. */
export interface LiveGoalState {
  hasDocuments: boolean;
  /** Every row is approved / stated / not_required / retired. */
  allSettled: boolean;
  /** The names of the rows that are not settled yet — the refusal names them. */
  unsettled?: readonly string[];
  /** The keys of the intake questions still without an answer (openspec `intake-questions`); absent or empty = none open. */
  unansweredQuestions?: readonly string[];
  /** False while the client has not approved the questionnaire's summary; absent for a type without questions. */
  summaryApproved?: boolean;
}

/** What completion needs from the questionnaire: the due questions still open, and the approval. Empty for a type without questions. */
export function questionnaireGoalState(questionnaire: QuestionnaireState | undefined): Pick<LiveGoalState, 'unansweredQuestions' | 'summaryApproved'> {
  if (!questionnaire) return {};
  return { unansweredQuestions: openQuestions(questionnaire.questions, questionnaire.answers).map((q) => q.key), summaryApproved: questionnaire.approved };
}

/**
 * `goal_complete` (openspec `declaration-completion`): accepted when every row
 * is settled, with no confirmation from the client; refused otherwise, naming
 * the rows that are still open. Clients with no documents trust the call.
 */
export function judgeGoalComplete(call: ParsedToolCall, live: LiveGoalState, state: RunJudgeState, tools?: DecisionContext['tools']): Judged<{ reasoning: string }> {
  const tool = calledName(call);
  const fault =
    runOneEnding(state.endedBy) ??
    endingGoalQuestionsAnswered(tool, live.unansweredQuestions ?? [], offeredName('record_answer', tools)) ??
    endingGoalSummaryApproved(tool, live.summaryApproved, offeredName('ask_next_questionnaire_question', tools)) ??
    endingGoalDocumentsSettled(tool, live);
  if (fault) return refused(fault);
  return { ok: true, value: { reasoning: String(call.args.reasoning ?? '') } };
}

// ---------------------------------------------------------------------------
// A whole run at once (the evals harness, the tests)

/** How a judged run ended. */
export type RunEndingKind = 'message' | 'question' | 'goal_complete' | 'client_declined' | 'wait' | 'none';

export interface JudgedRun {
  /** Every call that passed the shape check, in execution order. */
  accepted: ParsedToolCall[];
  /** Every refusal, shape faults included, in execution order. */
  refusals: { call: ToolCall; reason: string }[];
  /** The checks the validators reported (stated cost, company, vehicle). */
  checks: GateCheck[];
  /** The checklist changes and ties of the whole run, merged. */
  changes: NormalizedChanges;
  /** The accepted `record_answer` calls, in order (openspec `intake-questions`). */
  answers: RecordedAnswer[];
  teamQuestion: TeamQuestionDecision | null;
  documentFetch: DocumentFetchDecision | null;
  ending: RunEndingKind;
  /** The accepted message, when the run ended with one. */
  message: JudgedMessage | null;
  /** The future reminder that waits after the run (openspec `weekly-reminder`); null when none does. */
  futureReminder: FutureReminder | null;
  /** Why the run stopped the weekly reminders; null when it did not. */
  weeklyStopped: string | null;
  /** The reasoning of the terminal call, '' when none. */
  reasoning: string;
}

/**
 * Judges the calls of a whole run as one turn, with no database: the shape
 * check, the checklist units, the ties, the team question, the reminder tools, the fetch step and
 * the terminal calls in the fixed order, a simulated run state in between. The
 * goal state (`live`) is what the caller knows of the checklist. Nothing is
 * applied; this is what the evals harness and the tests judge.
 */
export function judgeRun(
  calls: readonly ToolCall[],
  ctx: DecisionContext,
  live: LiveGoalState = { hasDocuments: true, allSettled: ctx.intake?.allSettled ?? false, ...questionnaireGoalState(ctx.questionnaire) },
  trigger: string | null = null,
): JudgedRun {
  const { accepted, faults } = parseTurnCalls(calls, ctx);
  const ordered = inExecutionOrder(accepted);
  const refusals: JudgedRun['refusals'] = faults.map((f) => ({ call: f.call, reason: f.reason }));
  const checks: GateCheck[] = [];
  const state = freshRunState();
  // The answers first (the resolutions of the same run rest on them); an answer recorded here closes its question for goal_complete.
  const answers: RecordedAnswer[] = [];
  for (const call of ordered.filter((c) => c.name === 'record_answer')) {
    const j = judgeRecordAnswer(call, ctx, state, new Set(answers.map((a) => a.questionKey)));
    if (j.ok) answers.push(j.value);
    else refusals.push({ call, reason: j.refusal });
  }
  const answeredNow = new Set(answers.map((a) => a.questionKey));
  const liveNow: LiveGoalState = { ...live, unansweredQuestions: (live.unansweredQuestions ?? []).filter((k) => !answeredNow.has(k)) };
  const units = judgeChecklistUnits(ordered, ctx, state, checks);
  for (const r of units.refused) refusals.push({ call: r.call, reason: r.reason });
  if (changeCount(units.merged) > 0) state.changesBefore = true;
  let changes = units.merged;
  const ties = judgeTies(ordered, ctx);
  const tied =
    ties.matched_files.length > 0 ||
    ties.collected_document_ids.length > 0 ||
    [...changes.resolutions.flatMap((r) => (r.resolution === 'required' ? r.instances : [])), ...changes.addedInstances.flatMap((a) => a.instances)].some((i) => i.fileIds.length > 0);
  if (tied) state.tied = true;
  changes = { ...changes, matched_files: ties.matched_files, collected_document_ids: ties.collected_document_ids };
  let teamQuestion: TeamQuestionDecision | null = null;
  let documentFetch: DocumentFetchDecision | null = null;
  let ending: RunEndingKind = 'none';
  let message: JudgedRun['message'] = null;
  let reasoning = '';
  let futureReminder: FutureReminder | null = ctx.fixedReminders?.next ?? null;
  let weeklyStopped: string | null = null;
  for (const call of ordered) {
    if (call.name === 'ask_team') {
      const j = judgeAskTeam(call, ctx, state);
      if (j.ok) {
        teamQuestion = j.value;
        state.asked = true;
      } else refusals.push({ call, reason: j.refusal });
    } else if (isReminderTool(call.name)) {
      const j = judgeReminderTool(call, ctx.fixedReminders ? { ...ctx, fixedReminders: { ...ctx.fixedReminders, next: futureReminder } } : ctx, state);
      if (!j.ok) refusals.push({ call, reason: j.refusal });
      else if (j.value.kind === 'create') futureReminder = j.value.next;
      else if (j.value.kind === 'remove') futureReminder = null;
      else weeklyStopped = j.value.reason;
    } else if (call.name === 'document_fetch') {
      const j = judgeDocumentFetch(call, ctx, state);
      if (j.ok) {
        documentFetch = j.value;
        state.fetchSet = true;
      } else refusals.push({ call, reason: j.refusal });
    } else if (isTerminalTool(call.name)) {
      if (call.name === 'send_whatsapp_text' || call.name === 'send_whatsapp_template') {
        const j = judgeMessage(call, ctx, state);
        if (j.ok) {
          message = j.value;
          reasoning = j.value.reasoning;
          ending = 'message';
          state.endedBy = call.name;
        } else refusals.push({ call, reason: j.refusal });
      } else if (call.name === 'goal_complete') {
        const j = judgeGoalComplete(call, liveNow, state);
        if (j.ok) {
          reasoning = j.value.reasoning;
          ending = 'goal_complete';
          state.endedBy = call.name;
        } else refusals.push({ call, reason: j.refusal });
      } else if (call.name === 'wait') {
        const j = judgeWait(call, state, trigger);
        if (j.ok) {
          reasoning = j.value.reason;
          ending = 'wait';
          state.endedBy = call.name;
        } else refusals.push({ call, reason: j.refusal });
      } else {
        const j = judgeDecline(call, state);
        if (j.ok) {
          reasoning = j.value.reasoning;
          ending = 'client_declined';
          state.endedBy = call.name;
        } else refusals.push({ call, reason: j.refusal });
      }
    }
  }
  return { accepted: ordered, refusals, checks, answers, changes, teamQuestion, documentFetch, ending, message, futureReminder, weeklyStopped, reasoning };
}
