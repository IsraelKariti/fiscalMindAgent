import { profileOfClient } from '../shared/clientWork.js';
import * as llmUsage from '../../db/queries/llmUsage.js';
import * as clients from '../../db/queries/clients.js';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import * as clientFiles from '../../db/queries/clientFiles.js';
import * as messages from '../../db/queries/messages.js';
import * as auditEvents from '../../db/queries/auditEvents.js';
import * as waSenders from '../../db/queries/waSenders.js';
import * as waTemplates from '../../db/queries/waTemplates.js';
import * as users from '../../db/queries/users.js';
import * as teamQuestions from '../../db/queries/teamQuestions.js';
import * as clientAnswers from '../../db/queries/clientAnswers.js';
import { profileOrCapital, type CollectorProfile } from '../shared/collectorProfile.js';
import { approveQuestionnaire } from '../annualReport/questionnaireApproval.js';
import { givenAnswersOf, openQuestions, SUMMARY_KEY, type QuestionnaireState } from '../annualReport/questionnaire.js';
import { scheduleQuestionnaireMessage } from '../annualReport/questionnaireSend.js';
import * as scheduledJobs from '../../db/queries/scheduledJobs.js';
import { sendWhatsAppTextAndRecord } from '../../twilio/sendAndRecord.js';
import { closingMessageDelivery } from './closingMessage.js';
import { buildPrompt, clientDueDate, type QuestionnairePromptInput, type Prompt, type VerificationResultPromptInput, type WaChannelState } from './prompt.js';
import { sendClaimedDocumentsEmail, sendGoalCompleteEmail, sendTeamQuestionEmail } from './notifyAccountant.js';
import { teamQuestionAddressee } from './teamQuestions.js';
import { applicableFilePairs, fileMatchesDocument, isQuarantined } from '../shared/fileEvidence.js';
import { plannerFenceToken, sanitizeInline, sanitizeUntrusted } from '../shared/promptSafety.js';
import { REFUSAL_TEXT_LIMIT, checkOfRefusal } from '../shared/checkFailure.js';
import { lastInboundMessageAt, localMinuteLabel, resolveSendAt, rollBlockedSendAt } from '../shared/sendAtGuard.js';
import { syncMondayDocumentsStatus } from '../shared/mondayStatusSync.js';
import { capitalClientTaxYear } from '../shared/taxYear.js';
import { getCatalogType } from './catalog.js';
import { approvedPropertyFilesOf, provenFactsLine, provenFactsOf } from './provenFacts.js';
import { selfEvidentFilesOf } from './selfEvidentFiles.js';
import { readSpouse } from './spouseIdentity.js';
import { mergeVehicleEvidence, vehicleEvidenceOf } from './vehicleDeclaration.js';
import { replacementOfRetirement } from './retirementReplacement.js';
import { verifyBatch } from './verifyDocument.js';
import { promptResultsAwaitingDelivery, type VerificationResult } from './verifyBatchRules.js';
import { childDisplayName } from './splitChildNames.js';
import { assignFilesToNewRows, decideCollectOrClaim, filterPairsByCompany, type NewRowFiles } from './fileTies.js';
import { planCompanySplit } from './companySplit.js';
import { lostFilesByMessage } from './lostFiles.js';
import { isListSettled, isSettledStatus } from './goalCompletion.js';
import {
  addInstanceDetail,
  anchorIdOf,
  askTeamDetail,
  attributeCollectionOutcome,
  concludeDetail,
  refusedDetail,
  resolveDocumentDetail,
  retireDocumentDetail,
  setCompanyDetail,
  sendMessageDetail,
  stateCostDetail,
  stateVehicleDetail,
  documentFetchDetail,
  tieResultText,
  recordedAnswerText,
  summaryApprovedText,
  toolHeader,
  toolResultText,
  reminderToolDetail,
  waitDetail,
  type CompanySplitDetail,
  type RunEnding,
  type TieVerdict,
} from './toolStepDetails.js';
import { check, type GateCheck } from '../shared/gateChecks.js';
import { ending as endingCheck } from './checks/planner/ending.js';
import { listUnchangedSinceCheck } from './checks/planner/listUnchangedSinceCheck.js';
import { questionnaireMessageIsDue } from './checks/planner/questionnaireMessageIsDue.js';
import { reminderStopQuestionStillOpen } from './checks/planner/reminderStopQuestionStillOpen.js';
import { runNothingAfterEnding } from './checks/planner/runNothingAfterEnding.js';
import type { ExecuteOutcome } from '../../llm/toolLoop.js';
import { vehicleFactsLine } from './vehicleDeclaration.js';
import { DECLARATION_OF_CAPITAL } from './agentType.js';
import { decide, type DecideResult } from './decide.js';
import { sentParameters, calledName, describeCall, describeCalls, inExecutionOrder, isChecklistTool, isReminderTool, isTerminalTool, parseTurnCalls, type ParsedToolCall, type ToolCall } from './decisionTools.js';
import { runStandaloneStep, type HostOutcome, type ReceivedCall, type StandaloneHost } from './standaloneStep.js';
import { judgeAskTeam, judgeChecklistUnits, judgeDecline, judgeDocumentFetch, judgeGoalComplete, judgeMessage, judgeAskNext, questionnaireGoalState, judgeRecordAnswer, judgeReminderTool, judgeTies, judgeWait, type LiveGoalState, type RecordedAnswer, type ReminderStep, type RunJudgeState } from './decisionJudge.js';
import {
  allowedDocumentFetchActions,
  type DecisionContext,
  type DocumentFetchDecision,
  type FollowUpMessage,
  type IntakeDecisionState,
  type NormalizedChanges,
  type StatedCost,
  type StatedVehicle,
  type TeamQuestionDecision,
} from './decisionSchema.js';
import { applyDocumentFetchAction, loadDocumentFetchContexts, pendingKeys, sitesForUnnamedRows, type DocumentFetchContext } from './documentFetch/flow.js';
import { getProviderSpec } from './documentFetch/providers.js';
import { clientIdNumber } from './documentFetch/clientId.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { recordAudit, recordAuditInOrder, type AuditAction } from '../../audit/audit.js';
import { scheduleDraftMessage } from '../../orchestration/scheduleDraftMessage.js';
import { windowCloseTime } from '../../orchestration/whatsappWindow.js';
import { env } from '../../config/env.js';
import { LIVE_JUDGE, callsBeforeMessage, judgeDraft, messageJudgeCheck, type JudgeDeps, type JudgeDraftResult } from '../shared/messageJudge.js';
import type { RunCallLine } from '../shared/promptValues/runCallLines.js';
import { logger } from '../../util/logger.js';
import type { AgentContext } from '../types.js';
import type { ClientAnswerRow, ClientDocumentRow, ClientRow, ClientFileRow, MessageRow, TeamQuestionRow } from '../../db/types.js';
import { missingTemplateReason, splitTemplatesByPurpose } from './templatePurpose.js';
import { handleClientDecline } from './clientDecline.js';
import { waitingReminder, type FixedReminderRules, type FutureReminder } from './weeklyReminder.js';
import { planAfterWait } from './weeklyReminderSend.js';

/**
 * What the agent may do on WhatsApp right now: the client must be opted in
 * with a valid number, the accountant must have a sender, and there must be
 * something sendable (an open 24h window for free-form text, or at least one
 * approved template usable for this client).
 */
export async function getWaChannelState(client: ClientRow, now: Date, agentType: string): Promise<WaChannelState> {
  if (!client.wa_enabled || !client.wa_phone) {
    return {
      allowed: false,
      unavailableReason: 'the client has not opted in to WhatsApp',
      windowOpen: false,
      windowClosesAt: null,
      templates: [],
      hiddenTemplates: [],
    };
  }
  const sender = client.agent_instance_id ? await waSenders.getByInstanceId(client.agent_instance_id) : null;
  if (!sender) {
    return {
      allowed: false,
      unavailableReason: 'no WhatsApp sender number is assigned to this agent',
      windowOpen: false,
      windowClosesAt: null,
      templates: [],
      hiddenTemplates: [],
    };
  }
  const [lastInboundAt, firstContactDone, allTemplates] = await Promise.all([
    messages.lastInboundWhatsAppAt(client.id),
    messages.hasDeliveredOutbound(client.id),
    waTemplates.listForAgentType(agentType),
  ]);
  const windowClosesAt = windowCloseTime(lastInboundAt);
  const windowOpen = windowClosesAt !== null && now < windowClosesAt;
  // A type with fixed messages (openspec `weekly-reminder`) uses its own templates only: one
  // without an agent type speaks of other work.
  const ownTemplates = profileOrCapital(agentType).followUps === 'planner' ? allTemplates : allTemplates.filter((t) => t.agent_type === agentType);
  const { templates, hiddenTemplates } = splitTemplatesByPurpose(ownTemplates, firstContactDone);
  const unavailableReason = missingTemplateReason(windowOpen, templates.length, firstContactDone);
  if (unavailableReason) {
    return {
      allowed: false,
      unavailableReason,
      windowOpen: false,
      windowClosesAt: null,
      templates: [],
      hiddenTemplates,
    };
  }
  return { allowed: true, unavailableReason: null, windowOpen, windowClosesAt, templates, hiddenTemplates };
}


/** How the run ended, as the terminal executors record it (openspec `planner-answer-tools`, "A run ends with exactly one ending"). */
interface RunEnded {
  kind: 'message' | 'goal_complete' | 'client_declined' | 'wait';
  call: ParsedToolCall;
  messageId?: string;
  sendAt?: string;
}

/** What the run did so far — the cross-call rules read it (a decline after a tie, a second ask). */
interface RunState {
  ended: RunEnded | null;
  /** `ask_team` was accepted in this run. */
  asked: boolean;
  /** A file was tied or a document collected in this run. */
  tied: boolean;
  /** A resolution, addition, retirement, company set or statement was applied in this run. */
  changed: boolean;
  /** An accepted `document_fetch`: applied with the message (or with the goal completion). */
  pendingFetch: { call: ParsedToolCall; decision: DocumentFetchDecision } | null;
  /** How many messages the message judge refused in this run (openspec `message-judge`): at most MAX_JUDGE_REFUSALS_PER_RUN. */
  judgeRefusals: number;
}

/** The run state as the pure judges read it (decisionJudge.ts). */
function judgeStateOf(state: RunState): RunJudgeState {
  return {
    changesBefore: state.changed,
    asked: state.asked,
    fetchSet: state.pendingFetch !== null,
    tied: state.tied,
    endedBy: state.ended ? calledName(state.ended.call) : null,
  };
}

/** A tool step buffered until the turn's verification ends, so the tie steps carry their verdict. */
interface PendingStep {
  call: ParsedToolCall;
  detail: Record<string, unknown>;
  target?: { type: string; id: string };
}

/**
 * One planner run in progress: what every step below shares. `documents`,
 * `files` and `intake` are reloaded or changed by the executors between
 * turns; `history` and `waState` are the snapshot the
 * run started from. `calls` and the `turn*` fields are the current turn's.
 */
interface PlanRun {
  ctx: AgentContext;
  client: ClientRow;
  clientId: string;
  now: Date;
  agentType: string;
  /** What the client's agent type brings to the engine: catalog, prompt, tools, questions (openspec `annual-report-agent`). */
  profile: CollectorProfile;
  /** The client's stored answers to the type's intake questions (openspec `intake-questions`); empty for a type without questions. */
  answers: ClientAnswerRow[];
  /** The declaration year is per client (from the monday board row) — the instance has no year. */
  taxYear: number;
  /** Delivered messages only: every rule reads what the client saw. */
  history: MessageRow[];
  documents: ClientDocumentRow[];
  files: ClientFileRow[];
  fileById: Map<string, ClientFileRow>;
  waState: WaChannelState;
  documentFetchContexts: DocumentFetchContext[];
  intake: IntakeDecisionState;
  /** The questions the agent asked the client's team, newest first (openspec `team-questions`): the prompt section and the one-open-question gate. */
  teamQuestions: TeamQuestionRow[];
  state: RunState;
  /** The accepted calls of the current turn, in execution order: each is executed and recorded as its own step (openspec `conversation-trace`). */
  calls: ParsedToolCall[];
  /** The result text each call of the current turn is answered with. */
  turnResults: Map<ParsedToolCall, string>;
  /** The step detail written for each call of the current turn (the tie verdict is appended to it). */
  turnDetails: Map<ParsedToolCall, Record<string, unknown>>;
  /** The checklist changes of the current turn (the rows it created, with the files named for them). */
  turnChanges: ChecklistChanges;
  /** A tie or collection landed in the current turn: a message of the same turn was written before the verdict. */
  turnHadTies: boolean;
  /** While set, tool steps are buffered (PendingStep) instead of written — flushed with the verdicts after verification. */
  deferSteps: boolean;
  pendingSteps: PendingStep[];
  /**
   * Set while a step of a `standalone` type runs (standaloneStep.ts): the tool steps wait here, one per call,
   * and are written when the whole step is done, with the final result text (the next step included).
   */
  heldSteps: Map<ParsedToolCall, PendingStep> | null;
  /** Checks the files of a step; the database tests put a fixed verdict here instead of the model call. */
  verify: typeof verifyBatch;
  /** The current turn of the run (1-based); 0 before the first turn. */
  turn: number;
  /** The input text the planner received in this run: the message judge reads the same text. */
  plannerInput: string;
  /** Every tool call of the turns that ended, with the result the planner received: the message judge reads them. */
  pastCalls: RunCallLine[];
  /** The messages of the current turn the message judge read, with what it decided. */
  turnJudged: Map<ParsedToolCall, JudgeDraftResult>;
  /** The message judge; null = no judge in this run (the database tests of a step, which make no model call). */
  judge: JudgeDeps | null;
}

