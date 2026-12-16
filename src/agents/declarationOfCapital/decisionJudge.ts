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
      const key = `${head.name}:${targetId}`;
      if (targets.has(key)) {
        const reason = `${head.name} targets document ${targetId} twice in this turn — one call per row`;
        for (const call of unit) refusedCalls.push({ call, reason });
        continue;
      }
      targets.add(key);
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
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — ${tool} comes before the message`);
  if (state.asked) return refused(`${tool} was already called in this run — one question per run`);
  try {
    const { question, why, evidence_message_id } = call.args;
    return { ok: true, value: validateTeamQuestion({ question: String(question ?? ''), why: String(why ?? ''), evidenceMessageId: String(evidence_message_id ?? '') }, ctx, tool) };
  } catch (err) {
    return refused(messageOf(err));
  }
}

/** One `document_fetch` call: once per run, a valid action for the provider's state (applied with the run's message). */
export function judgeDocumentFetch(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState): Judged<DocumentFetchDecision> {
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — nothing runs after the ending`);
  if (state.fetchSet) return refused(`${calledName(call)} was already set in this run — one fetch step per run`);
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
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — nothing runs after the ending`);
  const rules = ctx.fixedReminders;
  if (!rules) return refused(`${call.name}: this agent has no fixed reminders`);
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
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — one ending per run`);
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
    const sendAt = normalizeSendAt(typeof call.args.send_at === 'string' ? call.args.send_at : null);
    if (!sendAt) {
      return refused(`send_at "${String(call.args.send_at ?? '')}" is not valid — give "YYYY-MM-DD HH:MM" in the accountant's timezone, or "asap" for a client who is waiting now`);
    }
    return { ok: true, value: { message, sendAt, reasoning: String(call.args.reasoning ?? '') } };
  } catch (err) {
    return refused(messageOf(err));
  }
}

/** How a refusal names the website download step this run set: by the shared tool, or in words for a type with its own tool names. */
const fetchStepWords = (call: ParsedToolCall): string => (call.calledAs ? 'a website download step' : 'a document_fetch step');

/** `client_declined` is the whole run (openspec `client-decline`): refused when the run already did anything else. */
export function judgeDecline(call: ParsedToolCall, state: RunJudgeState): Judged<{ reasoning: string }> {
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — one ending per run`);
  const done = [
    ...(state.tied ? ['a file tie'] : []),
    ...(state.changesBefore ? ['a checklist change'] : []),
    ...(state.asked ? ['a team question'] : []),
    ...(state.fetchSet ? [fetchStepWords(call)] : []),
  ];
  if (done.length > 0) return refused(`${calledName(call)} is the whole run — this run already made ${done.join(', ')}; end it with a message instead`);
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
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — one ending per run`);
  const tool = calledName(call);
  const reason = String(call.args.reason ?? '').trim();
  if (reason === '') return refused(`${tool}: the reason is empty — say in one short sentence ${call.calledAs ? 'why no message is needed' : 'what you are waiting for'}`);
  if (state.asked) return refused(`${tool} refused: this run asked the team — first tell the client that the office is being consulted; you may ${call.calledAs ? 'end without a message' : 'wait'} in a later run`);
  const done = [
    ...(state.tied ? ['a file tie'] : []),
    ...(state.changesBefore ? ['a checklist change'] : []),
    ...(state.fetchSet ? [fetchStepWords(call)] : []),
  ];
  if (done.length > 0) return refused(`${tool} refused: this run already made ${done.join(', ')} — the client must be told the result; end the run with a message`);
  if (trigger === 'admin_redraft') return refused(`${tool} refused: the accountant asked for a message now — end the run with a message`);
  return { ok: true, value: { reason } };
}

/** One accepted `record_answer` call: the question, the summary, the client's words and the message they were found in. */
export interface RecordedAnswer {
  questionKey: string;
  answer: string;
  quote: string;
  messageId: string;
}

/**
 * `record_answer` (openspec `intake-questions`): the key must be a question of
 * the client's agent type, the answer must not be empty, and the quote must
 * appear verbatim in an inbound message the model was shown (a message the
 * injection screen withheld does not count). Returns the newest message that
 * holds the quote. `seen` holds the keys already recorded in this turn.
 */
export function judgeRecordAnswer(call: ParsedToolCall, ctx: DecisionContext, state: RunJudgeState, seen: ReadonlySet<string> = new Set()): Judged<RecordedAnswer> {
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — nothing runs after the ending`);
  const tool = calledName(call);
  const questions = ctx.questions ?? [];
  if (questions.length === 0) return refused(`${tool}: this agent has no intake questions`);
  const questionKey = String(call.args.question_key ?? '').trim();
  if (!questions.some((q) => q.key === questionKey)) {
    return refused(`${tool}: "${questionKey}" is not a question key — the keys are: ${questions.map((q) => q.key).join(', ')}`);
  }
  if (seen.has(questionKey)) return refused(`${tool} targets question ${questionKey} twice in this turn — one call per question`);
  const answer = String(call.args.answer ?? '').trim();
  if (answer === '') return refused(`${tool} for ${questionKey}: the answer is empty — summarise what the client said`);
  const quote = String(call.args.quote ?? '').trim();
  if (quote === '') return refused(`${tool} for ${questionKey}: the quote is empty — quote the client's own words from one of the client's messages`);
  const withheld = ctx.intake?.withheldMessageIds ?? new Set<string>();
  const messages = [...(ctx.intake?.inboundTexts ?? new Map<string, string>())].filter(([id]) => !withheld.has(id)).reverse();
  const found = messages.find(([, text]) => quoteAppearsIn(quote, text));
  if (!found) return refused(`${tool} for ${questionKey}: the quote is not contained verbatim in any message of the client — quote the client's exact words`);
  return { ok: true, value: { questionKey, answer: answer.slice(0, 1000), quote: quote.slice(0, 1000), messageId: found[0] } };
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
}

/**
 * `goal_complete` (openspec `declaration-completion`): accepted when every row
 * is settled, with no confirmation from the client; refused otherwise, naming
 * the rows that are still open. Clients with no documents trust the call.
 */
export function judgeGoalComplete(call: ParsedToolCall, live: LiveGoalState, state: RunJudgeState, tools?: DecisionContext['tools']): Judged<{ reasoning: string }> {
  const tool = calledName(call);
  if (state.endedBy) return refused(`the run already ended with ${state.endedBy} — one ending per run`);
  const open = live.unansweredQuestions ?? [];
  if (open.length > 0) {
    return refused(`${tool} refused: intake questions are still unanswered: ${open.join(', ')} — ask the client and record each answer with ${offeredName('record_answer', tools)}`);
  }
  if (live.hasDocuments && !live.allSettled) {
    const names = (live.unsettled ?? []).slice(0, 5);
    const which = names.length > 0 ? `: ${names.join(', ')}${(live.unsettled?.length ?? 0) > names.length ? ', …' : ''}` : '';
    return refused(`${tool} refused: documents are still unsettled (pending, collected or claimed rows remain)${which}`);
  }
  return { ok: true, value: { reasoning: String(call.args.reasoning ?? '') } };
}

// ---------------------------------------------------------------------------
// A whole run at once (the evals harness, the tests)

/** How a judged run ended. */
export type RunEndingKind = 'message' | 'goal_complete' | 'client_declined' | 'wait' | 'none';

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
  live: LiveGoalState = { hasDocuments: true, allSettled: ctx.intake?.allSettled ?? false, unansweredQuestions: (ctx.questions ?? []).filter((q) => !q.answered).map((q) => q.key) },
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
