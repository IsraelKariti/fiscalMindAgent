import type { ClientDocumentRow, ClientFileRow } from '../src/db/types.js';
import type { GateCheck } from '../src/agents/shared/gateChecks.js';
import { applicableFilePairs, fileMatchesDocument, isQuarantined } from '../src/agents/shared/fileEvidence.js';
import { emptyChanges, type DecisionContext, type IntakeDecisionState, type NormalizedChanges, type StatedCost, type StatedVehicle } from '../src/agents/declarationOfCapital/decisionSchema.js';
import {
  freshRunState,
  judgeAskNext,
  judgeAskTeam,
  judgeChecklistUnits,
  judgeDecline,
  judgeDocumentFetch,
  judgeGoalComplete,
  judgeMessage,
  judgeRecordAnswer,
  judgeReminderTool,
  judgeTies,
  judgeWait,
  questionnaireGoalState,
  type JudgedRun,
  type RunJudgeState,
} from '../src/agents/declarationOfCapital/decisionJudge.js';
import { calledName, inExecutionOrder, isChecklistTool, isReminderTool, isTerminalTool, parseTurnCalls, type ParsedToolCall, type ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import { planCompanySplit } from '../src/agents/declarationOfCapital/companySplit.js';
import { assignFilesToNewRows, decideCollectOrClaim, filterPairsByCompany, type NewRowFiles } from '../src/agents/declarationOfCapital/fileTies.js';
import { isListSettled, isSettledStatus } from '../src/agents/declarationOfCapital/goalCompletion.js';
import { replacementOfRetirement } from '../src/agents/declarationOfCapital/retirementReplacement.js';
import { mergeVehicleEvidence, vehicleEvidenceOf, vehicleFactsLine } from '../src/agents/declarationOfCapital/vehicleDeclaration.js';
import { runNothingAfterEnding } from '../src/agents/declarationOfCapital/checks/planner/runNothingAfterEnding.js';
import {
  addInstanceDetail,
  anchorIdOf,
  askTeamDetail,
  attributeCollectionOutcome,
  resolveDocumentDetail,
  retireDocumentDetail,
  setCompanyDetail,
  stateCostDetail,
  stateVehicleDetail,
  tieResultText,
  toolResultText,
  waitDetail,
  type CompanySplitDetail,
  type TieVerdict,
} from '../src/agents/declarationOfCapital/toolStepDetails.js';
import { isCorrected } from './annualRun.js';

/**
 * A run of the declaration of capital planner with the client in memory
 * (openspec `planner-answer-tools`, "The AI tests of the declaration of
 * capital planner judge a run turn by turn"). One turn is judged the way
 * plan.ts `executeTurn` judges it: the form of the calls, the list calls as
 * units, the file attaches, the team question, the website download, the
 * ending calls — the same judge functions, in the same order, with one run
 * state kept across the turns. What a turn accepted is written to the rows in
 * memory, in the order and under the status rules of the database writes, so
 * the next turn is judged against the list as it is then. Every call is
 * answered with the text the app writes for it. Only the outcome of a file
 * check is a fixed text of the test case; the message judge (a model) does
 * not run here.
 *
 * `documents` and `files` are the rows as stored; `view` and `fileView` are
 * the copies the run holds between its reloads, as `run.documents` and
 * `run.files` are in plan.ts.
 */
export interface CapitalRunInput {
  /** The request's context, as built for the prompt. */
  ctx: DecisionContext;
  documents: readonly ClientDocumentRow[];
  files: readonly ClientFileRow[];
  /** The part of the context that follows from the list and the files, built again after every change. */
  intakeOf: (documents: ClientDocumentRow[], files: ClientFileRow[]) => IntakeDecisionState;
  trigger?: string | null;
  /** The outcome of checking a file under a document; absent = approved. */
  fileCheck?: (fileId: string, documentId: string) => TieVerdict;
}

/** How the run stands after its turns: its `changes` are everything the turns accepted, its `refusals` only the ones the model never put right. */
export interface CapitalRunOutcome extends JudgedRun {
  correctedRefusals: { call: ToolCall; reason: string }[];
  documents: ClientDocumentRow[];
}

export interface CapitalRun {
  step(calls: readonly ToolCall[]): { results: { id?: string; name: string; output: string }[]; ended: boolean };
  outcome(): CapitalRunOutcome;
}

/** A row a turn created, with the call values it came from (plan.ts `CreatedRow`). */
interface CreatedRow extends NewRowFiles {
  row: ClientDocumentRow;
  anchorId: string;
  instanceName: string;
}

/** What the list calls of one turn changed (plan.ts `ChecklistChanges`). */
interface TurnChanges {
  applied: number;
  createdWithFiles: CreatedRow[];
  createdStated: { row: ClientDocumentRow; cost: StatedCost }[];
  createdStatedVehicles: { row: ClientDocumentRow; statement: StatedVehicle }[];
}

const APPROVED: TieVerdict = { outcome: 'approved', reasons: [], facts: [] };
const REFUSED = 'refused: ';

export function startCapitalRun(input: CapitalRunInput): CapitalRun {
  const documents: ClientDocumentRow[] = input.documents.map((d) => ({ ...d }));
  const files: ClientFileRow[] = input.files.map((f) => ({ ...f }));
  let view: ClientDocumentRow[] = [];
  let fileView: ClientFileRow[] = [];
  let fileById = new Map<string, ClientFileRow>();
  /** The run reads its rows again (plan.ts `reloadSnapshot`, `settleChecklistChanges`). */
  const reloadDocuments = (): void => {
    view = documents.map((d) => ({ ...d }));
  };
  const reloadFiles = (): void => {
    fileView = files.map((f) => ({ ...f }));
    fileById = new Map(fileView.map((f) => [f.id, f]));
  };

  const state: RunJudgeState = freshRunState();
  const checks: GateCheck[] = [];
  const changes = emptyChanges();
  const accepted: ParsedToolCall[] = [];
  const acceptedAt: { call: ParsedToolCall; at: number }[] = [];
  const refusals: { call: ToolCall | ParsedToolCall; reason: string; at: number }[] = [];
  const answers: JudgedRun['answers'] = [];
  const run: Pick<JudgedRun, 'teamQuestion' | 'documentFetch' | 'ending' | 'message' | 'reasoning'> = { teamQuestion: null, documentFetch: null, ending: 'none', message: null, reasoning: '' };
  let created = 0;
  let position = 0;

  const stored = (id: string) => documents.find((d) => d.id === id);
  const docName = (id: string) => view.find((d) => d.id === id)?.name;
  const fileName = (id: string) => fileById.get(id)?.filename;
  const newRow = (from: ClientDocumentRow, values: Partial<ClientDocumentRow>): ClientDocumentRow => {
    const row: ClientDocumentRow = { ...from, verification: null, replaced_by: null, ...values, id: `eval-row-${++created}` };
    documents.push(row);
    return row;
  };

  /** The run's changes so far: a further item of a row this run decided counts with that row, as it did when the calls were judged as one turn. */
  const noteResolution = (resolution: NormalizedChanges['resolutions'][number]): void => {
    changes.resolutions = [...changes.resolutions.filter((r) => r.documentId !== resolution.documentId), resolution.resolution === 'required' ? { ...resolution, instances: [...resolution.instances] } : resolution];
  };
  /** The items this run created, by the id of their row: a cost or vehicle details recorded on such a row in a later turn count as stated on the new item. */
  const createdItems = new Map<string, NormalizedChanges['addedInstances'][number]['instances'][number]>();
  const noteAddition = (addition: NormalizedChanges['addedInstances'][number], typeKey: string | null): void => {
    const opened = changes.resolutions.find((r) => r.resolution === 'required' && stored(r.documentId)?.type_key === typeKey);
    if (opened?.resolution === 'required') opened.instances.push(...addition.instances);
    else changes.addedInstances.push(addition);
  };

  /** The list calls of the turn (plan.ts `runChecklistUnits`): judged as units, the accepted units applied together in the fixed order. */
  const runChecklist = (calls: readonly ParsedToolCall[], ctx: DecisionContext, results: Map<ParsedToolCall, string>, turn: TurnChanges): void => {
    if (!calls.some((c) => isChecklistTool(c.name))) return;
    const judged = judgeChecklistUnits(calls, ctx, { changesBefore: state.changesBefore }, checks);
    for (const { call, reason } of judged.refused) results.set(call, `${REFUSED}${reason}`);
    const merged = judged.merged;
    const answer = (call: ParsedToolCall | undefined, detail: Record<string, unknown>): void => {
      if (call) results.set(call, toolResultText(call, detail));
    };
    const instanceNameOf = (rowId: string) => turn.createdWithFiles.find((c) => c.row.id === rowId)?.instanceName;
    const noteCreated = (rows: ClientDocumentRow[], instances: NormalizedChanges['addedInstances'][number]['instances'], anchorId: string): void => {
      rows.forEach((row, i) => {
        if (instances[i]) createdItems.set(row.id, instances[i]);
        turn.createdWithFiles.push({ row, fileIds: instances[i]?.fileIds ?? [], anchorId, instanceName: instances[i]?.name ?? row.name });
        const cost = instances[i]?.statedCost;
        if (cost) turn.createdStated.push({ row, cost });
        const vehicle = instances[i]?.statedVehicle;
        if (vehicle) turn.createdStatedVehicles.push({ row, statement: vehicle });
      });
    };

    // apply_resolutions (clientDocuments.resolveNotRequired / resolveRequired)
    for (const resolution of merged.resolutions) {
      const call = calls.find((c) => c.name === 'set_required' && c.args.document_id === resolution.documentId);
      const head = stored(resolution.documentId);
      if (resolution.resolution === 'not_required') {
        const applied = head?.status === 'unresolved';
        if (applied) {
          Object.assign(head, { status: 'not_required', resolution_evidence: resolution.evidence });
          turn.applied += 1;
          noteResolution(resolution);
        }
        answer(call, resolveDocumentDetail(call!, docName, { applied, evidence: resolution.evidence, createdNames: [], createdIds: [] }));
        continue;
      }
      if (!head || (head.status !== 'unresolved' && head.status !== 'not_required')) {
        answer(call, resolveDocumentDetail(call!, docName, { applied: false, evidence: resolution.evidence, createdNames: [], createdIds: [] }));
        continue;
      }
      const rowValues = (instance: (typeof resolution.instances)[number]): Partial<ClientDocumentRow> => ({
        name: instance.name,
        description: instance.description,
        status: instance.alreadyProvided ? 'claimed' : 'pending',
        paper_key: instance.paperKey ?? null,
        resolution_evidence: resolution.evidence,
      });
      Object.assign(head, rowValues(resolution.instances[0]!));
      const rows = [head, ...resolution.instances.slice(1).map((instance) => newRow(head, rowValues(instance)))];
      turn.applied += 1;
      noteCreated(rows, resolution.instances, resolution.documentId);
      noteResolution(resolution);
      answer(call, resolveDocumentDetail(call!, docName, { applied: true, evidence: resolution.evidence, createdNames: rows.map((r) => r.name), createdIds: rows.map((r) => r.id) }));
    }

    // apply_companies (clientDocuments.setCompanyName): the run reads its rows again afterwards.
    for (const setting of merged.setCompanies) {
      const call = calls.find((c) => c.name === 'set_company' && c.args.document_id === setting.documentId);
      const row = stored(setting.documentId);
      const applied = row?.status === 'pending';
      if (applied) {
        row.name = setting.newName;
        turn.applied += 1;
        changes.setCompanies.push(setting);
      }
      answer(call, setCompanyDetail(call!, { applied, ...setting }));
    }
    if (merged.setCompanies.length > 0) reloadDocuments();

    // apply_additions (clientDocuments.addInstances); the step of each add call is written with the files, below.
    for (const addition of merged.addedInstances) {
      const anchor = stored(addition.anchorDocumentId);
      if (!anchor || anchor.type_key === null || anchor.status === 'unresolved') continue;
      const rows = addition.instances.map((instance) =>
        newRow(anchor, {
          name: instance.name,
          description: instance.description,
          status: instance.alreadyProvided ? 'claimed' : 'pending',
          paper_key: instance.paperKey ?? null,
          resolution_evidence: addition.evidence,
        }),
      );
      turn.applied += 1;
      noteCreated(rows, addition.instances, addition.anchorDocumentId);
      noteAddition(addition, anchor.type_key);
    }

    // apply_retirements (clientDocuments.retire)
    const createdRows = turn.createdWithFiles.map((c) => c.row);
    const statedIds = new Set([...merged.statedCosts, ...merged.statedVehicles].map((s) => s.documentId));
    const statedRows = view.filter((d) => statedIds.has(d.id));
    for (const retirement of merged.retired) {
      const call = calls.find((c) => c.name === 'retire_document' && c.args.document_id === retirement.documentId);
      const replacedBy = replacementOfRetirement({ type_key: view.find((d) => d.id === retirement.documentId)?.type_key ?? null }, createdRows, statedRows);
      const row = stored(retirement.documentId);
      const applied = row !== undefined && ['pending', 'claimed', 'collected', 'approved'].includes(row.status);
      if (applied) {
        Object.assign(row, { status: 'retired', resolution_evidence: retirement.evidence, replaced_by: replacedBy });
        turn.applied += 1;
        changes.retired.push(retirement);
      }
      answer(call, retireDocumentDetail(call!, docName, { applied, evidence: retirement.evidence, replacedBy }));
    }

    // apply_stated_costs (clientDocuments.markStated): on existing rows and on the rows this turn created.
    const costTargets = [
      ...merged.statedCosts.map((c) => ({ documentId: c.documentId, cost: c as StatedCost, decision: c, call: calls.find((x) => x.name === 'state_cost' && x.args.document_id === c.documentId) })),
      ...turn.createdStated.map((c) => ({ documentId: c.row.id, cost: c.cost, decision: null, call: calls.find((x) => x.name === 'state_cost' && x.args.instance_name === instanceNameOf(c.row.id)) })),
    ];
    const costNames = new Map(turn.createdStated.map((c) => [c.row.id, c.row.name]));
    for (const { documentId, cost, decision, call } of costTargets) {
      const row = stored(documentId);
      const applied = row?.status === 'pending';
      if (applied) {
        Object.assign(row, { status: 'stated', resolution_evidence: { source: 'chat', message_id: cost.evidence.message_id, quote: cost.evidence.quote, amount: cost.amount, currency: cost.currency } });
        turn.applied += 1;
        const item = decision ? createdItems.get(documentId) : undefined;
        if (item) item.statedCost = cost;
        else if (decision) changes.statedCosts.push(decision);
      }
      answer(call, stateCostDetail(call!, (id) => docName(id) ?? costNames.get(id), { documentId, applied }));
    }

    // apply_vehicle_declarations (clientDocuments.markStatedVehicle)
    const vehicleTargets = [
      ...merged.statedVehicles.map((v) => ({
        documentId: v.documentId,
        statement: { facts: v.facts, evidence: v.evidence } as StatedVehicle,
        decision: v,
        previous: view.find((d) => d.id === v.documentId) ?? null,
        call: calls.find((x) => x.name === 'state_vehicle' && x.args.document_id === v.documentId),
      })),
      ...turn.createdStatedVehicles.map((c) => ({
        documentId: c.row.id,
        statement: c.statement,
        decision: null,
        previous: null,
        call: calls.find((x) => x.name === 'state_vehicle' && x.args.instance_name === instanceNameOf(c.row.id)),
      })),
    ];
    const vehicleNames = new Map(turn.createdStatedVehicles.map((c) => [c.row.id, c.row.name]));
    for (const target of vehicleTargets) {
      const evidence = mergeVehicleEvidence(
        target.previous ? vehicleEvidenceOf(target.previous.resolution_evidence, target.previous.paper_key) : null,
        { message_id: target.statement.evidence.message_id, quote: target.statement.evidence.quote },
        target.statement.facts,
      );
      const row = stored(target.documentId);
      const applied = row !== undefined && (row.status === 'pending' || row.status === 'stated');
      if (applied) {
        Object.assign(row, { status: 'stated', resolution_evidence: evidence });
        turn.applied += 1;
        const item = target.decision ? createdItems.get(target.documentId) : undefined;
        if (item) item.statedVehicle = target.statement;
        else if (target.decision) changes.statedVehicles.push(target.decision);
      }
      answer(
        target.call,
        stateVehicleDetail(target.call!, (id) => docName(id) ?? vehicleNames.get(id), {
          documentId: target.documentId,
          applied,
          factsLine: vehicleFactsLine(target.statement.facts),
          statementCount: evidence.statements.length,
        }),
      );
    }

    // settle_checklist_changes: the rows are read again, and the checks of the next turn see them.
    if (turn.applied > 0) {
      reloadDocuments();
      state.changesBefore = true;
    }
  };

  /** The step of every add call of the turn that was not refused (plan.ts `recordAddInstanceSteps`). */
  const addSteps = (calls: readonly ParsedToolCall[], results: Map<ParsedToolCall, string>, turn: TurnChanges, newRowFiles: ReturnType<typeof assignFilesToNewRows>): { call: ParsedToolCall; detail: Record<string, unknown> }[] => {
    const used = new Set<string>();
    const steps: { call: ParsedToolCall; detail: Record<string, unknown> }[] = [];
    for (const call of calls) {
      if (call.name !== 'add_instance' || results.get(call)?.startsWith(REFUSED)) continue;
      const made =
        turn.createdWithFiles.find((c) => !used.has(c.row.id) && c.anchorId === anchorIdOf(call) && c.instanceName === call.args.name) ??
        turn.createdWithFiles.find((c) => !used.has(c.row.id) && c.anchorId === anchorIdOf(call));
      if (made) used.add(made.row.id);
      steps.push({
        call,
        detail: addInstanceDetail(call, docName, fileName, {
          row: made ? { id: made.row.id, name: made.row.name, status: made.row.status } : null,
          evidence: null,
          acceptedFileIds: made ? newRowFiles.pairs.filter((p) => p.document_id === made.row.id).map((p) => p.file_id) : [],
          refused: made ? newRowFiles.refused.filter((r) => r.document_id === made.row.id) : [],
        }),
      });
    }
    return steps;
  };

  /** The file attaches of the turn (plan.ts `runTies`, `collectFiles`, `collectAndVerify`): the split per company, collect or claim, the links, the file check, the verdict on each call. */
  const runTies = (calls: readonly ParsedToolCall[], ctx: DecisionContext, results: Map<ParsedToolCall, string>, turn: TurnChanges): void => {
    const tieCalls = calls.filter((c) => c.name === 'tie_file' || c.name === 'mark_collected');
    if (tieCalls.length === 0 && !turn.createdWithFiles.some((c) => c.fileIds.length > 0)) {
      for (const step of addSteps(calls, results, turn, { pairs: [], refused: [] })) results.set(step.call, toolResultText(step.call, step.detail));
      return;
    }
    const decision = judgeTies(tieCalls, ctx);
    const pendingIds = new Set(view.filter((d) => d.status === 'pending').map((d) => d.id));
    const pendingBefore: ReadonlySet<string> = new Set(pendingIds);
    const documentIds = new Set(view.map((d) => d.id));
    const companyChecked = filterPairsByCompany(applicableFilePairs(decision.matched_files, fileById, documentIds), fileById, view);

    // split_items_by_company (clientDocuments.splitByCompany)
    const split = planCompanySplit(companyChecked.allowed, fileById, view);
    const splitPairs: { file_id: string; document_id: string }[] = [];
    const splitDetail: CompanySplitDetail = { renamed: [], created: [] };
    for (const documentId of new Set([...split.renames.map((r) => r.documentId), ...split.created.map((c) => c.fromDocumentId)])) {
      const siblings = split.created.filter((c) => c.fromDocumentId === documentId);
      const head = stored(documentId);
      if (!head || !['pending', 'claimed', 'collected'].includes(head.status)) {
        for (const c of siblings) for (const fileId of c.fileIds) splitPairs.push({ file_id: fileId, document_id: documentId });
        continue;
      }
      const rename = split.renames.find((r) => r.documentId === documentId);
      if (rename) {
        head.name = rename.newName;
        splitDetail.renamed.push(rename);
      }
      for (const c of siblings) {
        const row = newRow(head, { name: c.name, status: 'pending', resolution_evidence: c.evidence });
        for (const fileId of c.fileIds) splitPairs.push({ file_id: fileId, document_id: row.id });
        splitDetail.created.push({ documentId: row.id, name: row.name, fromDocumentId: documentId, fileId: c.evidence.file_id, employer: c.employer });
      }
    }
    if (split.renames.length > 0 || split.created.length > 0) reloadDocuments();
    const splitTouched = new Set([...splitDetail.renamed.map((r) => r.documentId), ...splitDetail.created.map((c) => c.documentId)]);
    for (const c of splitDetail.created) pendingIds.add(c.documentId);

    const newRowFiles = assignFilesToNewRows(turn.createdWithFiles, fileById);
    const proposedPairs = [...split.pairs, ...splitPairs, ...newRowFiles.pairs];
    const refusedTies = [...companyChecked.refused, ...newRowFiles.refused];
    const modelCollected = new Set(decision.collected_document_ids);
    const proposedCollected = [
      ...new Set([...decision.collected_document_ids, ...newRowFiles.pairs.map((p) => p.document_id), ...splitDetail.created.filter((c) => modelCollected.has(c.fromDocumentId)).map((c) => c.documentId)]),
    ];
    const rejectedFileByDocument = new Map(
      view.flatMap((d): [string, string][] => (d.status === 'pending' && d.verification?.['passed'] === false && typeof d.verification['file_id'] === 'string' ? [[d.id, d.verification['file_id']]] : [])),
    );
    const { newlyCollected, newlyClaimed, alreadyRejected } = decideCollectOrClaim({ markedIds: proposedCollected, pendingIds, pairs: proposedPairs, refusedTies, files: fileView, fileById, rejectedFileByDocument });
    // mark_collected, mark_claimed, link_files_to_documents
    for (const id of newlyCollected) {
      const row = stored(id);
      if (row && (row.status === 'pending' || row.status === 'claimed')) row.status = 'collected';
    }
    for (const id of newlyClaimed) {
      const row = stored(id);
      if (row?.status === 'pending') row.status = 'claimed';
    }
    for (const pair of proposedPairs) {
      const file = files.find((f) => f.id === pair.file_id);
      if (file && !isQuarantined(file)) file.client_document_id = pair.document_id;
    }
    const outcome = { newlyCollected, newlyClaimed, proposedPairs, refusedTies, splitDetail };
    const steps = [
      ...addSteps(calls, results, turn, newRowFiles),
      ...attributeCollectionOutcome(calls, outcome, { pendingIds: pendingBefore, documentIds, fileById, docName, fileName }),
    ];
    if (newlyCollected.length > 0 || newlyClaimed.length > 0 || proposedPairs.length > 0) state.tied = true;

    // The run's changes: the attaches the checks let through, as the model named them, and the rows it marked.
    const refusedPairs = new Set(companyChecked.refused.map((r) => `${r.file_id}>${r.document_id}`));
    changes.matched_files.push(...applicableFilePairs(decision.matched_files, fileById, documentIds).filter((p) => !refusedPairs.has(`${p.file_id}>${p.document_id}`)));
    changes.collected_document_ids.push(...decision.collected_document_ids);

    // verify (plan.ts `pickVerificationTargets`): the file check of the test case stands for the check of the content.
    const verdicts = new Map<string, TieVerdict>();
    for (const id of newlyCollected) {
      const tierA = [...fileView].reverse().find((f) => fileMatchesDocument(f, id));
      const paired = proposedPairs.find((m) => m.document_id === id);
      const fileId = splitTouched.has(id) ? (paired?.file_id ?? tierA?.id) : (tierA?.id ?? paired?.file_id);
      const row = stored(id);
      if (!fileId || !row) continue;
      const verdict = input.fileCheck?.(fileId, id) ?? APPROVED;
      verdicts.set(id, verdict);
      row.verification = { passed: verdict.outcome === 'approved', file_id: fileId, reasons: verdict.reasons };
      if (verdict.outcome === 'approved') row.status = 'approved';
      else if (verdict.outcome === 'reopened') row.status = 'pending';
    }
    reloadDocuments();
    reloadFiles();
    const verdictOf = (documentId: string | undefined): TieVerdict | null => {
      if (!documentId) return null;
      const checked = verdicts.get(documentId);
      if (checked) return checked;
      const doc = view.find((d) => d.id === documentId);
      const reasons = Array.isArray(doc?.verification?.['reasons']) ? (doc.verification['reasons'] as unknown[]).filter((x): x is string => typeof x === 'string') : [];
      if (doc?.status === 'claimed' && newlyClaimed.includes(documentId)) return { outcome: 'claimed', reasons: [], facts: [] };
      if (doc?.status === 'pending' && alreadyRejected.includes(documentId)) return { outcome: 'reopened', reasons, facts: [] };
      return null;
    };
    for (const { call, detail } of steps) {
      const documentId = typeof detail.endedUnderId === 'string' ? detail.endedUnderId : typeof detail.documentId === 'string' ? detail.documentId : undefined;
      results.set(call, tieResultText(detail, verdictOf(documentId), { outcome: toolResultText(call, detail) }));
    }
  };

  /** The calls of the turn that are neither list calls nor attaches, each judged against the state of the run at that moment, in the order of `executeTurn`. */
  const runOthers = (calls: readonly ParsedToolCall[], ctx: DecisionContext, results: Map<ParsedToolCall, string>): void => {
    const refuse = (call: ParsedToolCall, reason: string): void => void results.set(call, `${REFUSED}${reason}`);
    for (const call of calls.filter((c) => c.name === 'ask_team')) {
      const judged = judgeAskTeam(call, ctx, state);
      if (!judged.ok) {
        refuse(call, judged.refusal);
        continue;
      }
      run.teamQuestion = judged.value;
      state.asked = true;
      results.set(call, toolResultText(call, askTeamDetail(call, { questionId: 'eval-question', toName: 'the office', toEmail: '', toMatch: 'accountant', applied: true })));
    }
    // A reminder tool: this agent type has no fixed reminders, so the check of the tool refuses it.
    for (const call of calls.filter((c) => isReminderTool(c.name))) {
      const judged = judgeReminderTool(call, ctx, state);
      if (!judged.ok) refuse(call, judged.refusal);
    }
    for (const call of calls.filter((c) => c.name === 'document_fetch')) {
      const judged = judgeDocumentFetch(call, ctx, state);
      if (!judged.ok) {
        refuse(call, judged.refusal);
        continue;
      }
      run.documentFetch = judged.value;
      state.fetchSet = true;
      results.set(call, `noted: ${judged.value.action} on ${judged.value.provider} — applied together with this run's message`);
    }
    const end = (call: ParsedToolCall, ending: JudgedRun['ending'], reasoning: string, result: string): void => {
      run.ending = ending;
      run.reasoning = reasoning;
      state.endedBy = calledName(call);
      results.set(call, result);
    };
    for (const call of calls.filter((c) => isTerminalTool(c.name))) {
      if (call.name === 'send_whatsapp_text' || call.name === 'send_whatsapp_template') {
        const judged = judgeMessage(call, ctx, state);
        if (!judged.ok) {
          refuse(call, judged.refusal);
          continue;
        }
        run.message = judged.value;
        end(call, 'message', judged.value.reasoning, `scheduled ${judged.value.sendAt}`);
      } else if (call.name === 'ask_next_questionnaire_question') {
        const judged = judgeAskNext(call, ctx, state);
        if (!judged.ok) refuse(call, judged.refusal);
        else end(call, 'question', judged.value.reasoning, 'asked');
      } else if (call.name === 'goal_complete') {
        const live = {
          hasDocuments: view.length > 0,
          allSettled: isListSettled(view),
          unsettled: view.filter((d) => !isSettledStatus(d.status)).map((d) => d.name),
          ...questionnaireGoalState(ctx.questionnaire),
        };
        const judged = judgeGoalComplete(call, live, state, ctx.tools);
        if (!judged.ok) refuse(call, judged.refusal);
        else end(call, 'goal_complete', judged.value.reasoning, 'goal completed (every row settled)');
      } else if (call.name === 'client_declined') {
        const judged = judgeDecline(call, state);
        if (!judged.ok) refuse(call, judged.refusal);
        else end(call, 'client_declined', judged.value.reasoning, 'the client declined: the decline routine answers and pauses');
      } else {
        const judged = judgeWait(call, state, input.trigger ?? null);
        if (!judged.ok) refuse(call, judged.refusal);
        else end(call, 'wait', judged.value.reason, toolResultText(call, waitDetail(call, { reason: judged.value.reason })));
      }
    }
  };

  reloadDocuments();
  reloadFiles();

  return {
    step(rawCalls) {
      const ctx: DecisionContext = { ...input.ctx, intake: input.intakeOf(view, fileView) };
      const { accepted: parsed, faults } = parseTurnCalls(rawCalls, ctx);
      const calls = inExecutionOrder(parsed);
      const outputs = new Map<number, string>();
      const results = new Map<ParsedToolCall, string>();
      for (const f of faults) {
        outputs.set(f.index, `${REFUSED}${f.reason}`);
        refusals.push({ call: f.call, reason: f.reason, at: position++ });
      }
      if (state.endedBy) {
        const afterEnding = runNothingAfterEnding(state.endedBy) ?? '';
        for (const call of calls) results.set(call, `${REFUSED}${afterEnding}`);
      } else {
        const turn: TurnChanges = { applied: 0, createdWithFiles: [], createdStated: [], createdStatedVehicles: [] };
        // An answer to a question: this agent type has no questions, so the check of the tool refuses it.
        for (const call of calls.filter((c) => c.name === 'record_answer')) {
          const judged = judgeRecordAnswer(call, ctx, state, new Set(answers.map((a) => a.questionKey)));
          if (judged.ok) answers.push(judged.value);
          else results.set(call, `${REFUSED}${judged.refusal}`);
        }
        runChecklist(calls, ctx, results, turn);
        runTies(calls, ctx, results, turn);
        runOthers(calls, ctx, results);
      }
      for (const call of calls) {
        const result = results.get(call) ?? 'done';
        if (result.startsWith(REFUSED)) refusals.push({ call, reason: result.slice(REFUSED.length), at: position++ });
        else {
          accepted.push(call);
          acceptedAt.push({ call, at: position++ });
        }
        outputs.set(call.index ?? -1, result);
      }
      return {
        results: rawCalls.map((c, i) => ({ ...(c.id !== undefined ? { id: c.id } : {}), name: c.name, output: outputs.get(i) ?? 'done' })),
        ended: state.endedBy !== null,
      };
    },
    outcome() {
      const corrected = refusals.filter((r) => isCorrected(r, acceptedAt));
      return {
        accepted,
        refusals: refusals.filter((r) => !corrected.includes(r)).map(({ call, reason }) => ({ call: call as ToolCall, reason })),
        correctedRefusals: corrected.map(({ call, reason }) => ({ call: call as ToolCall, reason })),
        checks,
        changes,
        answers,
        ...run,
        futureReminder: input.ctx.fixedReminders?.next ?? null,
        weeklyStopped: null,
        documents,
      };
    },
  };
}