/** A row this turn created, with the `add_instance` call it came from (anchor + instance name) so its step can be written once the files are assigned. */
interface CreatedRow extends NewRowFiles {
  /** The full row as inserted (apply_retirements reads its paper). */
  row: ClientDocumentRow;
  anchorId: string;
  instanceName: string;
  /** The call that made the row, when the step ran it on its own (standaloneStep.ts): it is found without the names. */
  call?: ParsedToolCall;
}

/** What the apply steps changed on the checklist in one turn. */
interface ChecklistChanges {
  /** How many decision items changed state (one per resolution, addition or retirement that landed). */
  applied: number;
  /** Rows created in this turn on the client's quoted words, with the waiting files the model named for them (openspec `unlisted-files`). */
  createdWithFiles: CreatedRow[];
  /** Rows born 'claimed' (the client says the office already holds the document): the accountant is told once. */
  claimedAtCreation: string[];
  /** Rows created in this turn whose instance carried a cost the client stated in the chat (openspec `chat-stated-cost`): closed by apply_stated_costs. */
  createdStated: { row: ClientDocumentRow; cost: StatedCost }[];
  /** Rows created in this turn whose instance carried vehicle facts the client stated in the chat (openspec `vehicle-declaration`): filled by apply_vehicle_declarations. */
  createdStatedVehicles: { row: ClientDocumentRow; statement: StatedVehicle }[];
}

function emptyChecklistChanges(): ChecklistChanges {
  return { applied: 0, createdWithFiles: [], claimedAtCreation: [], createdStated: [], createdStatedVehicles: [] };
}

/** What the collect step decided and did: the input of the verification targets and of the tie_file / mark_collected steps. */
interface CollectionOutcome {
  newlyCollected: string[];
  newlyClaimed: string[];
  /** Rows tied again to the file their last check rejected: left pending, the tie answered with that rejection. */
  alreadyRejected: string[];
  proposedCollected: string[];
  proposedPairs: { file_id: string; document_id: string }[];
  refusedTies: ReturnType<typeof assignFilesToNewRows>['refused'];
  splitDetail: CompanySplitDetail;
  /** Items the split renamed or created: their verification file is this turn's pair, never a stale strong match. */
  splitTouched: Set<string>;
}

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, REFUSAL_TEXT_LIMIT);

/**
 * One planner run (openspec `planner-answer-tools`): the model calls tools in a
 * loop; every turn's calls are judged and executed here (executeTurn) and
 * answered with their results — a tie with its verification verdict — until an
 * accepted terminal call ends the run: a message (scheduled), goal_complete,
 * client_declined or wait. The trail reads, per turn, validate_message → one step per
 * call (set_required, add_instance, …, tie_file, mark_collected, ask_team,
 * send_whatsapp_* / goal_complete / client_declined / wait) → and at the end the
 * code-written conclude step (openspec `conversation-trace`). A run without
 * an ending (two turns without a call, or the turn cap) fails loudly; what it
 * applied stands.
 */
export async function planFollowUp(ctx: AgentContext): Promise<void> {
  const run = await loadPlanningContext(ctx);
  // The stop of the weekly reminders holds until the next run, which decides again (openspec `weekly-reminder`).
  if (run.profile.followUps !== 'planner') await teamQuestions.setWeeklyStopped(run.clientId, null);
  const result = await askPlanner(run);
  const ended = run.state.ended;
  if (result.ended === 'terminal' && ended) {
    recordConclude(run, runEndingOf(ended, result.turns));
    // `wait` with fixed reminders (openspec `weekly-reminder`): no answer now, and the week starts here.
    const { followUps } = run.profile;
    if (ended.kind === 'wait' && followUps !== 'planner') await planAfterWait(run.ctx, run.profile, followUps.everyDays);
    return;
  }
  // No ending (openspec `planner-answer-tools`, "A run ends with exactly one ending"): the gate row of the last turn says so, the conclude step records the failure.
  const why = result.ended === 'cap' ? 'cap' : 'no_ending';
  const note = endingCheck(why, result.turns);
  recordGateRow(run, result.turns, false, [check('ending', false, note, { observed: describeCalls(result.calls) })]);
  if (run.state.pendingFetch) {
    const { call, decision } = run.state.pendingFetch;
    recordToolStep(run, call, { ...documentFetchDetail(call, { applied: false, provider: decision.provider, documentKeys: decision.documentKeys, messageId: null }), reason: 'not applied: the run ended without a message' });
  }
  recordConclude(run, { kind: 'failed', why, turns: result.turns });
  throw new Error(`planFollowUp: the planner run ended without an ending (${result.ended}) for client ${run.clientId} after ${result.turns} turns`); // not a check
}

/** The code-written conclude step's input, from the terminal call that ended the run. */
function runEndingOf(ended: RunEnded, turns: number): RunEnding {
  const reasoning = typeof ended.call.args.reasoning === 'string' ? ended.call.args.reasoning : '';
  if (ended.kind === 'message') return { kind: 'message', messageId: ended.messageId ?? '', sendAt: ended.sendAt ?? '', reasoning, turns };
  // `wait` carries its reason where the other endings carry their reasoning.
  if (ended.kind === 'wait') return { kind: 'wait', reasoning: typeof ended.call.args.reason === 'string' ? ended.call.args.reason.trim() : '', turns };
  return { kind: ended.kind, reasoning, turns };
}

/**
 * One turn of the run, then its calls kept with the results the planner
 * receives for them: the message judge of a later turn reads them (openspec
 * `message-judge`, "The judge reads what the planner read, the run so far and
 * the message").
 */
async function runTurn(run: PlanRun, rawCalls: readonly ToolCall[], turn: number): Promise<ExecuteOutcome> {
  run.turn = turn;
  run.turnJudged = new Map();
  const outcome = await executeTurn(run, rawCalls, turn);
  run.pastCalls.push(...rawCalls.map((call, i) => ({ turn, name: call.name, args: asRecord(call.args), result: outcome.results[i]?.output ?? 'done' })));
  return outcome;
}

/**
 * One turn of the loop (openspec `planner-answer-tools`, "Each call is judged
 * and executed on its own"): the `tool_calls` check per call, then the calls
 * in the fixed safe order — the checklist units, the ties (verified at once),
 * the team question, the reminder tools, the fetch action, the terminal call — each judged against
 * the live context and answered with its result; a refused call is answered
 * with the refusal and the turn goes on. One `validate_message` row per turn.
 */
async function executeTurn(run: PlanRun, rawCalls: readonly ToolCall[], turn: number): Promise<ExecuteOutcome> {
  if (run.profile.stepRunner === 'standalone') return executeStandaloneTurn(run, rawCalls, turn);
  const ctx = buildDecisionContext(run);
  const { accepted, faults } = parseTurnCalls(rawCalls, ctx);
  const results = new Map<number, string>();
  const toolCalls = toolCallsCheck(faults, rawCalls);
  // The check of the calls has finished: its row is stored before the step of any call of the turn is written.
  await recordToolCallsRow(run, turn, toolCalls);
  const checks: GateCheck[] = [toolCalls];
  run.calls = inExecutionOrder(accepted);
  run.turnResults = new Map();
  run.turnDetails = new Map();
  run.turnChanges = emptyChecklistChanges();
  run.turnHadTies = false;
  for (const f of faults) {
    results.set(f.index, `refused: ${f.reason}`);
    // A known tool with bad arguments still gets its step; an unknown tool has no step name.
    if (f.tool) recordRefusedStep(run, { name: f.tool, ...(f.calledAs ? { calledAs: f.calledAs } : {}), args: asRecord(f.call.args), index: f.index, turn }, f.reason);
  }
  if (run.state.ended) {
    const afterEnding = runNothingAfterEnding(calledName(run.state.ended.call)) ?? '';
    for (const call of run.calls) refuseCall(run, call, afterEnding);
  } else {
    await runRecordAnswers(run, ctx);
    await runChecklistUnits(run, ctx, checks);
    await runTies(run, ctx);
    await runAskTeam(run, ctx);
    await runReminderTools(run);
    runDocumentFetch(run, ctx);
    await runTerminals(run, ctx);
  }
  const nameOf = (id: string) => docName(run, id) ?? fileName(run, id);
  let refused = faults.length > 0;
  for (const call of run.calls) {
    const result = run.turnResults.get(call) ?? 'done';
    const isRefused = result.startsWith('refused: ');
    refused ||= isRefused;
    // A call the message judge refused passed every code rule: its entry is `message_judge`, below.
    if (!judgeRefused(run, call)) checks.push(check('business_rules', !isRefused, isRefused ? result.slice('refused: '.length) : null, { observed: describeCall(call, nameOf) }));
    results.set(call.index ?? -1, result);
  }
  checks.push(...judgeChecksOf(run));
  const ended = run.state.ended !== null;
  if (ended) checks.push(check('ending', true, null, { observed: run.state.ended!.call.name }));
  recordGateRow(run, turn, !refused, checks);
  return {
    results: rawCalls.map((c, i) => ({ ...(c.id !== undefined ? { id: c.id } : {}), name: c.name, output: results.get(i) ?? 'done' })),
    ended,
  };
}

/**
 * One step of a type whose tools each work alone (openspec
 * `annual-report-planner-tools`): standaloneStep.ts decides — the order, the
 * check of every call, the ending call that must be alone, the next step — and
 * the host below does the work with the same executors as `executeTurn`. The
 * trace steps are written at the end, so each carries the text the model got.
 * The drafting stamp is renewed, so a long run is not shown as stuck.
 */
async function executeStandaloneTurn(run: PlanRun, rawCalls: readonly ToolCall[], turn: number): Promise<ExecuteOutcome> {
  run.turnResults = new Map();
  run.turnDetails = new Map();
  run.turnChanges = emptyChecklistChanges();
  run.turnHadTies = false;
  run.heldSteps = new Map();
  const decides = new Map(run.profile.questions.map((q) => [q.key, q.decides]));
  // The `validate_message` row of the turn: written last, after the steps of the calls.
  let writeGateRow: (() => void) | null = null;
  try {
    const { faults, results } = await runStandaloneStep(rawCalls, standaloneHost(run), (key) => decides.get(key) ?? []);
    const toolCalls = toolCallsCheck(faults, rawCalls);
    // The steps of this turn are written from here on: the row of the check of the calls is stored first.
    await recordToolCallsRow(run, turn, toolCalls);
    for (const { call, refused, result } of results) {
      if (refused) refuseCall(run, call, result.slice('refused: '.length));
      const held = run.heldSteps.get(call);
      if (held) held.detail = { ...held.detail, result };
    }
    for (const f of faults) {
      // A known tool with bad arguments still gets its step; an unknown tool has no step name.
      if (f.tool) recordRefusedStep(run, { name: f.tool, ...(f.calledAs ? { calledAs: f.calledAs } : {}), args: asRecord(f.call.args), index: f.index, turn }, f.reason);
    }
    const nameOf = (id: string) => docName(run, id) ?? fileName(run, id);
    const outputs = new Map<number, string>([...faults.map((f) => [f.index, `refused: ${f.reason}`] as const), ...results.map((r) => [r.call.index ?? -1, r.result] as const)]);
    const ended = run.state.ended;
    const gateChecks: GateCheck[] = [
      toolCalls,
      ...results.filter((r) => !judgeRefused(run, r.call)).map((r) => check('business_rules', !r.refused, r.refused ? r.result.slice('refused: '.length) : null, { observed: describeCall(r.call, nameOf) })),
      ...judgeChecksOf(run),
      ...(ended ? [check('ending', true, null, { observed: calledName(ended.call) })] : []),
    ];
    const gateResult = faults.length === 0 && results.every((r) => !r.refused);
    writeGateRow = () => recordGateRow(run, turn, gateResult, gateChecks);
    if (!ended) await clients.markDraftingStarted(run.clientId);
    // The trace shows the calls in the order they were decided; a step that waited for this one (the website download) comes before them.
    const held = run.heldSteps;
    const decided = new Set(results.map((r) => r.call));
    const inOrder = [...[...held.values()].filter((s) => !decided.has(s.call)), ...results.flatMap((r) => held.get(r.call) ?? [])];
    run.heldSteps = new Map(inOrder.map((s) => [s.call, s]));
    return {
      results: rawCalls.map((c, i) => ({ ...(c.id !== undefined ? { id: c.id } : {}), name: c.name, output: outputs.get(i) ?? 'done' })),
      ended: ended !== null,
    };
  } finally {
    const held = run.heldSteps;
    run.heldSteps = null;
    for (const step of held.values()) writeStep(run, step.call, step.detail, step.target);
    writeGateRow?.();
    // One email for all the documents of the step the client says the office already holds.
    if (run.turnChanges.claimedAtCreation.length > 0) notifyClaimed(run, run.turnChanges.claimedAtCreation);
  }
}

/**
 * A run whose steps the caller writes itself, with no model call: the database
 * tests of the standalone step (tests/annualStepDb.test.ts). `verify` stands in
 * for the file check, which is a model call.
 */
export async function startRunWithoutModel(
  ctx: AgentContext,
  verify: typeof verifyBatch,
  judge: JudgeDeps | null = null,
): Promise<(calls: readonly ToolCall[]) => Promise<ExecuteOutcome>> {
  const run = await loadPlanningContext(ctx);
  run.verify = verify;
  run.judge = judge;
  let turn = 0;
  return (calls) => runTurn(run, calls, ++turn);
}

