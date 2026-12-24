import type { ClientDocumentRow, ClientFileRow } from '../src/db/types.js';
import type { DecisionContext, DocumentResolution, IntakeDecisionState, NormalizedChanges, ResolvedInstance } from '../src/agents/declarationOfCapital/decisionSchema.js';
import { emptyChanges } from '../src/agents/declarationOfCapital/decisionSchema.js';
import { freshRunState, questionnaireGoalState, type JudgedRun, type RunJudgeState } from '../src/agents/declarationOfCapital/decisionJudge.js';
import { calledName, isTerminalTool, type ParsedToolCall, type ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import { isListSettled, isSettledStatus } from '../src/agents/declarationOfCapital/goalCompletion.js';
import { getCatalogType } from '../src/agents/declarationOfCapital/catalog.js';
import { runStandaloneStep, type HostOutcome, type StandaloneHost, type StepReport } from '../src/agents/declarationOfCapital/standaloneStep.js';
import {
  addInstanceDetail,
  anchorIdOf,
  attributeCollectionOutcome,
  recordedAnswerText,
  reminderToolDetail,
  resolveDocumentDetail,
  retireDocumentDetail,
  setCompanyDetail,
  summaryApprovedText,
  tieResultText,
  toolResultText,
  type TieVerdict,
} from '../src/agents/declarationOfCapital/toolStepDetails.js';
import type { ToolAction, ToolView } from '../src/agents/annualReport/tools/types.js';
import { CORRECTION_KEY, ruledOutTypes, stepOf, SUMMARY_KEY, type QuestionnaireState } from '../src/agents/annualReport/questionnaire.js';
import { localMinuteLabel } from '../src/agents/shared/sendAtGuard.js';

/**
 * A run of the annual report planner with the client in memory (openspec
 * `annual-report-planner-tools`, "The AI tests judge a run step by step"): the
 * step runner, the checks and the next-step lines of the live system
 * (standaloneStep.ts), with the list, the answers and the files of a test case
 * instead of the database. Only the outcome of a file check is a fixed text.
 * The AI tests answer the model with it, and judge a stored run by playing its
 * calls through it again; the unit tests play hand-written calls.
 */
export interface AnnualRunInput {
  /** The request's context, as built for the prompt. */
  ctx: DecisionContext;
  documents: readonly ClientDocumentRow[];
  files: readonly ClientFileRow[];
  /** The part of the context that follows from the list, built again after every change. */
  intakeOf: (documents: ClientDocumentRow[]) => IntakeDecisionState;
  /** What each intake question decides: question key -> document types. */
  decides: ReadonlyMap<string, readonly string[]>;
  timeZone: string;
  trigger?: string | null;
  /** The outcome of checking a file under a document; absent = approved. */
  fileCheck?: (fileId: string, documentId: string) => TieVerdict;
}

/** How the run stands after its steps: the judged run (its `changes` are the end state, its `refusals` only the ones never corrected) and the counts of the report. */
export interface AnnualRunOutcome extends JudgedRun {
  correctedRefusals: { call: ToolCall; reason: string }[];
  /** The ending `question`: the model's reply, and what the questionnaire sends after it. */
  question: { reply: string; key: string } | null;
  documents: ClientDocumentRow[];
}

export interface AnnualRun {
  step(calls: readonly ToolCall[]): Promise<{ report: StepReport; results: { id?: string; name: string; output: string }[]; ended: boolean }>;
  outcome(): AnnualRunOutcome;
}

const APPROVED: TieVerdict = { outcome: 'approved', reasons: [], facts: [] };

/** A file check written in a test case: `approved`, `rejected: <reason>`, `stalled: <reason>` or `not checked`. */
export function parseFileCheck(text: string | undefined): TieVerdict {
  if (text === undefined || text === 'approved') return APPROVED;
  const [word, ...rest] = text.split(':');
  const reason = rest.join(':').trim();
  const outcomes: Record<string, TieVerdict['outcome']> = { rejected: 'reopened', stalled: 'stalled', 'not checked': 'error' };
  const outcome = outcomes[word!.trim()];
  if (!outcome) throw new Error(`unknown file check "${text}" — write approved, rejected: <reason>, stalled: <reason> or not checked`);
  return { outcome, reasons: reason === '' ? [] : [reason], facts: [] };
}

export function startAnnualRun(input: AnnualRunInput): AnnualRun {
  const documents: ClientDocumentRow[] = input.documents.map((d) => ({ ...d }));
  const files: ClientFileRow[] = input.files.map((f) => ({ ...f }));
  const given = new Map(input.ctx.questionnaire?.answers ?? []);
  let approved = input.ctx.questionnaire?.approved ?? false;
  let question: AnnualRunOutcome['question'] = null;
  const questionnaire = (): QuestionnaireState | undefined => (input.ctx.questionnaire ? { questions: input.ctx.questionnaire.questions, answers: given, approved } : undefined);
  const state: RunJudgeState = freshRunState();
  const changes = emptyChanges();
  const accepted: ParsedToolCall[] = [];
  const refusals: { call: ToolCall | ParsedToolCall; reason: string; at: number }[] = [];
  const acceptedAt: { call: ParsedToolCall; at: number }[] = [];
  const answers = new Map<string, JudgedRun['answers'][number]>();
  const run: Pick<JudgedRun, 'teamQuestion' | 'documentFetch' | 'ending' | 'message' | 'futureReminder' | 'weeklyStopped' | 'reasoning'> = {
    teamQuestion: null,
    documentFetch: null,
    ending: 'none',
    message: null,
    futureReminder: input.ctx.fixedReminders?.next ?? null,
    weeklyStopped: null,
    reasoning: '',
  };
  let created = 0;
  let position = 0;

  const row = (id: string) => documents.find((d) => d.id === id);
  const docName = (id: string) => row(id)?.name;
  const fileName = (id: string) => files.find((f) => f.id === id)?.filename;

  const view = (): ToolView => ({
    ctx: {
      ...input.ctx,
      intake: input.intakeOf(documents),
      ...(input.ctx.questionnaire ? { questionnaire: questionnaire()! } : {}),
      ...(input.ctx.fixedReminders ? { fixedReminders: { ...input.ctx.fixedReminders, next: run.futureReminder } } : {}),
      openTeamQuestion: run.teamQuestion ? { id: 'asked-now', question: run.teamQuestion.question, askedAt: input.ctx.fixedReminders?.now ?? new Date() } : (input.ctx.openTeamQuestion ?? null),
    },
    lines: documents.map((d) => ({ id: d.id, name: d.name, status: d.status, typeKey: d.type_key, multiInstance: (d.type_key ? getCatalogType(d.type_key)?.multiInstance : undefined) ?? false })),
    files,
    state: { ...state },
    live: {
      hasDocuments: documents.length > 0,
      allSettled: isListSettled(documents),
      unsettled: documents.filter((d) => !isSettledStatus(d.status)).map((d) => d.name),
      ...questionnaireGoalState(questionnaire()),
    },
    trigger: input.trigger ?? null,
  });

  /** The rows a call added, kept for the files group of the same step. */
  const addedBy = new Map<ParsedToolCall, ClientDocumentRow>();

  /** The end state of a line: the last decision about it replaces the one before. */
  const setResolution = (resolution: DocumentResolution): void => {
    changes.resolutions = [...changes.resolutions.filter((r) => r.documentId !== resolution.documentId), resolution];
  };

  const addDocument = (call: ParsedToolCall, anchorId: string, instance: ResolvedInstance, open: boolean): ClientDocumentRow => {
    const anchor = row(anchorId)!;
    const facts = { name: instance.name, description: instance.description, status: instance.alreadyProvided ? ('claimed' as const) : ('pending' as const) };
    const added = open ? Object.assign(anchor, facts) : { ...anchor, ...facts, id: `eval-row-${++created}`, verification: null };
    if (!open) documents.push(added);
    addedBy.set(call, added);
    return added;
  };

  const applyList = (call: ParsedToolCall, decision: NormalizedChanges): string => {
    state.changesBefore = true;
    for (const r of decision.resolutions) {
      if (r.resolution === 'not_required') {
        const name = docName(r.documentId);
        row(r.documentId)!.status = 'not_required';
        setResolution(r);
        return toolResultText(call, resolveDocumentDetail(call, () => name, { applied: true, evidence: r.evidence, createdNames: [] }));
      }
      const anchorName = docName(r.documentId);
      const added = addDocument(call, r.documentId, r.instances[0]!, true);
      setResolution({ ...r, instances: [...r.instances] });
      return toolResultText(call, addInstanceDetail(call, () => anchorName, fileName, { row: added, evidence: r.evidence, acceptedFileIds: [], refused: [] }));
    }
    for (const a of decision.addedInstances) {
      const added = addDocument(call, a.anchorDocumentId, a.instances[0]!, false);
      // A further document of a line this run opened counts with that line, as one answer with two instances did.
      const opened = changes.resolutions.find((r) => r.resolution === 'required' && row(r.documentId)?.type_key === added.type_key);
      if (opened?.resolution === 'required') opened.instances.push(...a.instances);
      else changes.addedInstances.push(a);
      return toolResultText(call, addInstanceDetail(call, docName, fileName, { row: added, evidence: a.evidence, acceptedFileIds: [], refused: [] }));
    }
    for (const r of decision.retired) {
      row(r.documentId)!.status = 'retired';
      changes.retired.push(r);
      return toolResultText(call, retireDocumentDetail(call, docName, { applied: true, evidence: r.evidence, replacedBy: 'documents' }));
    }
    for (const s of decision.setCompanies) {
      row(s.documentId)!.name = s.newName;
      changes.setCompanies.push(s);
      return toolResultText(call, setCompanyDetail(call, { applied: true, ...s }));
    }
    throw new Error(`annualRun: ${calledName(call)} changed nothing`);
  };

  /** Files one file under a document and answers with the verdict of the case. */
  const attach = (fileId: string, documentId: string): TieVerdict => {
    state.tied = true;
    const verdict = input.fileCheck?.(fileId, documentId) ?? APPROVED;
    const file = files.find((f) => f.id === fileId);
    if (file) file.client_document_id = documentId;
    const document = row(documentId)!;
    if (verdict.outcome === 'approved') document.status = 'approved';
    else if (verdict.outcome === 'reopened') document.status = 'pending';
    else document.status = 'collected';
    return verdict;
  };

  const collected = (call: ParsedToolCall, pair: { file_id: string; document_id: string } | null, claimedId: string | null): Record<string, unknown> =>
    attributeCollectionOutcome(
      [call],
      { newlyCollected: pair ? [pair.document_id] : [], newlyClaimed: claimedId ? [claimedId] : [], proposedPairs: pair ? [pair] : [], refusedTies: [], splitDetail: { renamed: [], created: [] } },
      { pendingIds: new Set(documents.map((d) => d.id)), documentIds: new Set(documents.map((d) => d.id)), fileById: new Map(files.map((f) => [f.id, f])), docName, fileName },
    )[0]!.detail;

  const end = (call: ParsedToolCall, ending: JudgedRun['ending'], reasoning: string, result: string): HostOutcome => {
    run.ending = ending;
    run.reasoning = reasoning;
    state.endedBy = calledName(call);
    return { refused: false, result: `${result}; the run ended` };
  };

  /** The approval in words (plan.ts `approveInWords`): the types the answers rule out are settled. */
  const approve = (): HostOutcome => {
    approved = true;
    const names: string[] = [];
    for (const { typeKey } of ruledOutTypes(input.ctx.questionnaire!.questions, given)) {
      for (const line of documents.filter((d) => d.type_key === typeKey && d.status === 'unresolved')) {
        line.status = 'not_required';
        names.push(line.name);
      }
    }
    return { refused: false, result: summaryApprovedText(names), event: { kind: 'summary_approved' } };
  };

  const host: StandaloneHost = {
    view,
    run: async (call, action): Promise<HostOutcome> => {
      const ok = (result: string): HostOutcome => ({ refused: false, result });
      switch (action.kind) {
        case 'record_answer': {
          const { questionKey, optionIds, text } = action.answer;
          answers.set(questionKey, action.answer);
          state.changesBefore = true;
          if (questionKey === SUMMARY_KEY && optionIds.includes('all_correct')) return approve();
          const replaced = given.has(questionKey);
          given.set(questionKey, { optionIds, text });
          if (questionKey !== SUMMARY_KEY) given.delete(SUMMARY_KEY);
          return { refused: false, result: recordedAnswerText(questionKey, replaced, view().live.unansweredQuestions ?? []), event: { kind: 'answer_recorded', questionKey } };
        }
        case 'change_list':
          return ok(applyList(call, action.changes));
        case 'ask_office':
          run.teamQuestion = action.question;
          state.asked = true;
          return { refused: false, result: 'asked the office', event: { kind: 'office_asked' } };
        case 'reminder': {
          if (action.step.kind === 'stop') run.weeklyStopped = action.step.reason;
          else run.futureReminder = action.step.kind === 'create' ? action.step.next : null;
          const label = action.step.kind === 'create' ? localMinuteLabel(action.step.next.at, input.timeZone) : null;
          return ok(reminderToolDetail(call, action.step, label).reason);
        }
        case 'website_download':
          run.documentFetch = action.decision;
          state.fetchSet = true;
          return ok(`noted: ${action.decision.action} on ${action.decision.provider} — applied together with this run's message`);
        case 'ask_question': {
          const step = stepOf(questionnaire()!);
          question = { reply: action.reply, key: step.kind === 'ask' ? step.question.key : step.kind === 'summary' ? SUMMARY_KEY : CORRECTION_KEY };
          return end(call, 'question', action.reasoning, `asked ${question.key}`);
        }
        case 'message':
          run.message = action.message;
          return end(call, 'message', action.message.reasoning, `scheduled ${action.message.sendAt}`);
        case 'finish':
          return end(call, 'goal_complete', action.reasoning, 'goal completed');
        case 'declined':
          return end(call, 'client_declined', action.reasoning, 'the client declined');
        case 'no_message':
          return end(call, 'wait', action.reason, 'no message');
      }
    },
    receive: async (received) => {
      const out = new Map<ParsedToolCall, HostOutcome>();
      const settle = (call: ParsedToolCall, result: string, verdicts: readonly TieVerdict[]): void => {
        out.set(call, { refused: false, result, ...(verdicts.some((v) => v.outcome === 'reopened') ? { event: { kind: 'file_rejected' as const } } : {}) });
      };
      for (const { call, action } of received) {
        if (action.kind === 'change_list') {
          const added = addedBy.get(call)!;
          const fileIds = addedFileIds(action.changes);
          const verdicts = fileIds.map((id) => attach(id, added.id));
          const detail = addInstanceDetail(call, (id) => (id === anchorIdOf(call) ? added.name : docName(id)), fileName, { row: added, evidence: null, acceptedFileIds: fileIds, refused: [] });
          settle(call, tieResultText(detail, verdicts.find((v) => v.outcome !== 'approved') ?? verdicts[0] ?? null, { outcome: toolResultText(call, detail), advice: false }), verdicts);
        } else if (action.file) {
          changes.matched_files.push(action.file);
          const detail = collected(call, action.file, null);
          const verdict = attach(action.file.file_id, action.file.document_id);
          settle(call, tieResultText(detail, verdict, { outcome: toolResultText(call, detail), advice: false }), [verdict]);
        } else {
          const id = action.outsideDocumentId!;
          const detail = collected(call, null, id);
          state.tied = true;
          row(id)!.status = 'claimed';
          changes.collected_document_ids.push(id);
          settle(call, tieResultText(detail, { outcome: 'claimed', reasons: [], facts: [] }, { outcome: toolResultText(call, detail), advice: false }), []);
        }
      }
      return out;
    },
  };

  return {
    async step(calls) {
      const report = await runStandaloneStep(calls, host, (key) => input.decides.get(key) ?? []);
      const outputs = new Map<number, string>();
      for (const f of report.faults) {
        outputs.set(f.index, `refused: ${f.reason}`);
        refusals.push({ call: f.call, reason: f.reason, at: position++ });
      }
      for (const r of report.results) {
        outputs.set(r.call.index ?? -1, r.result);
        if (r.refused) refusals.push({ call: r.call, reason: r.result.slice('refused: '.length), at: position++ });
        else {
          accepted.push(r.call);
          acceptedAt.push({ call: r.call, at: position++ });
        }
      }
      return {
        report,
        results: calls.map((c, i) => ({ ...(c.id !== undefined ? { id: c.id } : {}), name: c.name, output: outputs.get(i) ?? 'done' })),
        ended: state.endedBy !== null,
      };
    },
    outcome() {
      const corrected = refusals.filter((r) => isCorrected(r, acceptedAt));
      return {
        accepted,
        refusals: refusals.filter((r) => !corrected.includes(r)).map(({ call, reason }) => ({ call: call as ToolCall, reason })),
        correctedRefusals: corrected.map(({ call, reason }) => ({ call: call as ToolCall, reason })),
        checks: [],
        changes,
        answers: [...answers.values()],
        ...run,
        question,
        documents,
      };
    },
  };
}

const addedFileIds = (changes: Extract<ToolAction, { kind: 'change_list' }>['changes']): string[] =>
  [...changes.resolutions.flatMap((r) => (r.resolution === 'required' ? r.instances : [])), ...changes.addedInstances.flatMap((a) => a.instances)].flatMap((i) => i.fileIds);

const argsOf = (call: { args: unknown }): Record<string, unknown> => (typeof call.args === 'object' && call.args !== null ? (call.args as Record<string, unknown>) : {});

/** The line or the question a call is about; '' when it names none. */
function targetOf(call: { args: unknown }): string {
  const args = argsOf(call);
  const target = args.document_id ?? args.anchor_document_id ?? args.question_key;
  return typeof target === 'string' ? target : '';
}

const toolOfCall = (call: ToolCall | ParsedToolCall): string => ('calledAs' in call && call.calledAs ? call.calledAs : call.name);

/**
 * Whether the model put a refused call right: a later accepted call about the
 * same line or question, or of the same tool when it names none. A refused
 * ending is put right by the ending that was accepted.
 */
export function isCorrected(refusal: { call: ToolCall | ParsedToolCall; at: number }, accepted: readonly { call: ParsedToolCall; at: number }[]): boolean {
  const later = accepted.filter((a) => a.at > refusal.at).map((a) => a.call);
  const target = targetOf(refusal.call);
  if (target !== '') return later.some((c) => targetOf(c) === target);
  if ('index' in refusal.call && isTerminalTool((refusal.call as ParsedToolCall).name)) return later.some((c) => isTerminalTool(c.name));
  return later.some((c) => toolOfCall(c) === toolOfCall(refusal.call));
}