/** The database side of one standalone step: every accepted call through the executors both types share. */
function standaloneHost(run: PlanRun): StandaloneHost {
  const done = (call: ParsedToolCall): HostOutcome => {
    const result = run.turnResults.get(call) ?? 'done';
    return result.startsWith('refused: ') ? { refused: true, reason: result.slice('refused: '.length) } : { refused: false, result };
  };
  return {
    view: () => ({
      ctx: buildDecisionContext(run),
      lines: run.documents.map((d) => ({ id: d.id, name: d.name, status: d.status, typeKey: d.type_key, multiInstance: (d.type_key ? getCatalogType(d.type_key)?.multiInstance : undefined) ?? false })),
      files: run.files,
      state: judgeStateOf(run.state),
      live: liveGoalStateOf(run),
      trigger: run.ctx.hints?.trigger ?? null,
    }),
    run: async (call, action) => {
      run.calls = [call];
      switch (action.kind) {
        case 'record_answer': {
          const what = await applyRecordedAnswer(run, action.answer, call);
          return { refused: false, result: run.turnResults.get(call) ?? 'recorded', event: what === 'approved' ? { kind: 'summary_approved' } : { kind: 'answer_recorded', questionKey: action.answer.questionKey } };
        }
        case 'change_list': {
          const stale = listUnchangedSinceCheck(calledName(call), await changeListAlone(run, call, action.changes));
          return stale === null ? done(call) : { refused: true, reason: stale };
        }
        case 'ask_office':
          await applyAskTeam(run, action.question, call);
          return { refused: false, result: run.turnResults.get(call) ?? 'done', ...(run.state.asked ? { event: { kind: 'office_asked' as const } } : {}) };
        case 'reminder': {
          const refusal = await applyReminder(run, action.step, call);
          return refusal === null ? done(call) : { refused: true, reason: refusal };
        }
        case 'website_download':
          noteDocumentFetch(run, action.decision, call);
          return done(call);
        default:
          // An ending: the same executors, which end the run or answer with the refusal.
          await runTerminals(run, buildDecisionContext(run));
          return done(call);
      }
    },
    receive: async (received) => {
      const verdicts = await receiveTogether(run, received);
      return new Map(received.map(({ call }) => [call, verdicts.has(call) ? { ...done(call), ...(verdicts.get(call) === 'reopened' ? { event: { kind: 'file_rejected' as const } } : {}) } : done(call)]));
    },
  };
}

/**
 * One list call of a standalone step: the write, the list read again, and the
 * step. A document added with files gets its step with the files
 * (`receiveTogether`). False when the line changed between the check and the
 * write: nothing was written.
 */
async function changeListAlone(run: PlanRun, call: ParsedToolCall, decision: NormalizedChanges): Promise<boolean> {
  const own = emptyChecklistChanges();
  await applyResolutions(run, decision, own);
  await applyCompanies(run, decision, own);
  await applyAdditions(run, decision, own);
  await applyRetirements(run, decision, own);
  if (own.applied === 0) return false;
  run.state.changed = true;
  run.turnChanges.claimedAtCreation.push(...own.claimedAtCreation);
  own.claimedAtCreation = [];
  await settleChecklistChanges(run, own);
  await reloadSnapshot(run);
  const created = own.createdWithFiles[0];
  if (created) {
    created.call = call;
    run.turnChanges.createdWithFiles.push(created);
    if (created.fileIds.length === 0) recordAddInstanceSteps(run, own, { pairs: [], refused: [] });
  }
  return true;
}

/** The files of a standalone step as one group: one split, one batch of checks. Returns the verdict of each call that has one. */
async function receiveTogether(run: PlanRun, received: readonly ReceivedCall[]): Promise<Map<ParsedToolCall, TieVerdict['outcome']>> {
  run.calls = received.map((r) => r.call);
  const own = new Set(run.calls);
  const actions = received.flatMap((r) => (r.action.kind === 'receive' ? [r.action] : []));
  await collectAndVerify(
    run,
    {
      matched_files: actions.flatMap((a) => (a.file ? [a.file] : [])),
      collected_document_ids: [...new Set(actions.flatMap((a) => (a.outsideDocumentId ? [a.outsideDocumentId] : [])))],
    },
    { ...emptyChecklistChanges(), createdWithFiles: run.turnChanges.createdWithFiles.filter((c) => c.call !== undefined && own.has(c.call)) },
  );
  const verdicts = new Map<ParsedToolCall, TieVerdict['outcome']>();
  for (const call of run.calls) {
    const verdict = run.turnDetails.get(call)?.['verdict'];
    if (typeof verdict === 'string') verdicts.set(call, verdict as TieVerdict['outcome']);
  }
  return verdicts;
}

function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
}

/** True for a message call of the current turn that the message judge refused. */
function judgeRefused(run: PlanRun, call: ParsedToolCall): boolean {
  return run.turnJudged.get(call)?.outcome === 'refused';
}

/** The `message_judge` entries of the turn's `validate_message` row: one per message the judge read in this turn (openspec `code-gates`). */
function judgeChecksOf(run: PlanRun): GateCheck[] {
  return [...run.turnJudged].map(([call, judged]) => messageJudgeCheck(judged, calledName(call)));
}

/**
 * The message judge on one message of the run (openspec `message-judge`): after
 * every code check of the message passed, before it is scheduled. Null when no
 * judge ran (the mode of the agent type is "off"). The result is kept for the
 * turn's `validate_message` row; a refusal counts toward the limit of the run.
 */
async function judgeReply(run: PlanRun, call: ParsedToolCall, message: FollowUpMessage): Promise<JudgeDraftResult | null> {
  if (!run.judge) return null;
  const judged = await judgeDraft(
    {
      agentType: run.agentType,
      tool: calledName(call),
      turn: run.turn,
      refusalsInRun: run.state.judgeRefusals,
      plannerToken: plannerFenceToken(run.client.id, env.SECRET_ENC_KEY),
      clientName: run.client.name,
      plannerInput: run.plannerInput,
      calls: callsBeforeMessage(run.pastCalls, run.turn, run.turnResults, call),
      message: message.kind === 'freeform' ? message.body : message.renderedBody,
      log: { userId: run.client.user_id, agentInstanceId: run.client.agent_instance_id, clientId: run.clientId, planRunId: run.ctx.hints?.planRunId ?? null },
    },
    run.judge,
  );
  if (!judged) return null;
  run.turnJudged.set(call, judged);
  run.state.judgeRefusals = judged.refusalsInRun;
  return judged;
}

/** The `tool_calls` check of one turn: every call names an offered tool that applies now, with parameters in the form of the tool. */
function toolCallsCheck(faults: readonly { reason: string }[], rawCalls: readonly ToolCall[]): GateCheck {
  return check('tool_calls', faults.length === 0, faults.length > 0 ? faults.map((f) => f.reason).join(' · ').slice(0, 500) : null, { observed: describeCalls(rawCalls) });
}

/**
 * The `validate_tool_calls` row of one turn (openspec `code-gates`): the
 * check of the calls, written when it has finished and before the step of any
 * call of the turn, so the trace reads in time order. The caller waits for
 * the row to be stored: two steps written in the same instant can be stamped
 * in either order. `validate_message`, written at the end of the turn, lists
 * the same check with the others.
 */
function recordToolCallsRow(run: PlanRun, turn: number, toolCalls: GateCheck): Promise<void> {
  const result = toolCalls.passed === true;
  return recordAuditInOrder({
    actorType: 'system',
    action: 'validate_tool_calls',
    agentInstanceId: run.client.agent_instance_id,
    clientId: run.clientId,
    severity: result ? undefined : 'warning',
    detail: { clientName: run.client.name, turn, result, ...(toolCalls.note ? { reason: toolCalls.note } : {}), checks: [toolCalls] },
  });
}

/** The `validate_message` row of one turn (openspec `code-gates`): the turn, the overall result and the checks in order. */
function recordGateRow(run: PlanRun, turn: number, result: boolean, checks: GateCheck[]): void {
  recordAudit({
    actorType: 'system',
    action: 'validate_message',
    agentInstanceId: run.client.agent_instance_id,
    clientId: run.clientId,
    severity: result ? undefined : 'warning',
    detail: { clientName: run.client.name, turn, result, ...(run.state.ended ? { decision: run.state.ended.kind } : {}), checks },
  });
}

/** A call the rules refused: its step and its result say why; the turn goes on. */
function refuseCall(run: PlanRun, call: ParsedToolCall, reason: string): void {
  recordRefusedStep(run, call, reason);
}

function recordRefusedStep(run: PlanRun, call: ParsedToolCall, reason: string): void {
  const detail = refusedDetail(call, reason, (id) => docName(run, id) ?? fileName(run, id));
  recordToolStep(run, call, detail);
}

/**
 * The checklist calls of the turn, as units (decisionTools.ts `checklistUnits`):
 * each unit assembled and judged on its own (normalizeChanges) against the live
 * context, the accepted units merged and applied together in the fixed order
 * (resolutions, companies, additions, retirements, stated costs, vehicle
 * facts). A unit the rules refuse answers every call of it with the refusal
 * and changes nothing.
 */
async function runChecklistUnits(run: PlanRun, ctx: DecisionContext, checks: GateCheck[]): Promise<void> {
  if (!run.calls.some((c) => isChecklistTool(c.name))) return;
  const judged = judgeChecklistUnits(run.calls, ctx, { changesBefore: run.state.changed }, checks);
  for (const { call, reason } of judged.refused) refuseCall(run, call, reason);
  const merged = judged.merged;
  const changes = run.turnChanges;
  await applyResolutions(run, merged, changes);
  await applyCompanies(run, merged, changes);
  await applyAdditions(run, merged, changes);
  await applyRetirements(run, merged, changes);
  await applyStatedCosts(run, merged, changes);
  await applyVehicleDeclarations(run, merged, changes);
  await settleChecklistChanges(run, changes);
  if (changes.applied > 0) run.state.changed = true;
}

/**
 * The ties of the turn (openspec `planner-answer-tools`, "A file tie is
 * verified before the model continues"): the `tie_file` / `mark_collected`
 * calls and the rows this turn created with files, through the collect step
 * as one group (split, company check, collect-or-claim, links), then the
 * verification of the collected documents as one batch — processing stamp on,
 * drafting stamp back — and the verdict appended to each call's step and
 * result. The snapshot (documents, files, intake) is reloaded for the next turn.
 */
async function runTies(run: PlanRun, ctx: DecisionContext): Promise<void> {
  const tieCalls = run.calls.filter((c) => c.name === 'tie_file' || c.name === 'mark_collected');
  const createdWithFiles = run.turnChanges.createdWithFiles.some((c) => c.fileIds.length > 0);
  if (tieCalls.length === 0 && !createdWithFiles) return;
  await collectAndVerify(run, judgeTies(tieCalls, ctx), run.turnChanges);
}

/** The collect step and the checks of a group of files (`runTies`, and the files of a standalone step), with the verdict on each call's step and result. */
async function collectAndVerify(run: PlanRun, changes: Pick<NormalizedChanges, 'matched_files' | 'collected_document_ids'>, checklist: ChecklistChanges): Promise<void> {
  const { client, clientId } = run;
  run.deferSteps = true;
  run.pendingSteps = [];
  let outcome: CollectionOutcome;
  try {
    outcome = await collectFiles(run, changes, checklist);
  } finally {
    run.deferSteps = false;
  }
  const tied = outcome.newlyCollected.length > 0 || outcome.newlyClaimed.length > 0 || outcome.proposedPairs.length > 0;
  run.turnHadTies ||= tied;
  if (tied) run.state.tied = true;
  const targets = pickVerificationTargets(run, outcome);
  let results: VerificationResult[] = [];
  if (targets.length > 0) {
    logger.info('verifying the documents tied in this turn', { clientId, targets });
    results = await run.verify(client, run.ctx.instance, targets);
    // Back from "processing" to "drafting" for the model's next turn (openspec `turn-activity-states`).
    await clients.markDraftingStarted(clientId);
  }
  await reloadSnapshot(run);
  const verdictOf = (documentId: string | undefined): TieVerdict | null => {
    if (!documentId) return null;
    const result = results.find((r) => r.documentId === documentId);
    const doc = run.documents.find((d) => d.id === documentId);
    const record = (doc?.verification ?? null) as { reasons?: unknown; checks?: unknown } | null;
    const reasons = Array.isArray(record?.reasons) ? record!.reasons.filter((x): x is string => typeof x === 'string') : [];
    if (!result) {
      if (doc?.status === 'claimed' && outcome.newlyClaimed.includes(documentId)) return { outcome: 'claimed', reasons: [], facts: [] };
      // The same file the check already rejected: not checked again, the tie is answered with that rejection.
      if (doc?.status === 'pending' && outcome.alreadyRejected.includes(documentId)) return { outcome: 'reopened', reasons, facts: [] };
      return null;
    }
    const facts =
      result.outcome === 'approved' && Array.isArray(record?.checks)
        ? (record!.checks as { key?: unknown; observed?: unknown }[])
            .filter((c) => (c.key === 'as_of_date' || c.key === 'type_fields') && typeof c.observed === 'string' && c.observed !== '')
            .map((c) => (c.key === 'as_of_date' ? `as of ${c.observed as string}` : (c.observed as string)))
        : [];
    return { outcome: result.outcome, reasons, facts };
  };
  for (const step of run.pendingSteps) {
    const documentId = typeof step.detail.endedUnderId === 'string' ? step.detail.endedUnderId : typeof step.detail.documentId === 'string' ? step.detail.documentId : undefined;
    const verdict = verdictOf(documentId);
    // A standalone step names the next step itself (nextStep.ts), and a document it added by its id.
    const result = tieResultText(step.detail, verdict, run.heldSteps ? { outcome: toolResultText(step.call, step.detail), advice: false } : {});
    const detail = { ...step.detail, ...(verdict && verdict.outcome !== 'none' ? { verdict: verdict.outcome, ...(verdict.reasons.length > 0 ? { verdictReasons: verdict.reasons } : {}) } : {}), result };
    run.turnResults.set(step.call, result);
    run.turnDetails.set(step.call, detail);
    writeStep(run, step.call, detail, step.target);
  }
  run.pendingSteps = [];
}

/** The snapshot the next turn's rules and prompt read: documents, files and the intake state, after this turn's changes. */
async function reloadSnapshot(run: PlanRun): Promise<void> {
  const { client, clientId } = run;
  run.documents = await clientDocuments.listForClient(clientId);
  run.files = await clientFiles.listForClient(clientId);
  run.fileById = new Map(run.files.map((f) => [f.id, f]));
  run.intake = buildIntakeState(client, run.history, run.documents, run.files);
  run.answers = await loadAnswers(run.profile, clientId);
}

/** The client's stored answers, for a type that has intake questions. */
async function loadAnswers(profile: CollectorProfile, clientId: string): Promise<ClientAnswerRow[]> {
  return profile.questions.length > 0 ? clientAnswers.listForClient(clientId) : [];
}

/** The keys of the questions that are asked of this client and have no answer yet. */
function unansweredQuestions(run: Pick<PlanRun, 'profile' | 'answers' | 'client'>): string[] {
  const state = questionnaireStateOf(run);
  return state ? openQuestions(state.questions, state.answers).map((q) => q.key) : [];
}

/** The questionnaire as it stands in this run, for the checks and the prompt; null for a type without questions. */
function questionnaireStateOf(run: Pick<PlanRun, 'profile' | 'answers' | 'client'>): QuestionnaireState | null {
  if (run.profile.questions.length === 0) return null;
  return { questions: run.profile.questions, answers: givenAnswersOf(run.answers), approved: run.client.questionnaire_approved_at !== null };
}

/**
 * The `record_answer` calls of the turn (openspec `intake-questions`): each
 * judged on its own — a known question, a quote found in a message the model
 * was shown — then stored. They run before the checklist calls of the turn,
 * which rest on the answers.
 */
async function runRecordAnswers(run: PlanRun, ctx: DecisionContext): Promise<void> {
  const seen = new Set<string>();
  for (const call of run.calls.filter((c) => c.name === 'record_answer')) {
    const judged = judgeRecordAnswer(call, ctx, judgeStateOf(run.state), seen);
    if (!judged.ok) {
      refuseCall(run, call, judged.refusal);
      continue;
    }
    seen.add(judged.value.questionKey);
    await applyRecordedAnswer(run, judged.value, call);
  }
}

/**
 * Stores one accepted answer: the row, the audit entry (with the answer it
 * replaced) and the trace step. A correction takes back an earlier "something
 * is wrong" about the summary, so a new summary follows. An approval of the
 * summary in words opens the document stage, and the run goes on with it.
 */
async function applyRecordedAnswer(run: PlanRun, answer: RecordedAnswer, call: ParsedToolCall): Promise<'answer' | 'approved'> {
  const { client, clientId } = run;
  if (answer.questionKey === SUMMARY_KEY && answer.optionIds.includes('all_correct')) return approveInWords(run, answer, call);
  const { row, previousAnswer } = await clientAnswers.upsert({
    clientId,
    questionKey: answer.questionKey,
    answer: answer.answer,
    optionIds: answer.optionIds,
    freeText: answer.text,
    source: 'text',
    quote: answer.quote,
    messageId: answer.messageId,
  });
  run.answers = [...run.answers.filter((a) => a.question_key !== row.question_key), row];
  if (answer.questionKey !== SUMMARY_KEY && run.answers.some((a) => a.question_key === SUMMARY_KEY)) {
    await clientAnswers.remove(clientId, SUMMARY_KEY);
    run.answers = run.answers.filter((a) => a.question_key !== SUMMARY_KEY);
  }
  run.state.changed = true;
  recordAudit({
    actorType: 'agent',
    action: 'client.answer_recorded',
    agentInstanceId: client.agent_instance_id,
    clientId,
    detail: { questionKey: answer.questionKey, answer: answer.answer, optionIds: answer.optionIds, previousAnswer, messageId: answer.messageId },
  });
  recordToolStep(run, call, answerStep(call, answer, previousAnswer));
  run.turnResults.set(call, recordedAnswerText(answer.questionKey, previousAnswer !== null, unansweredQuestions(run)));
  publishClientUpdated(clientId);
  return 'answer';
}

const answerStep = (call: ParsedToolCall, answer: RecordedAnswer, previousAnswer: string | null): Record<string, unknown> => ({
  ...toolHeader(call),
  question_key: answer.questionKey,
  option_ids: answer.optionIds,
  answer: answer.answer,
  quote: answer.quote,
  messageId: answer.messageId,
  previousAnswer,
  applied: true,
});

/** The client approved the summary in words (openspec `questionnaire-conversation`): the same approval as a tap, then the run sees the settled list. */
async function approveInWords(run: PlanRun, answer: RecordedAnswer, call: ParsedToolCall): Promise<'approved'> {
  const approval = await approveQuestionnaire(run.client, run.profile);
  run.client = (await clients.getById(run.clientId)) ?? run.client;
  await reloadSnapshot(run);
  run.state.changed = true;
  recordToolStep(run, call, answerStep(call, answer, null));
  run.turnResults.set(call, summaryApprovedText((approval?.settled ?? []).map((d) => d.name)));
  return 'approved';
}

/** The `ask_team` call of the turn: once per run, before the message, never while a question is open (openspec `team-questions`). */
async function runAskTeam(run: PlanRun, ctx: DecisionContext): Promise<void> {
  for (const call of run.calls.filter((c) => c.name === 'ask_team')) {
    const judged = judgeAskTeam(call, ctx, judgeStateOf(run.state));
    if (!judged.ok) {
      refuseCall(run, call, judged.refusal);
      continue;
    }
    await applyAskTeam(run, judged.value, call);
  }
}

/**
 * The reminder calls of the turn (openspec `weekly-reminder`): each judged
 * against the reminder that waits at that moment and applied at once — the
 * future reminder on the client, the stop on the open question. Nothing is
 * scheduled here: the delivery of the run's message, or `wait`, reads them.
 */
async function runReminderTools(run: PlanRun): Promise<void> {
  for (const call of run.calls.filter((c) => isReminderTool(c.name))) {
    const judged = judgeReminderTool(call, buildDecisionContext(run), judgeStateOf(run.state));
    if (!judged.ok) {
      refuseCall(run, call, judged.refusal);
      continue;
    }
    const refusal = await applyReminder(run, judged.value, call);
    if (refusal !== null) refuseCall(run, call, refusal);
  }
}

/** Applies one accepted reminder call and records its step; returns the refusal when the question closed in the meantime. */
async function applyReminder(run: PlanRun, step: ReminderStep, call: ParsedToolCall): Promise<string | null> {
  if (step.kind === 'stop') {
    const closed = reminderStopQuestionStillOpen(await teamQuestions.setWeeklyStopped(run.clientId, step.reason));
    if (closed !== null) return closed;
  } else {
    await setFutureReminder(run, step.kind === 'create' ? step.next : null);
  }
  recordToolStep(run, call, reminderToolDetail(call, step, step.kind === 'create' ? localMinuteLabel(step.next.at, env.ACCOUNTANT_TIMEZONE) : null));
  publishClientUpdated(run.clientId);
  return null;
}

/** Stores or clears the client's future reminder, on the row and on this run's copy of it. */
async function setFutureReminder(run: PlanRun, next: FutureReminder | null): Promise<void> {
  await clients.setNextReminder(run.clientId, next);
  run.client.next_reminder_at = next?.at ?? null;
  run.client.next_reminder_reason = next?.reason ?? null;
}

/** The `document_fetch` call of the turn: judged now, applied with this run's message (or the goal completion). */
function runDocumentFetch(run: PlanRun, ctx: DecisionContext): void {
  for (const call of run.calls.filter((c) => c.name === 'document_fetch')) {
    const judged = judgeDocumentFetch(call, ctx, judgeStateOf(run.state));
    if (!judged.ok) {
      refuseCall(run, call, judged.refusal);
      continue;
    }
    noteDocumentFetch(run, judged.value, call);
  }
}

function noteDocumentFetch(run: PlanRun, decision: DocumentFetchDecision, call: ParsedToolCall): void {
  run.state.pendingFetch = { call, decision };
  run.turnResults.set(call, `noted: ${decision.action} on ${decision.provider} — applied together with this run's message`);
}

/**
 * The terminal calls of the turn, in order: the first accepted one ends the run
 * (a message scheduled, the goal completed, the client declined, the agent
 * waiting); every later call is refused. A message is judged by the window and template rules and
 * its send time; goal_complete by the live checklist;
 * client_declined by the run having done nothing else; wait by the run owing
 * the client no message.
 */
async function runTerminals(run: PlanRun, ctx: DecisionContext): Promise<void> {
  for (const call of run.calls.filter((c) => isTerminalTool(c.name))) {
    const state = judgeStateOf(run.state);
    if (call.name === 'send_whatsapp_text' || call.name === 'send_whatsapp_template') {
      const judged = judgeMessage(call, ctx, state);
      if (!judged.ok) {
        refuseCall(run, call, judged.refusal);
        continue;
      }
      // The message judge (openspec `message-judge`): a kept failure in blocking mode refuses the call like a code rule.
      const byJudge = await judgeReply(run, call, judged.value.message);
      if (byJudge?.outcome === 'refused') {
        refuseCall(run, call, byJudge.refusal ?? '');
        continue;
      }
      try {
        await scheduleReply(run, { ...judged.value, call });
      } catch (err) {
        refuseCall(run, call, messageOf(err));
      }
    } else if (call.name === 'ask_next_questionnaire_question') {
      await askNextQuestion(run, ctx, call);
    } else if (call.name === 'goal_complete') {
      await completeGoal(run, call);
    } else if (call.name === 'client_declined') {
      await declineRun(run, call);
    } else if (call.name === 'wait') {
      await waitRun(run, call);
    }
  }
}

/**
 * `ask_next_questionnaire_question` (openspec `annual-report-planner-tools`):
 * the model's short reply and, in the same message, what the questionnaire
 * needs next. Code picks and writes the question. Ends the run.
 */
async function askNextQuestion(run: PlanRun, ctx: DecisionContext, call: ParsedToolCall): Promise<void> {
  const judged = judgeAskNext(call, ctx, judgeStateOf(run.state));
  if (!judged.ok) {
    refuseCall(run, call, judged.refusal);
    return;
  }
  const { reply, reasoning } = judged.value;
  const sent = await scheduleQuestionnaireMessage(run.client, run.profile, {
    reply,
    replyByModel: true,
    reasoning,
    planTrigger: run.ctx.hints?.trigger ?? null,
    planRunId: run.ctx.hints?.planRunId ?? null,
  });
  const notDue = questionnaireMessageIsDue(calledName(call), Boolean(sent));
  if (!sent || notDue !== null) {
    refuseCall(run, call, notDue ?? '');
    return;
  }
  run.state.ended = { kind: 'message', call, messageId: sent.messageId, sendAt: 'asap' };
  recordToolStep(run, call, { ...toolHeader(call), reply_before_question: reply, question_key: sent.questionKey, reasoning, applied: true, reason: `asked ${sent.questionKey}`, result: `asked ${sent.questionKey}; the run ended` }, { type: 'email', id: sent.messageId });
}

/**
 * `client_declined` (openspec `client-decline`): the client refused the
 * collection in words — the whole run is this one call. Refused when the run
 * already tied a file, changed the checklist, asked the team or set a fetch
 * step; otherwise the decline routine answers, pauses and emails.
 */
async function declineRun(run: PlanRun, call: ParsedToolCall): Promise<void> {
  const judged = judgeDecline(call, judgeStateOf(run.state));
  if (!judged.ok) {
    refuseCall(run, call, judged.refusal);
    return;
  }
  run.state.ended = { kind: 'client_declined', call };
  recordToolStep(run, call, { ...toolHeader(call), reasoning: judged.value.reasoning, applied: true, reason: 'the client declined: the decline routine answers and pauses' });
  await handleClientDecline(run.ctx, 'planner');
}

/**
 * `wait` (openspec `wait-for-team-answer`): the agent ends the run with no
 * message and nothing scheduled, by its own decision and with its reason.
 * Nothing persists as a rule: the stamp on the client only tells the
 * workspace that this silence was chosen, and the next planner attempt clears
 * it. Every trigger cancels or settles the pending send before the planner
 * runs, so a job found here is a fault: the run fails rather than leave a
 * send behind a "waiting" client.
 */
async function waitRun(run: PlanRun, call: ParsedToolCall): Promise<void> {
  const judged = judgeWait(call, judgeStateOf(run.state), run.ctx.hints?.trigger ?? null);
  if (!judged.ok) {
    refuseCall(run, call, judged.refusal);
    return;
  }
  if (await scheduledJobs.getForClient(run.clientId)) {
    throw new Error(`waitRun: client ${run.clientId} has a scheduled send — a waiting run must leave nothing scheduled`); // not a check
  }
  run.state.ended = { kind: 'wait', call };
  const { reason } = judged.value;
  const fixedReminders = run.profile.followUps !== 'planner';
  // With fixed reminders the run leaves a scheduled reminder, or the waiting stamp while they are stopped (planAfterWait).
  if (!fixedReminders) await clients.markWaiting(run.clientId, reason);
  recordToolStep(run, call, waitDetail(call, { reason, fixedReminders }));
  publishClientUpdated(run.clientId);
}

/**
 * `ask_team` (openspec `team-questions`): store the question for the client's
 * team member, record the step, and email the addressee — before the holding
 * message to the client is scheduled, so a crash in between leaves a question
 * the team can see rather than a promise nobody received. The email is fire
 * and forget: a failed send leaves the question open and answerable in the
 * app. A client whose owner has no email at all (legacy rows) cannot ask: the
 * step records why and the cycle goes on with the message.
 */
async function applyAskTeam(run: PlanRun, ask: TeamQuestionDecision, call: ParsedToolCall): Promise<void> {
  const { client, clientId } = run;
  const to = teamQuestionAddressee(client, run.ctx.accountant);
  if (!to || !client.agent_instance_id) {
    recordToolStep(run, call, askTeamDetail(call, { questionId: null, toName: '', toEmail: '', toMatch: 'accountant', applied: false, reason: 'no addressee: the client has no owner with an email' }));
    logger.warn('ask_team skipped: no addressee', { clientId });
    return;
  }
  const row = await teamQuestions.insert({
    clientId,
    agentInstanceId: client.agent_instance_id,
    question: ask.question,
    reason: ask.reason,
    evidenceMessageId: ask.evidenceMessageId,
    toEmail: to.email,
    toName: to.name,
    toMatch: to.match,
  });
  run.teamQuestions = [row, ...run.teamQuestions];
  recordToolStep(run, call, askTeamDetail(call, { questionId: row.id, toName: to.name, toEmail: to.email, toMatch: to.match, applied: true }), {
    type: 'team_question',
    id: row.id,
  });
  run.state.asked = true;
  logger.info('team question asked', { clientId, questionId: row.id, to: to.email, match: to.match });
  publishClientUpdated(clientId);
  void sendTeamQuestionEmail(client, row).catch((err) => logger.error('team question email failed', err, { clientId, questionId: row.id }));
}

/** One code-only step row of this cycle (send_closing, …). Never written for a no-op. */
function recordPlannerStep(run: PlanRun, action: AuditAction, detail: Record<string, unknown>): void {
  recordAudit({
    actorType: 'system',
    action,
    agentInstanceId: run.client.agent_instance_id,
    clientId: run.clientId,
    detail: { clientName: run.client.name, ...detail },
  });
}

/**
 * One tool-call step (openspec `conversation-trace`): the row is named after
 * the tool, carries the call's parameters with names next to ids, the outcome
 * of the execution (`reason` = the short outcome line of the trace row) and
 * the result text the model is answered with (`result`, from the outcome
 * line unless the detail carries its own). Written once per call of the
 * turn, right after the call ran — or buffered while the turn's ties are
 * being verified, so their steps carry the verdict.
 */
function recordToolStep(run: PlanRun, call: ParsedToolCall, detail: Record<string, unknown>, target?: { type: string; id: string }): void {
  const result = typeof detail.result === 'string' && detail.result !== '' ? detail.result : toolResultText(call, detail);
  // What the step modal shows beside the facts of the step (openspec `conversation-trace`): the call as the model sent it,
  // and for a refusal the code check that wrote it (checkFailure.ts).
  const refusedBy = typeof detail.refusal === 'string' && detail.refusal !== '' ? checkOfRefusal(detail.refusal) : null;
  const full = { ...detail, result, args: sentParameters(call), ...(refusedBy ? { refusedBy } : {}) };
  run.turnResults.set(call, result);
  run.turnDetails.set(call, full);
  if (run.deferSteps) {
    run.pendingSteps.push({ call, detail: full, ...(target ? { target } : {}) });
    return;
  }
  writeStep(run, call, full, target);
}

function writeStep(run: PlanRun, call: ParsedToolCall, detail: Record<string, unknown>, target?: { type: string; id: string }): void {
  if (run.heldSteps) {
    run.heldSteps.set(call, { call, detail, ...(target ? { target } : {}) });
    return;
  }
  recordAudit({
    actorType: 'system',
    action: calledName(call),
    agentInstanceId: run.client.agent_instance_id,
    clientId: run.clientId,
    targetType: target?.type ?? null,
    targetId: target?.id ?? null,
    detail: { clientName: run.client.name, ...detail },
  });
}

/** The `conclude` step, written by code at the end of the run: how it ended, the reasoning of the terminal call, the turn count. */
function recordConclude(run: PlanRun, ending: RunEnding): void {
  recordAudit({
    actorType: 'system',
    action: 'conclude',
    agentInstanceId: run.client.agent_instance_id,
    clientId: run.clientId,
    severity: ending.kind === 'failed' ? 'warning' : undefined,
    detail: { clientName: run.client.name, ...concludeDetail(ending) },
  });
}

/** The name of a checklist row at call time (`documents` is reloaded by the apply steps). Unknown ids give undefined. */
function docName(run: PlanRun, id: string): string | undefined {
  return run.documents.find((d) => d.id === id)?.name;
}

function fileName(run: PlanRun, id: string): string | undefined {
  const f = run.files.find((x) => x.id === id);
  return f ? (f.label ?? f.filename) : undefined;
}

/**
 * Everything the cycle reads before the model is asked: the thread, the
 * checklist, the files, the lost files, the WhatsApp channel, the fetch
 * contexts and the intake state. Throws when no WhatsApp channel is usable.
 */
async function loadPlanningContext(ctx: AgentContext): Promise<PlanRun> {
  const { client } = ctx;
  const clientId = client.id;
  const now = new Date();
  const agentType = ctx.instance?.agent_type ?? DECLARATION_OF_CAPITAL;
  const profile = profileOrCapital(agentType);
  const taxYear = capitalClientTaxYear(client, now);
  const history = await messages.listForClient(clientId);
  const documents = await clientDocuments.listForClient(clientId);
  const files = await clientFiles.listForClient(clientId);
  const waState = await loadWaChannelOrThrow(client, now, agentType);
  const documentFetchContexts = await loadDocumentFetchContexts(client, documents, waState, lastInboundWhatsAppAt(history));
  const intake = buildIntakeState(client, history, documents, files);
  const questions = await teamQuestions.listForClient(clientId);
  return {
    ctx,
    client,
    clientId,
    now,
    agentType,
    profile,
    answers: await loadAnswers(profile, clientId),
    taxYear,
    history,
    documents,
    files,
    fileById: new Map(files.map((f) => [f.id, f])),
    waState,
    documentFetchContexts,
    intake,
    teamQuestions: questions,
    state: { ended: null, asked: false, tied: false, changed: false, pendingFetch: null, judgeRefusals: 0 },
    calls: [],
    turnResults: new Map(),
    turnDetails: new Map(),
    turnChanges: emptyChecklistChanges(),
    turnHadTies: false,
    deferSteps: false,
    pendingSteps: [],
    heldSteps: null,
    verify: verifyBatch,
    turn: 0,
    plannerInput: '',
    pastCalls: [],
    turnJudged: new Map(),
    judge: LIVE_JUDGE,
  };
}

/**
 * The agent is WhatsApp-only: with nothing sendable there is no possible
 * follow-up — fail loudly (drafting-failed marker + manual retry) instead of
 * asking the LLM for a message no channel can carry. Fix by assigning a
 * sender number, opting the client in, or approving a template (waAdmin).
 */
async function loadWaChannelOrThrow(client: ClientRow, now: Date, agentType: string): Promise<WaChannelState> {
  const waState = await getWaChannelState(client, now, agentType);
  if (!waState.allowed) {
    throw new Error(`planFollowUp: the WhatsApp channel is unavailable for client ${client.id}: ${waState.unavailableReason}`); // not a check
  }
  return waState;
}

/**
 * When the client last wrote on WhatsApp. The start_login readiness signal
 * must come from the phone-verified WhatsApp channel: email is
 * spoof-adjacent, and a forged "I'm ready" email must never be able to
 * trigger the real OTP email. (The OTP relay is WhatsApp-only anyway.)
 */
function lastInboundWhatsAppAt(history: readonly MessageRow[]): Date | null {
  const lastInboundWa = [...history].reverse().find((m) => m.direction === 'inbound' && m.channel === 'whatsapp');
  return lastInboundWa ? (lastInboundWa.sent_at ?? lastInboundWa.created_at) : null;
}

/**
 * Intake: what the validator lets the model resolve, and whether every row
 * is settled (the goal may complete then — openspec `declaration-completion`).
 */
function buildIntakeState(
  client: ClientRow,
  history: readonly MessageRow[],
  documents: readonly ClientDocumentRow[],
  files: readonly ClientFileRow[],
): IntakeDecisionState {
  // The model quotes from the sanitized transcript it reads (bidi/zero-width
  // chars stripped, fences defanged) — validate against that same view, or
  // legitimate quotes of messages with invisible characters would never match.
  const inboundTexts = new Map(
    history
      .filter((m) => m.direction === 'inbound')
      .map((m) => [m.id, `${sanitizeInline(m.subject ?? '', 300)}\n${sanitizeUntrusted(m.body, 10_000)}`] as const),
  );
  return {
    resolvable: documents
      .filter((d) => d.status === 'unresolved' || d.status === 'not_required')
      .map((d) => ({
        id: d.id,
        status: d.status as 'unresolved' | 'not_required',
        typeKey: d.type_key,
        multiInstance: (d.type_key ? getCatalogType(d.type_key)?.multiInstance : undefined) ?? false,
      })),
    // Already-resolved catalog rows: anchors for added_instances (ladder
    // escalations, late discoveries) and targets for retired_documents.
    typedRows: documents
      .filter((d) => d.type_key !== null && d.status !== 'unresolved' && d.status !== 'not_required')
      .map((d) => ({
        id: d.id,
        name: d.name,
        status: d.status,
        typeKey: d.type_key,
        multiInstance: getCatalogType(d.type_key as string)?.multiInstance ?? false,
        paperKey: d.paper_key,
      })),
    inboundTexts,
    withheldMessageIds: new Set(history.filter((m) => m.direction === 'inbound' && m.blocked != null).map((m) => m.id)),
    // The approved property papers the planner may cite instead of a quote
    // (openspec `real-estate-goal-driven-clarification`).
    approvedPropertyFiles: approvedPropertyFilesOf(documents),
    // Reports of a known institution in the client's or spouse's name that may
    // create their own item without a quote (openspec `unlisted-files`).
    selfEvidentFiles: selfEvidentFilesOf(files, { clientName: client.name, spouse: readSpouse(client.agent_fields) }),
    allSettled: isListSettled(documents),
  };
}

/**
 * The planner run: builds the prompt from the snapshot, runs the tool loop
 * (decide; executeTurn judges and executes every turn), and bills the tokens
 * to the owning accountant right away, so they count even if the run fails
 * afterwards. Legacy CLI clients have no owner.
 */
async function askPlanner(run: PlanRun): Promise<DecideResult> {
  const { client, clientId } = run;
  const { systemInstruction, contents, inputBlocks } = await buildPlannerPrompt(run);
  run.plannerInput = contents;
  const result = await decide(systemInstruction, contents, buildDecisionContext(run), (calls, turn) => runTurn(run, calls, turn), {
    inputBlocks,
    log: {
      userId: client.user_id,
      agentInstanceId: client.agent_instance_id,
      clientId,
      purpose: 'planner',
      planRunId: run.ctx.hints?.planRunId ?? null,
    },
  });
  if (client.user_id) {
    await llmUsage.add(client.user_id, client.agent_instance_id, result.model, result.usage);
  }
  return result;
}

/** The system prompt and the fenced data of this cycle (buildPrompt), with the prompt-only context: fetch states, verification results, lost files. */
async function buildPlannerPrompt(run: PlanRun): Promise<Prompt> {
  const { ctx, client, clientId, history, documents, files, now, waState, taxYear, intake } = run;
  // Files the client sent that never arrived (openspec `inbound-files`): the
  // model must ask for them again, not read the caption as the document.
  const lostFiles = lostFilesByMessage(
    await auditEvents.listForClientAction(clientId, 'file.ingest_failed'),
    files.map((f) => f.provider_attachment_id),
  );
  const prompt = buildPrompt(
    client,
    ctx.accountant,
    history,
    documents,
    files,
    now,
    waState,
    documentFetchPromptInputs(run),
    taxYear,
    {
      unresolvedCount: intake.resolvable.filter((r) => r.status === 'unresolved').length,
      allSettled: intake.allSettled,
      ...(run.profile.questions.length > 0 ? { unansweredQuestions: unansweredQuestions(run).length, summaryOpen: run.client.questionnaire_approved_at === null } : {}),
    },
    verificationResultsForPrompt(run),
    // A run after a fetch-delivery batch (openspec `verification-reply`): the section renders even for an empty batch.
    run.ctx.hints?.afterVerification === true,
    (await clientIdNumber(client, 'israel_tax_authority')) !== null,
    lostFiles,
    intake.selfEvidentFiles ?? new Map(),
    run.teamQuestions,
    // The fetch sites a company answer would unlock for each row that names
    // no company (openspec `item-company-clarification`).
    await sitesForUnnamedRows(client, documents, waState),
    { profile: run.profile, questionnaire: questionnaireForPrompt(run) },
  );
  return prompt;
}

/** The questionnaire as the prompt shows it (openspec `intake-questions`): the state, and which question was asked last. */
function questionnaireForPrompt(run: Pick<PlanRun, 'profile' | 'answers' | 'client' | 'history' | 'taxYear'>): QuestionnairePromptInput | undefined {
  const state = questionnaireStateOf(run);
  if (!state) return undefined;
  const askedLast = run.history.filter((m) => m.direction === 'outbound' && m.question_key !== null).at(-1)?.question_key ?? null;
  return { state, askedLast, taxYear: run.taxYear };
}

/** The document-fetch section of the prompt: per website, its state and the actions the model may pick. */
function documentFetchPromptInputs(run: PlanRun) {
  return run.documentFetchContexts.map((c) => {
    const spec = getProviderSpec(c.provider);
    return {
      provider: c.provider,
      siteNameHe: spec.siteNameHe,
      otpChannel: spec.otpChannel,
      state: c.state,
      available: c.available,
      allowedActions: allowedDocumentFetchActions(c.state, c.available, c.clientOnWhatsapp),
      documentTypes: c.documentTypes.map((d) => ({
        key: d.key,
        descriptionHe: d.descriptionHe,
        pending: d.pendingDocumentId !== null,
        pendingDocuments: d.pendingDocuments,
        collected: d.collected,
      })),
      takesAllDocuments: spec.takesAllDocuments === true,
    };
  });
}

/**
 * The verification results the client has not heard yet (openspec
 * `verification-reply`): every result that finished after the agent's last
 * delivered message, whichever run made it — a file the planner tied in an
 * earlier run, or a file a website download delivered. The reasons live on
 * the rows. A tie of THIS run is answered with its verdict directly; the
 * section is built once, at the start of the run.
 */
function verificationResultsForPrompt(run: PlanRun): VerificationResultPromptInput[] {
  return promptResultsAwaitingDelivery(run.documents, run.files, run.history, run.ctx.hints?.verificationResults ?? []);
}

/** What the validate_message gate is allowed to accept in this cycle. */
function buildDecisionContext(run: PlanRun): DecisionContext {
  const questionnaire = questionnaireStateOf(run);
  return {
    windowOpen: run.waState.windowOpen,
    templates: run.waState.templates,
    hiddenTemplates: run.waState.hiddenTemplates,
    documentFetch: run.documentFetchContexts.map((c) => ({
      provider: c.provider,
      state: c.state,
      available: c.available,
      clientOnWhatsapp: c.clientOnWhatsapp,
      documentKeys: pendingKeys(c),
    })),
    intake: run.intake,
    tools: run.profile.tools,
    maxSteps: run.profile.maxSteps,
    ...(questionnaire ? { questionnaire } : {}),
    openTeamQuestion: openTeamQuestionOf(run.teamQuestions),
    // The token of this client's prompt: an outgoing text that repeats it is refused (openspec `planner-prompt-caching`).
    fenceToken: plannerFenceToken(run.client.id, env.SECRET_ENC_KEY),
    // Fixed reminders (openspec `weekly-reminder`): code picks the send time, and the reminder tools are judged against the reminder that waits now.
    ...(run.profile.followUps === 'planner' ? {} : { fixedReminders: fixedReminderRules(run.client) }),
  };
}

function fixedReminderRules(client: ClientRow): FixedReminderRules {
  const now = new Date();
  return { now, timeZone: env.ACCOUNTANT_TIMEZONE, dueDate: clientDueDate(client), next: waitingReminder(client, now) };
}

/** The client's question still waiting for the team, as the gate reads it (openspec `team-questions`). */
function openTeamQuestionOf(questions: readonly TeamQuestionRow[]): DecisionContext['openTeamQuestion'] {
  const open = questions.find((q) => q.closed_at === null);
  return open ? { id: open.id, question: open.question, askedAt: open.asked_at } : null;
}

/**
 * set_required steps — intake resolutions (capital declaration): already
 * validated against the resolvable rows and the evidence quotes
 * (decisionSchema); the DB guards re-check the statuses. The planner gives no
 * injection verdict — that is the dedicated screens' job, before it runs.
 */
async function applyResolutions(run: PlanRun, decision: NormalizedChanges, changes: ChecklistChanges): Promise<void> {
  const { client, clientId } = run;
  for (const resolution of decision.resolutions) {
    // The call this resolution came from (one set_required per document, by the gate).
    const call = run.calls.find((c) => c.name === 'set_required' && c.args.document_id === resolution.documentId);
    const step = (applied: boolean, createdNames: string[], createdIds: string[] = []) => {
      if (!call) return;
      recordToolStep(run, call, resolveDocumentDetail(call, (id) => docName(run, id), { applied, evidence: resolution.evidence, createdNames, createdIds }), {
        type: 'client_document',
        id: resolution.documentId,
      });
    };
    if (resolution.resolution === 'not_required') {
      const row = await clientDocuments.resolveNotRequired(resolution.documentId, clientId, resolution.evidence);
      if (!row) {
        step(false, []);
        continue;
      }
      changes.applied += 1;
      recordAudit({
        actorType: 'agent',
        action: 'document.resolved',
        agentInstanceId: client.agent_instance_id,
        clientId,
        targetType: 'client_document',
        targetId: row.id,
        detail: {
          clientName: client.name,
          name: row.name,
          typeKey: row.type_key,
          resolution: 'not_required',
          evidence: resolution.evidence,
        },
      });
      step(true, []);
    } else {
      const rows = await clientDocuments.resolveRequired(resolution.documentId, clientId, resolution.instances, resolution.evidence);
      if (!rows) {
        step(false, []);
        continue;
      }
      changes.applied += 1;
      rows.forEach((row, i) =>
        changes.createdWithFiles.push({ row, fileIds: resolution.instances[i]?.fileIds ?? [], anchorId: resolution.documentId, instanceName: resolution.instances[i]?.name ?? row.name }),
      );
      rows.forEach((row, i) => {
        const cost = resolution.instances[i]?.statedCost;
        if (cost) changes.createdStated.push({ row, cost });
        const vehicle = resolution.instances[i]?.statedVehicle;
        if (vehicle) changes.createdStatedVehicles.push({ row, statement: vehicle });
      });
      changes.claimedAtCreation.push(...rows.filter((r) => r.status === 'claimed').map((r) => r.name));
      recordAudit({
        actorType: 'agent',
        action: 'document.resolved',
        agentInstanceId: client.agent_instance_id,
        clientId,
        targetType: 'client_document',
        targetId: resolution.documentId,
        detail: {
          clientName: client.name,
          typeKey: rows[0]?.type_key ?? null,
          resolution: 'required',
          instances: rows.map((r) => r.name),
          evidence: resolution.evidence,
        },
      });
      step(true, rows.map((r) => r.name), rows.map((r) => r.id));
    }
  }
}

/**
 * `set_company` (openspec `item-company-clarification`): a pending row that
 * named no company takes the company the client named — the gate built the
 * new name; this writes it, records the step and the audit event, and reloads
 * the list so a sibling added in the same answer sits next to the renamed
 * head. Runs before apply_additions for that reason.
 */
async function applyCompanies(run: PlanRun, decision: NormalizedChanges, changes: ChecklistChanges): Promise<void> {
  const { client, clientId } = run;
  if (decision.setCompanies.length === 0) return;
  for (const setting of decision.setCompanies) {
    const call = run.calls.find((c) => c.name === 'set_company' && c.args.document_id === setting.documentId);
    const step = (applied: boolean) => {
      if (!call) return;
      recordToolStep(run, call, setCompanyDetail(call, { applied, ...setting }), { type: 'client_document', id: setting.documentId });
    };
    const row = await clientDocuments.setCompanyName(setting.documentId, clientId, setting.newName);
    if (!row) {
      step(false);
      continue;
    }
    changes.applied += 1;
    recordAudit({
      actorType: 'agent',
      action: 'document.company_set',
      agentInstanceId: client.agent_instance_id,
      clientId,
      targetType: 'client_document',
      targetId: row.id,
      detail: {
        clientName: client.name,
        oldName: setting.oldName,
        name: row.name,
        typeKey: row.type_key,
        company: setting.companyText,
        companyKey: setting.companyKey ?? 'not in table',
        evidence: setting.evidence,
      },
    });
    step(true);
    logger.info('item company set', { clientId, documentId: row.id, name: row.name, companyKey: setting.companyKey });
  }
  run.documents = await clientDocuments.listForClient(clientId);
  publishClientUpdated(clientId);
}

/**
 * Instance additions after resolution (capital declaration): the
 * requirements-ladder escalation and late discoveries. The `add_instance`
 * step of each call is written by collectFiles, once code has decided which
 * of the files the call named the new row may take.
 */
async function applyAdditions(run: PlanRun, decision: NormalizedChanges, changes: ChecklistChanges): Promise<void> {
  const { client, clientId } = run;
  for (const addition of decision.addedInstances) {
    const rows = await clientDocuments.addInstances(addition.anchorDocumentId, clientId, addition.instances, addition.evidence);
    if (!rows || rows.length === 0) continue;
    changes.applied += 1;
    rows.forEach((row, i) =>
      changes.createdWithFiles.push({ row, fileIds: addition.instances[i]?.fileIds ?? [], anchorId: addition.anchorDocumentId, instanceName: addition.instances[i]?.name ?? row.name }),
    );
    rows.forEach((row, i) => {
      const cost = addition.instances[i]?.statedCost;
      if (cost) changes.createdStated.push({ row, cost });
      const vehicle = addition.instances[i]?.statedVehicle;
      if (vehicle) changes.createdStatedVehicles.push({ row, statement: vehicle });
    });
    changes.claimedAtCreation.push(...rows.filter((r) => r.status === 'claimed').map((r) => r.name));
    recordAudit({
      actorType: 'agent',
      action: 'document.instances_added',
      agentInstanceId: client.agent_instance_id,
      clientId,
      targetType: 'client_document',
      targetId: addition.anchorDocumentId,
      detail: {
        clientName: client.name,
        typeKey: rows[0]?.type_key ?? null,
        instances: rows.map((r) => r.name),
        evidence: addition.evidence,
      },
    });
  }
}

/**
 * apply_retirements — document retirements (capital declaration): the ladder
 * replaced these rows with different documents (evidence-backed;
 * collected/approved rows are valid targets per the office's unit rule).
 */
async function applyRetirements(run: PlanRun, decision: NormalizedChanges, changes: ChecklistChanges): Promise<void> {
  const { client, clientId } = run;
  // What replaced each row (openspec `retired-by-declaration-tab`): the rows
  // this answer created (apply_additions ran first) and the existing rows it
  // stated a cost or vehicle facts on. The rule reads them by type and paper.
  const createdRows = changes.createdWithFiles.map((c) => c.row);
  const statedIds = new Set([...decision.statedCosts, ...decision.statedVehicles].map((s) => s.documentId));
  const statedRows = run.documents.filter((d) => statedIds.has(d.id));
  for (const retirement of decision.retired) {
    const call = run.calls.find((c) => c.name === 'retire_document' && c.args.document_id === retirement.documentId);
    const target = run.documents.find((d) => d.id === retirement.documentId);
    const replacedBy = replacementOfRetirement({ type_key: target?.type_key ?? null }, createdRows, statedRows);
    const step = (applied: boolean) => {
      if (!call) return;
      recordToolStep(run, call, retireDocumentDetail(call, (id) => docName(run, id), { applied, evidence: retirement.evidence, replacedBy }), {
        type: 'client_document',
        id: retirement.documentId,
      });
    };
    const row = await clientDocuments.retire(retirement.documentId, clientId, retirement.evidence, replacedBy);
    if (!row) {
      step(false);
      continue;
    }
    changes.applied += 1;
    recordAudit({
      actorType: 'agent',
      action: 'document.retired',
      agentInstanceId: client.agent_instance_id,
      clientId,
      targetType: 'client_document',
      targetId: row.id,
      detail: {
        clientName: client.name,
        name: row.name,
        typeKey: row.type_key,
        replacedBy,
        evidence: retirement.evidence,
      },
    });
    step(true);
  }
}

/**
 * apply_stated_costs — a cost declaration closed by the client's own chat
 * message (openspec `chat-stated-cost`): the costs the planner stated on
 * existing pending items, and on the instances this cycle just created. The
 * gate checked the paper, the quote and the amount; here the row is settled
 * ('stated', no file) with the statement as its evidence. Never a collecting
 * answer: nothing is verified afterwards.
 */
async function applyStatedCosts(run: PlanRun, decision: NormalizedChanges, changes: ChecklistChanges): Promise<void> {
  const { client, clientId } = run;
  // Each target with the state_cost call it came from: by document id for an
  // existing item, by the instance name for a row this cycle created.
  const targets: { documentId: string; cost: StatedCost; call: ParsedToolCall | undefined }[] = [
    ...decision.statedCosts.map((c) => ({
      documentId: c.documentId,
      cost: c,
      call: run.calls.find((x) => x.name === 'state_cost' && x.args.document_id === c.documentId),
    })),
    ...changes.createdStated.map((c) => ({
      documentId: c.row.id,
      cost: c.cost,
      call: run.calls.find((x) => x.name === 'state_cost' && x.args.instance_name === instanceNameOf(changes, c.row.id)),
    })),
  ];
  // Rows created this cycle are not in run.documents yet: name them from the created rows.
  const createdNames = new Map(changes.createdStated.map((c) => [c.row.id, c.row.name]));
  for (const { documentId, cost: target, call } of targets) {
    const evidence = {
      source: 'chat' as const,
      message_id: target.evidence.message_id,
      quote: target.evidence.quote,
      amount: target.amount,
      currency: target.currency,
    };
    const row = await clientDocuments.markStated(documentId, clientId, evidence);
    const step = (ok: boolean) => {
      if (!call) return;
      recordToolStep(run, call, stateCostDetail(call, (id) => docName(run, id) ?? createdNames.get(id), { documentId, applied: ok }), {
        type: 'client_document',
        id: documentId,
      });
    };
    if (!row) {
      step(false);
      continue;
    }
    changes.applied += 1;
    recordAudit({
      actorType: 'agent',
      action: 'document.stated',
      agentInstanceId: client.agent_instance_id,
      clientId,
      targetType: 'client_document',
      targetId: row.id,
      detail: {
        clientName: client.name,
        name: row.name,
        typeKey: row.type_key,
        paperKey: row.paper_key,
        amount: target.amount,
        currency: target.currency,
        evidence: target.evidence,
      },
    });
    step(true);
  }
}

/** The instance name the add_instance call gave a row this cycle created; undefined for any other row. */
function instanceNameOf(changes: ChecklistChanges, rowId: string): string | undefined {
  return changes.createdWithFiles.find((c) => c.row.id === rowId)?.instanceName;
}

/**
 * apply_vehicle_declarations — the client's statement about a vehicle (openspec
 * `vehicle-declaration`): the facts the planner stated on existing vehicle
 * declaration items (pending, or already stated when a later message adds
 * facts) and on the instances this cycle just created. The gate checked the
 * paper, the quote and the facts; here the statement is merged into the row's
 * evidence (newer facts win) and the row is settled ('stated', no file).
 */
async function applyVehicleDeclarations(run: PlanRun, decision: NormalizedChanges, changes: ChecklistChanges): Promise<void> {
  const { client, clientId } = run;
  const targets: { documentId: string; statement: StatedVehicle; previous: ClientDocumentRow | null; call: ParsedToolCall | undefined }[] = [
    ...decision.statedVehicles.map((v) => ({
      documentId: v.documentId,
      statement: { facts: v.facts, evidence: v.evidence },
      previous: run.documents.find((d) => d.id === v.documentId) ?? null,
      call: run.calls.find((x) => x.name === 'state_vehicle' && x.args.document_id === v.documentId),
    })),
    ...changes.createdStatedVehicles.map((c) => ({
      documentId: c.row.id,
      statement: c.statement,
      previous: null,
      call: run.calls.find((x) => x.name === 'state_vehicle' && x.args.instance_name === instanceNameOf(changes, c.row.id)),
    })),
  ];
  const createdNames = new Map(changes.createdStatedVehicles.map((c) => [c.row.id, c.row.name]));
  for (const target of targets) {
    const evidence = mergeVehicleEvidence(
      target.previous ? vehicleEvidenceOf(target.previous.resolution_evidence, target.previous.paper_key) : null,
      { message_id: target.statement.evidence.message_id, quote: target.statement.evidence.quote },
      target.statement.facts,
    );
    const row = await clientDocuments.markStatedVehicle(target.documentId, clientId, evidence);
    const step = (ok: boolean) => {
      if (!target.call) return;
      recordToolStep(
        run,
        target.call,
        stateVehicleDetail(target.call, (id) => docName(run, id) ?? createdNames.get(id), {
          documentId: target.documentId,
          applied: ok,
          factsLine: vehicleFactsLine(target.statement.facts),
          statementCount: evidence.statements.length,
        }),
        { type: 'client_document', id: target.documentId },
      );
    };
    if (!row) {
      step(false);
      continue;
    }
    changes.applied += 1;
    recordAudit({
      actorType: 'agent',
      action: 'document.stated',
      agentInstanceId: client.agent_instance_id,
      clientId,
      targetType: 'client_document',
      targetId: row.id,
      detail: {
        clientName: client.name,
        name: row.name,
        typeKey: row.type_key,
        paperKey: row.paper_key,
        facts: evidence.facts,
        stated: target.statement.facts,
        evidence: target.statement.evidence,
      },
    });
    step(true);
  }
}

/**
 * After the checklist changed: the documents are reloaded, and the
 * accountant hears about rows born 'claimed' — the same touchpoint as
 * claim-marks.
 */
async function settleChecklistChanges(run: PlanRun, changes: ChecklistChanges): Promise<void> {
  const { clientId } = run;
  if (changes.applied > 0) {
    run.documents = await clientDocuments.listForClient(clientId);
    publishClientUpdated(clientId);
    logger.info('intake changes applied', { clientId, count: changes.applied });
  }
  if (changes.claimedAtCreation.length > 0) notifyClaimed(run, changes.claimedAtCreation);
}

/** Tells the accountant about documents the client says the office already holds. Fire-and-forget. */
function notifyClaimed(run: PlanRun, names: string[]): void {
  sendClaimedDocumentsEmail(run.client, names).catch((err) => logger.error('claimed-documents notification failed', err, { clientId: run.clientId }));
}

/**
 * tie_file / mark_collected steps — evidence-gated status updates: the planner proposes,
 * the file evidence decides. 'collected' requires a real file — either the
 * isolated analyzer matched it to the document (tier A), or the planner
 * explicitly paired it with a verified legible non-quarantined file (tier B).
 * A no-file claim ("delivered by fax / in person") lands as 'claimed' and
 * waits for the accountant's confirmation, so conversation text alone can
 * never complete the goal. Unknown ids are ignored throughout.
 *
 * In order: the company/employer split of the tied items, the collect-or-claim
 * decision, the status writes, the file links, the step row.
 */
async function collectFiles(run: PlanRun, decision: Pick<NormalizedChanges, 'matched_files' | 'collected_document_ids'>, changes: ChecklistChanges): Promise<CollectionOutcome> {
  const { clientId, fileById } = run;
  const pendingIds = new Set(run.documents.filter((d) => d.status === 'pending').map((d) => d.id));
  const pendingBefore: ReadonlySet<string> = new Set(pendingIds);
  const documentIds = new Set(run.documents.map((d) => d.id));
  // A split parent (058) is never paired: its children are, each on its own.
  // The company check (institutions.ts) then refuses a pair between two
  // different companies, and a pair with a file of an unidentified company
  // unless the client's own words back it; an item that names no company is
  // paired on the type agreement alone.
  const companyChecked = filterPairsByCompany(applicableFilePairs(decision.matched_files, fileById, documentIds), fileById, run.documents);
  const { splitPairs, splitDetail, pairs: splitAllowedPairs } = await splitItemsByCompany(run, companyChecked.allowed);
  const splitTouched = new Set([...splitDetail.renamed.map((r) => r.documentId), ...splitDetail.created.map((c) => c.documentId)]);
  for (const c of splitDetail.created) pendingIds.add(c.documentId); // born pending, after the snapshot above
  // Files the model named for rows it created in this cycle: code decides which
  // of them a new row may take; an accepted file makes the row collectable now.
  const newRowFiles = assignFilesToNewRows(changes.createdWithFiles, fileById);
  const proposedPairs: { file_id: string; document_id: string }[] = [...splitAllowedPairs, ...splitPairs, ...newRowFiles.pairs];
  const refusedTies = [...companyChecked.refused, ...newRowFiles.refused];
  if (refusedTies.length > 0) logger.warn('file-to-document ties refused', { clientId, refusedTies });
  const modelCollected = new Set(decision.collected_document_ids);
  const proposedCollected = [
    ...new Set([
      ...decision.collected_document_ids,
      ...newRowFiles.pairs.map((p) => p.document_id),
      // A row the split created is collected when its source item was.
      ...splitDetail.created.filter((c) => modelCollected.has(c.fromDocumentId)).map((c) => c.documentId),
    ]),
  ];
  const { newlyCollected, newlyClaimed, alreadyRejected } = decideCollectOrClaim({
    markedIds: proposedCollected,
    pendingIds,
    pairs: proposedPairs,
    refusedTies,
    files: run.files,
    fileById,
    rejectedFileByDocument: rejectedFilesOf(run.documents),
  });
  await markCollected(run, newlyCollected);
  await markClaimed(run, newlyClaimed);
  await linkFilesToDocuments(run, proposedPairs);
  const outcome: CollectionOutcome = { newlyCollected, newlyClaimed, alreadyRejected, proposedCollected, proposedPairs, refusedTies, splitDetail, splitTouched };
  recordAddInstanceSteps(run, changes, newRowFiles);
  recordCollectionSteps(run, outcome, { pendingIds: pendingBefore, documentIds });
  return outcome;
}

/**
 * The `add_instance` step of every call of this answer, written once code
 * decided which of the files the call named the new row may take
 * (assignFilesToNewRows): the row it created, its status, the accepted and
 * the refused files. A call whose row was not created still gets its step.
 */
function recordAddInstanceSteps(run: PlanRun, changes: ChecklistChanges, newRowFiles: ReturnType<typeof assignFilesToNewRows>): void {
  const used = new Set<string>();
  for (const call of run.calls) {
    if (call.name !== 'add_instance') continue;
    const created = changes.createdWithFiles.find(
      (c) => !used.has(c.row.id) && (c.call ? c.call === call : c.anchorId === anchorIdOf(call) && c.instanceName === call.args.name),
    );
    if (created) used.add(created.row.id);
    recordToolStep(
      run,
      call,
      addInstanceDetail(call, (id) => docName(run, id), (id) => fileName(run, id), {
        row: created ? { id: created.row.id, name: created.row.name, status: created.row.status } : null,
        // The call's own quote / cited file: the validated evidence lives on the row's audit event.
        evidence: null,
        acceptedFileIds: created ? newRowFiles.pairs.filter((p) => p.document_id === created.row.id).map((p) => p.file_id) : [],
        refused: created ? newRowFiles.refused.filter((r) => r.document_id === created.row.id) : [],
      }),
      created ? { type: 'client_document', id: created.row.id } : undefined,
    );
  }
}

/** The `tie_file` and `mark_collected` steps of this answer, in call order, each with the outcome the collect step gave it. */
function recordCollectionSteps(run: PlanRun, o: CollectionOutcome, before: { pendingIds: ReadonlySet<string>; documentIds: ReadonlySet<string> }): void {
  const steps = attributeCollectionOutcome(run.calls, o, {
    pendingIds: before.pendingIds,
    documentIds: before.documentIds,
    fileById: run.fileById,
    docName: (id) => docName(run, id),
    fileName: (id) => fileName(run, id),
  });
  for (const step of steps) recordToolStep(run, step.call, step.detail, step.target);
}

/**
 * Per-company split (openspec `unlisted-files`): an item that names no
 * company ("ביטוח מנהלים ניב") takes the name of the first company whose
 * file is tied to it, and every further company gets its own sibling row —
 * code over this cycle's allowed pairs (planCompanySplit, pure), before the
 * collect decision, so each resulting row is collected and verified on its
 * own file. Returns the pairs re-pointed at the rows that now hold them.
 */
async function splitItemsByCompany(
  run: PlanRun,
  allowedPairs: ReturnType<typeof filterPairsByCompany>['allowed'],
): Promise<{ pairs: ReturnType<typeof filterPairsByCompany>['allowed']; splitPairs: { file_id: string; document_id: string }[]; splitDetail: CompanySplitDetail }> {
  const { client, clientId, fileById } = run;
  const split = planCompanySplit(allowedPairs, fileById, run.documents);
  const splitPairs: { file_id: string; document_id: string }[] = [];
  const splitDetail: CompanySplitDetail = { renamed: [], created: [] };
  if (split.renames.length > 0 || split.created.length > 0) {
    // Every item the split touched: renamed, given siblings, or both (an item
    // that already names its company is divided by employer without a rename;
    // its unchanged name still goes through the write, which is what checks
    // the row is live).
    const touchedIds = [...new Set([...split.renames.map((r) => r.documentId), ...split.created.map((c) => c.fromDocumentId)])];
    const items = touchedIds.map((documentId) => ({
      documentId,
      newName: split.renames.find((r) => r.documentId === documentId)?.newName ?? (docName(run, documentId) ?? ''),
      siblings: split.created.filter((c) => c.fromDocumentId === documentId).map((c) => ({ name: c.name, evidence: c.evidence })),
    }));
    const { created, skipped } = await clientDocuments.splitByCompany(clientId, items);
    items.forEach((item, i) => {
      const siblings = split.created.filter((c) => c.fromDocumentId === item.documentId);
      const rows = created[i] ?? [];
      if (skipped.includes(item.documentId)) {
        // The head raced out of a live status: nothing of this item changed,
        // so the files planned for siblings go back to the head as before.
        for (const c of siblings) for (const fileId of c.fileIds) splitPairs.push({ file_id: fileId, document_id: item.documentId });
        return;
      }
      const rename = split.renames.find((r) => r.documentId === item.documentId);
      if (rename) splitDetail.renamed.push(rename);
      siblings.forEach((c, j) => {
        const row = rows[j];
        if (!row) {
          for (const fileId of c.fileIds) splitPairs.push({ file_id: fileId, document_id: item.documentId });
          return;
        }
        for (const fileId of c.fileIds) splitPairs.push({ file_id: fileId, document_id: row.id });
        splitDetail.created.push({ documentId: row.id, name: row.name, fromDocumentId: item.documentId, fileId: c.evidence.file_id, employer: c.employer });
        recordAudit({
          actorType: 'system',
          action: 'document.instances_added',
          agentInstanceId: client.agent_instance_id,
          clientId,
          targetType: 'client_document',
          targetId: item.documentId,
          detail: {
            clientName: client.name,
            typeKey: row.type_key,
            instances: [row.name],
            evidence: c.evidence,
            reason: c.employer !== null ? 'employer_split' : 'company_split',
            fromName: rename?.oldName ?? item.newName,
          },
        });
      });
    });
    logger.info('items split by company and employer', {
      clientId,
      renamed: splitDetail.renamed.map((r) => ({ id: r.documentId, name: r.newName })),
      created: splitDetail.created.map((c) => ({ id: c.documentId, name: c.name })),
      skipped,
    });
    run.documents = await clientDocuments.listForClient(clientId);
    publishClientUpdated(clientId);
  }
  return { pairs: split.pairs, splitPairs, splitDetail };
}

/**
 * Row id → the file its last check rejected, for the rows that are pending
 * again: the input of the "a tie alone never collects the rejected file again"
 * rule (fileTies.ts `decideCollectOrClaim`).
 */
function rejectedFilesOf(documents: readonly ClientDocumentRow[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const d of documents) {
    const record = d.verification;
    if (d.status === 'pending' && record?.['passed'] === false && typeof record['file_id'] === 'string') out.set(d.id, record['file_id']);
  }
  return out;
}

/** The documents a real file earned become 'collected'. */
async function markCollected(run: PlanRun, newlyCollected: string[]): Promise<void> {
  if (newlyCollected.length === 0) return;
  const { client, clientId } = run;
  await clientDocuments.markCollected(clientId, newlyCollected);
  logger.info('documents marked collected', { clientId, documentIds: newlyCollected });
  recordAudit({
    actorType: 'agent',
    action: 'document.collected',
    agentInstanceId: client.agent_instance_id,
    clientId,
    targetType: 'client_document',
    detail: { clientName: client.name, documentIds: newlyCollected, names: newlyCollected.map((id) => docName(run, id) ?? id) },
  });
}

/** The documents the client says were delivered another way become 'claimed' and wait for the accountant's confirmation. */
async function markClaimed(run: PlanRun, newlyClaimed: string[]): Promise<void> {
  if (newlyClaimed.length === 0) return;
  const { client, clientId } = run;
  await clientDocuments.markClaimed(clientId, newlyClaimed);
  logger.info('documents marked claimed (await accountant confirmation)', { clientId, documentIds: newlyClaimed });
  const claimedNames = run.documents.filter((d) => newlyClaimed.includes(d.id)).map((d) => d.name);
  recordAudit({
    actorType: 'agent',
    action: 'document.claimed',
    agentInstanceId: client.agent_instance_id,
    clientId,
    targetType: 'client_document',
    detail: { clientName: client.name, documentIds: newlyClaimed, names: claimedNames },
  });
  // Fire-and-forget like the other notifications; re-claims can't repeat (the rows left 'pending').
  sendClaimedDocumentsEmail(client, claimedNames).catch((err) =>
    logger.error('claimed-documents notification failed', err, { clientId }),
  );
}

/**
 * File a received file under the required document it satisfies. Quarantined
 * files (suspected injection / illegible) are never filed anywhere. A child
 * cut out of a multi-document PDF carries the name of its list document: kept
 * in step when the planner files it under another row.
 */
async function linkFilesToDocuments(run: PlanRun, proposedPairs: readonly { file_id: string; document_id: string }[]): Promise<void> {
  const { clientId, fileById } = run;
  for (const match of proposedPairs) {
    const file = fileById.get(match.file_id);
    if (!file || isQuarantined(file)) continue;
    await clientFiles.linkToDocument(match.file_id, clientId, match.document_id);
    if (file.parent_file_id !== null) {
      await clientFiles.setLabel(file.id, childDisplayName(docName(run, match.document_id)));
    }
    logger.info('file linked to document', { clientId, fileId: match.file_id, documentId: match.document_id });
  }
}

/**
 * Which file each just-collected document is verified against: the
 * analyzer's own match (tier A), else the planner's pairing (tier B).
 * `files` is oldest-first: when several files match the same item (a re-sent
 * report after a failed check), the newest one is the file the client just
 * sent, so it is the one to verify. An item the split touched is verified
 * against the file tied to it in this cycle: `files` is the pre-link
 * snapshot, so a sibling's file (whose stored match still names the head)
 * would otherwise pass as the head's.
 */
function pickVerificationTargets(run: PlanRun, o: CollectionOutcome): { documentId: string; fileId: string }[] {
  return o.newlyCollected.flatMap((id) => {
    const tierA = [...run.files].reverse().find((f) => fileMatchesDocument(f, id));
    const paired = o.proposedPairs.find((m) => m.document_id === id);
    const fileId = o.splitTouched.has(id) ? (paired?.file_id ?? tierA?.id) : (tierA?.id ?? paired?.file_id);
    return fileId ? [{ documentId: id, fileId }] : [];
  });
}

/** What completion is judged on: the live list and the stored answers. */
function liveGoalStateOf(run: PlanRun): LiveGoalState {
  const { documents } = run;
  return {
    hasDocuments: documents.length > 0,
    allSettled: isListSettled(documents),
    unsettled: documents.filter((d) => !isSettledStatus(d.status)).map((d) => d.name),
    ...questionnaireGoalState(questionnaireStateOf(run) ?? undefined),
  };
}

/**
 * goal.completed — the `goal_complete` terminal call (openspec
 * `planner-answer-tools`, `declaration-completion`): accepted only when every
 * row is settled, judged on the live documents, not on the model's word, with
 * no confirmation from the client; clients with no configured documents trust
 * the call (legacy behavior). Refused otherwise, with the reason as the result, and the
 * run goes on. On acceptance the pending fetch action lands, the goal flips to
 * complete, the closing message goes out and the accountant is told.
 */
async function completeGoal(run: PlanRun, call: ParsedToolCall): Promise<void> {
  const { client, clientId, documents, agentType, taxYear } = run;
  const judged = judgeGoalComplete(call, liveGoalStateOf(run), judgeStateOf(run.state), run.profile.tools);
  if (!judged.ok) {
    refuseCall(run, call, judged.refusal);
    return;
  }
  run.state.ended = { kind: 'goal_complete', call };
  if (run.client.next_reminder_at) await setFutureReminder(run, null);
  // No message is drafted on this path; a fresh offer can't happen here (no
  // pending matching document left), but cancel/agreed actions still need to land.
  const fetch = documentFetchDecisionOf(run);
  await applyDocumentFetchAction(client, fetch.action, fetch.targetCtx, fetch.keys, taxYear, { messageId: null, delayMs: 0 });
  recordDocumentFetchStep(run, fetch, null);
  recordToolStep(run, call, { ...toolHeader(call), reasoning: String(call.args.reasoning ?? ''), applied: true, reason: 'goal completed (every row settled)' });
  await clients.updateGoalStatus(clientId, 'complete');
  // Report the finished collection back to the board row's documents status column.
  void syncMondayDocumentsStatus(clientId);
  publishClientUpdated(clientId);
  logger.info('goal complete', { clientId, reasoning: String(call.args.reasoning ?? '') });
  recordAudit({
    actorType: 'agent',
    action: 'goal.completed',
    agentInstanceId: client.agent_instance_id,
    clientId,
    detail: { agent: agentType, clientName: client.name },
  });
  // Fire-and-forget; skipped for document-less clients (trivially "complete"
  // on arrival, e.g. monday imports) where the email would be nonsense.
  if (documents.length > 0) {
    const closing = await sendClosingMessage(client, run.now);
    recordPlannerStep(run, 'send_closing', closing.sent ? { draftId: closing.messageId } : { skipped: closing.reason });
    sendGoalCompleteEmail(client).catch((err) => logger.error('goal-complete notification failed', err, { clientId }));
  }
}

/** The `document_fetch` step: the action the call asked for and whether a fetch context took it. */
function recordDocumentFetchStep(run: PlanRun, fetch: ReturnType<typeof documentFetchDecisionOf>, messageId: string | null): void {
  const call = run.state.pendingFetch?.call;
  if (!call) return;
  run.state.pendingFetch = null;
  recordToolStep(
    run,
    call,
    documentFetchDetail(call, { applied: fetch.action !== null && fetch.targetCtx !== null, provider: fetch.targetCtx?.provider ?? null, documentKeys: fetch.keys, messageId }),
  );
}

/**
 * send_closing — the fixed closing message after the goal completes (openspec
 * `declaration-completion`): thanks, and the accountant will be in touch if
 * needed. Sent at once as a free-form WhatsApp text inside an open 24h window
 * (the confirmation turn runs seconds after the client's message); outside the
 * window, or with no sender / number, it is skipped — never a template. Called
 * after the goal flipped to complete, so it bypasses the scheduled-send path
 * on purpose: the worker refuses to send once the goal is complete, and a
 * fixed text needs no review or schedule. A provider failure is logged; the
 * goal stays complete. Both completion paths call it (plan + manual toggle).
 */
export async function sendClosingMessage(
  client: ClientRow,
  now: Date,
): Promise<{ sent: true; messageId: string } | { sent: false; reason: string }> {
  try {
    const profile = await profileOfClient(client);
    const [wa, sender, accountant] = await Promise.all([
      getWaChannelState(client, now, profile.agentType),
      client.agent_instance_id ? waSenders.getByInstanceId(client.agent_instance_id) : null,
      client.user_id ? users.getById(client.user_id) : null,
    ]);
    const delivery = closingMessageDelivery(client, accountant, wa, sender, profile.forWorkHe(capitalClientTaxYear(client, now)));
    if (!delivery.send) {
      logger.info('closing message skipped', { clientId: client.id, reason: delivery.reason });
      return { sent: false, reason: delivery.reason };
    }
    const row = await sendWhatsAppTextAndRecord(client.id, {
      from: delivery.from,
      to: delivery.to,
      body: delivery.body,
      reasoning: 'closing message after the goal completed',
      agentInstanceId: client.agent_instance_id,
    });
    publishClientUpdated(client.id);
    logger.info('closing message sent', { clientId: client.id, messageId: row.id });
    return { sent: true, messageId: row.id };
  } catch (err) {
    logger.error('closing message failed', err, { clientId: client.id });
    return { sent: false, reason: 'send failed' };
  }
}

/** The document-fetch step the run accepted (client agreed / start login / cancel), with the website it is about. */
function documentFetchDecisionOf(run: PlanRun) {
  const documentFetchDecision = run.state.pendingFetch?.decision ?? null;
  return {
    action: documentFetchDecision?.action ?? null,
    targetCtx: documentFetchDecision ? (run.documentFetchContexts.find((c) => c.provider === documentFetchDecision.provider) ?? null) : null,
    keys: documentFetchDecision?.documentKeys ?? null,
  };
}

/** The accepted message call of a run: the validated message, its send time, the call's reasoning and the call itself. */
interface ReplyInput {
  message: FollowUpMessage;
  sendAt: string;
  reasoning: string;
  call: ParsedToolCall;
}

/**
 * send_whatsapp_* — the run's message, the terminal call: its send time is
 * rolled off weekends and chagim (sendAtGuard), the draft is scheduled (review
 * mode or the send job), and the document-fetch action lands
 * after the draft exists (start_login is enqueued against the heads-up draft,
 * so the browser login — and the OTP it triggers — can only run after that
 * message actually goes out). Ends the run.
 */
async function scheduleReply(run: PlanRun, decision: ReplyInput): Promise<void> {
  const { client, clientId, history, now, taxYear } = run;
  // The LLM answers with a wall-clock datetime in the accountant's timezone.
  const sendAtGuard = rollBlockedSendAt(decision.sendAt, lastInboundMessageAt(history), now);
  if (sendAtGuard.rolled) {
    logger.warn('proactive send_at fell on a weekend or chag; rolled forward', {
      clientId,
      requested: decision.sendAt,
      send_at: sendAtGuard.sendAt,
    });
  }
  // "asap" (openspec `reply-send-asap`): the code picks the time — now + 1s —
  // and from here on the draft is scheduled exactly like a model-chosen time.
  const resolved = resolveSendAt(sendAtGuard.sendAt, new Date(), env.ACCOUNTANT_TIMEZONE);
  const sendAtUtc = resolved.sendAtUtc;
  const sendAtLabel = resolved.sendAtLocal;
  const delayMs = sendAtUtc.getTime() - Date.now();
  if (delayMs < 0 && resolved.requested === 'time') {
    logger.warn('LLM send_at is in the past; sending immediately', { clientId, send_at: sendAtLabel });
  }
  // WhatsApp only (openspec `planner-answer-schema`): the message is free-form text or a rendered template.
  const message = decision.message;
  const body = message.kind === 'freeform' ? message.body : message.renderedBody;
  const { messageId } = await scheduleDraftMessage(clientId, {
    channel: message.channel,
    subject: '',
    body,
    waContentSid: message.kind === 'template' ? message.contentSid : null,
    waContentVariables: message.kind === 'template' ? message.variables : null,
    delayMs: Math.max(0, delayMs),
    reasoning: decision.reasoning,
    // Held first message (openspec `first-message-approval`): stored, not queued.
    hold: run.ctx.hints?.hold === true,
    // Draft outcome (openspec `discarded-message-analytics`): the cycle's trigger and id.
    planTrigger: run.ctx.hints?.trigger ?? null,
    planRunId: run.ctx.hints?.planRunId ?? null,
  });
  run.state.ended = { kind: 'message', call: decision.call, messageId, sendAt: sendAtLabel };
  // A message in the same turn as a tie was written before the verdict was known (openspec `verification-reply`).
  const beforeVerdict = run.turnHadTies;
  const sendDetail = sendMessageDetail(decision.call, {
    messageId,
    sendAt: sendAtLabel,
    requestedSendAt: decision.sendAt,
    requested: resolved.requested,
    rolled: sendAtGuard.rolled,
    chars: body.length,
    templateName: message.kind === 'template' ? (run.waState.templates.find((t) => t.content_sid === message.contentSid)?.name ?? null) : null,
  });
  recordToolStep(
    run,
    decision.call,
    {
      ...sendDetail,
      ...(beforeVerdict ? { beforeVerdict: true } : {}),
      result: `${sendDetail.reason}; the run ended${beforeVerdict ? ' · note: this message was written in the same turn as a tie, before its verdict was known — next time send after the tie results' : ''}`,
    },
    { type: 'email', id: messageId },
  );
  const fetch = documentFetchDecisionOf(run);
  await applyDocumentFetchAction(client, fetch.action, fetch.targetCtx, fetch.keys, taxYear, {
    messageId,
    delayMs: Math.max(0, delayMs),
  });
  recordDocumentFetchStep(run, fetch, messageId);
  logger.info('follow-up scheduled', {
    clientId,
    channel: message.channel,
    kind: message.kind,
    send_at: sendAtLabel,
    requested: resolved.requested,
    send_at_utc: sendAtUtc.toISOString(),
    reasoning: decision.reasoning,
  });
}
