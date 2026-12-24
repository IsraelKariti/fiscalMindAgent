import { evidenceQuote, type ApprovedFileEvidence, type EvidenceRef } from './decisionSchema.js';
import { calledName, type ParsedToolCall } from './decisionTools.js';
import type { RetirementReplacement } from '../../db/types.js';
import { TIE_REFUSAL_ADVICE, type RefusedTie, type TieRefusal } from './fileTies.js';
import { applicableFilePairs, isQuarantined } from '../shared/fileEvidence.js';
import type { ClientFileRow } from '../../db/types.js';
import type { ReminderStep } from './decisionJudge.js';

/**
 * The audit detail of each tool-call step the planner records (plan.ts,
 * openspec `conversation-trace`): one step per call of every turn, accepted
 * or refused, named after the tool, carrying the call's parameters (every
 * document and file id next to its name), the outcome of its execution and
 * the result text the model was answered with. Pure builders so the shape the
 * trace modal reads is pinned by a test. `reason` is the short outcome line
 * the trace row shows beside the step name.
 */

/** Resolves a document or file id to its display name; the id itself when unknown. */
export type NameLookup = (id: string) => string | null | undefined;

const named = (lookup: NameLookup, id: string): string => lookup(id) ?? id;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** The call's own evidence as the trace shows it: the client's quote, or the file the planner cited instead. */
export function callEvidence(args: Record<string, unknown>): { quote?: string; messageId?: string; provenByFileId?: string } {
  const out: { quote?: string; messageId?: string; provenByFileId?: string } = {};
  if (str(args.evidence_quote) !== '') out.quote = str(args.evidence_quote);
  if (str(args.evidence_message_id) !== '') out.messageId = str(args.evidence_message_id);
  if (str(args.proven_by_file_id) !== '') out.provenByFileId = str(args.proven_by_file_id);
  return out;
}

/**
 * What an addition, resolution or retirement rested on after validation: the
 * client's quote, or the approved property paper / self-evident file the
 * planner cited instead — then `quote` names the file and the proven fact.
 */
export function evidenceDetail(evidence: EvidenceRef): { quote: string; provenByFileId?: string } {
  const quote = evidenceQuote(evidence);
  if (quote !== null) return { quote };
  if ('source' in evidence && evidence.source === 'self_evident_file') {
    const who = evidence.matched === 'client' ? 'על שם הלקוח' : 'על שם בן/בת הזוג';
    const employer = evidence.employer ? `, מעסיק ${evidence.employer}` : '';
    return { quote: `נוצר מקובץ ${who} (${evidence.issuer}${employer})`, provenByFileId: evidence.file_id };
  }
  const file = evidence as ApprovedFileEvidence;
  const fact = file.fact === 'seller_private' ? 'המוכר אדם פרטי' : 'המוכר קבלן / חברה';
  return { quote: `הוכח בקובץ שאושר (${fact})`, provenByFileId: file.file_id };
}

/** The header every tool step carries: the tool and, for a continued answer, the turn that made the call. */
export function toolHeader(call: ParsedToolCall): { tool: string; turn?: number } {
  return { tool: calledName(call), ...(call.turn !== undefined ? { turn: call.turn } : {}) };
}

export function resolveDocumentDetail(
  call: ParsedToolCall,
  docName: NameLookup,
  outcome: { applied: boolean; evidence: EvidenceRef | null; createdNames: string[]; createdIds?: string[] },
) {
  const id = str(call.args.document_id);
  // A tool that only ever marks a line as not required has no such parameter (openspec `annual-report-planner-tools`).
  const resolution = str(call.args.resolution) || 'not_required';
  const created = outcome.createdNames;
  const createdIds = outcome.createdIds ?? [];
  return {
    ...toolHeader(call),
    documentId: id,
    name: named(docName, id),
    resolution,
    ...(outcome.evidence ? evidenceDetail(outcome.evidence) : callEvidence(call.args)),
    ...(created.length > 0 ? { instances: created } : {}),
    ...(createdIds.length > 0 ? { instanceIds: createdIds } : {}),
    applied: outcome.applied,
    reason: outcome.applied ? `resolved ${resolution}${created.length > 0 ? ` · ${created.length} rows` : ''}` : 'no change: the row could not be resolved',
  };
}

/** The line an addition names: `anchor_document_id`, or `document_id` for a type whose tool calls it so. */
export const anchorIdOf = (call: ParsedToolCall): string => str(call.args.anchor_document_id) || str(call.args.document_id);

export function addInstanceDetail(
  call: ParsedToolCall,
  docName: NameLookup,
  fileName: NameLookup,
  outcome: {
    row: { id: string; name: string; status: string } | null;
    evidence: EvidenceRef | null;
    acceptedFileIds: readonly string[];
    refused: readonly RefusedTie[];
  },
) {
  const anchorId = anchorIdOf(call);
  const instanceName = str(call.args.name);
  const namedFiles = strs(call.args.file_ids);
  const row = outcome.row;
  const accepted = outcome.acceptedFileIds.map((id) => named(fileName, id));
  const refused = outcome.refused.map((r) => `${named(fileName, r.file_id)} (${r.reason})`);
  const claimed = row?.status === 'claimed';
  return {
    ...toolHeader(call),
    anchorId,
    anchorName: named(docName, anchorId),
    instanceName,
    ...(str(call.args.description) !== '' ? { description: str(call.args.description) } : {}),
    alreadyProvided: Boolean(call.args.already_provided),
    ...(str(call.args.paper_key) !== '' ? { paperKey: str(call.args.paper_key) } : {}),
    ...(outcome.evidence ? evidenceDetail(outcome.evidence) : callEvidence(call.args)),
    ...(namedFiles.length > 0 ? { fileIds: namedFiles, fileNames: namedFiles.map((id) => named(fileName, id)) } : {}),
    ...(row ? { documentId: row.id, name: row.name, status: row.status } : {}),
    ...(accepted.length > 0 ? { acceptedFiles: accepted } : {}),
    ...(refused.length > 0 ? { refusedFiles: refused } : {}),
    applied: row !== null,
    reason: row
      ? `created "${row.name}"${claimed ? ' · claimed' : ''}${accepted.length > 0 ? ` · ${accepted.length} file${accepted.length === 1 ? '' : 's'}` : ''}${refused.length > 0 ? ` · ${refused.length} refused` : ''}`
      : 'no change: the row was not created',
  };
}

/** `replacedBy`: what replaced the row — other documents or the client's declaration (openspec `retired-by-declaration-tab`). */
export function retireDocumentDetail(
  call: ParsedToolCall,
  docName: NameLookup,
  outcome: { applied: boolean; evidence: EvidenceRef | null; replacedBy: RetirementReplacement },
) {
  const id = str(call.args.document_id);
  const replacement = outcome.replacedBy === 'client_declaration' ? "the client's declaration" : 'other documents';
  return {
    ...toolHeader(call),
    documentId: id,
    name: named(docName, id),
    ...(outcome.evidence ? evidenceDetail(outcome.evidence) : callEvidence(call.args)),
    replacedBy: outcome.replacedBy,
    applied: outcome.applied,
    reason: outcome.applied ? `retired · replaced by ${replacement}` : 'no change: the row could not be retired',
  };
}

/**
 * `set_company` (openspec `item-company-clarification`): the row's old and new
 * name, the company as the client named it, the table key it identified (or
 * "not in table"), the quote, and whether the rename landed.
 */
export function setCompanyDetail(
  call: ParsedToolCall,
  outcome: { applied: boolean; oldName: string; newName: string; companyKey: string | null; evidence: EvidenceRef },
) {
  const id = str(call.args.document_id);
  return {
    ...toolHeader(call),
    documentId: id,
    name: outcome.oldName,
    newName: outcome.newName,
    company: str(call.args.company),
    companyKey: outcome.companyKey ?? 'not in table',
    ...evidenceDetail(outcome.evidence),
    applied: outcome.applied,
    reason: outcome.applied ? `renamed "${outcome.oldName}" → "${outcome.newName}"` : 'no change: the row is no longer pending',
  };
}

export function stateCostDetail(call: ParsedToolCall, docName: NameLookup, outcome: { documentId: string | null; applied: boolean }) {
  const amount = typeof call.args.amount === 'number' ? call.args.amount : Number(call.args.amount);
  const currency = str(call.args.currency);
  const instanceName = str(call.args.instance_name);
  const id = outcome.documentId ?? str(call.args.document_id);
  return {
    ...toolHeader(call),
    documentId: id,
    name: named(docName, id),
    ...(instanceName !== '' ? { instanceName } : {}),
    amount,
    currency,
    ...callEvidence(call.args),
    applied: outcome.applied,
    reason: outcome.applied ? `stated ${amount.toLocaleString('en-US')} ${currency}`.trim() : 'no change: the row could not be marked stated',
  };
}

export function stateVehicleDetail(
  call: ParsedToolCall,
  docName: NameLookup,
  outcome: { documentId: string | null; applied: boolean; factsLine: string; statementCount: number },
) {
  const instanceName = str(call.args.instance_name);
  const id = outcome.documentId ?? str(call.args.document_id);
  return {
    ...toolHeader(call),
    documentId: id,
    name: named(docName, id),
    ...(instanceName !== '' ? { instanceName } : {}),
    factsLine: outcome.factsLine,
    statementCount: outcome.statementCount,
    ...callEvidence(call.args),
    applied: outcome.applied,
    reason: outcome.applied ? `stated: ${outcome.factsLine}` : 'no change: the row could not be marked stated',
  };
}

/** What the collect step decided and did, as plan.ts collects it: the input of the per-call attribution. */
export interface CollectionResult {
  newlyCollected: readonly string[];
  newlyClaimed: readonly string[];
  /** Every file-to-document pair that was linked, already re-pointed at the rows the split created. */
  proposedPairs: readonly { file_id: string; document_id: string }[];
  refusedTies: readonly RefusedTie[];
  splitDetail: CompanySplitDetail;
}

/** What the per-company split of this cycle did (openspec `unlisted-files`), as plan.ts collects it. */
export interface CompanySplitDetail {
  renamed: { documentId: string; oldName: string; newName: string }[];
  /** `employer` is set for a row the employer stage made (a fund of one company divided per employer). */
  created: { documentId: string; name: string; fromDocumentId: string; fileId: string; employer?: string | null }[];
}

export type TieOutcome = 'tied' | 'repointed' | 'refused' | 'ignored' | 'dropped';
export type CollectOutcome = 'collected' | 'claimed' | 'pending' | 'unchanged';

export interface AttributedToolStep {
  call: ParsedToolCall;
  detail: Record<string, unknown>;
  target: { type: string; id: string };
}

/**
 * The outcome of every `tie_file` and `mark_collected` call of the answer, in
 * call order, read off the group computation of the collect step: a tie is
 * tied (under the row it named, or re-pointed to the sibling the split created
 * for its file), refused by code with the reason, ignored before the checks
 * (unknown file or document, quarantined file, split parent), or dropped by a
 * write race; a collection mark became collected, claimed (no file proves
 * it), stayed pending (its tie was refused, or nothing proved it), changed
 * nothing (the row was not pending).
 */
export function attributeCollectionOutcome(
  calls: readonly ParsedToolCall[],
  result: CollectionResult,
  ctx: {
    /** The rows that were pending before this cycle's split. */
    pendingIds: ReadonlySet<string>;
    /** The rows that existed before this cycle's split. */
    documentIds: ReadonlySet<string>;
    fileById: ReadonlyMap<string, ClientFileRow>;
    docName: NameLookup;
    fileName: NameLookup;
  },
): AttributedToolStep[] {
  const steps: AttributedToolStep[] = [];
  for (const call of calls) {
    if (call.name === 'tie_file') {
      const fileId = str(call.args.file_id);
      const documentId = str(call.args.document_id);
      const base = {
        ...toolHeader(call),
        fileId,
        fileName: named(ctx.fileName, fileId),
        documentId,
        name: named(ctx.docName, documentId),
        ...callEvidence(call.args),
      };
      const file = ctx.fileById.get(fileId);
      const applicable = applicableFilePairs([{ file_id: fileId, document_id: documentId }], ctx.fileById, ctx.documentIds).length > 0;
      let detail: Record<string, unknown>;
      if (!applicable || (file && isQuarantined(file))) {
        const why = !file ? 'unknown file' : !ctx.documentIds.has(documentId) ? 'unknown document' : isQuarantined(file) ? 'file quarantined' : 'split parent';
        detail = { ...base, outcome: 'ignored' satisfies TieOutcome, reason: `ignored: ${why}` };
      } else {
        const refused = result.refusedTies.find((r) => r.file_id === fileId && r.document_id === documentId);
        const pair = refused ? undefined : result.proposedPairs.find((p) => p.file_id === fileId);
        if (refused) {
          detail = { ...base, outcome: 'refused' satisfies TieOutcome, refusal: refused.reason, reason: `refused: ${refused.reason}` };
        } else if (!pair) {
          detail = { ...base, outcome: 'dropped' satisfies TieOutcome, reason: 'dropped: the row changed under the cycle' };
        } else {
          const endedUnderName = named(ctx.docName, pair.document_id);
          const rename = result.splitDetail.renamed.find((r) => r.documentId === documentId);
          const created = result.splitDetail.created.filter((c) => c.fileId === fileId);
          const repointed = pair.document_id !== documentId;
          detail = {
            ...base,
            outcome: (repointed ? 'repointed' : 'tied') satisfies TieOutcome,
            endedUnderId: pair.document_id,
            endedUnderName,
            ...(rename ? { renamedFrom: rename.oldName, renamedTo: rename.newName } : {}),
            ...(created.length > 0
              ? { created: created.map((c) => `${c.name} ← ${named(ctx.fileName, c.fileId)}${c.employer ? ` (${c.employer})` : ''}`) }
              : {}),
            reason: repointed ? `tied → ${endedUnderName}` : rename ? `tied · renamed → ${rename.newName}` : 'tied',
          };
        }
      }
      steps.push({ call, detail, target: { type: 'document_file', id: fileId } });
    } else if (call.name === 'mark_collected') {
      const documentId = str(call.args.document_id);
      const base = { ...toolHeader(call), documentId, name: named(ctx.docName, documentId) };
      let outcome: CollectOutcome;
      let reason: string;
      if (!ctx.pendingIds.has(documentId)) {
        outcome = 'unchanged';
        reason = ctx.documentIds.has(documentId) ? 'no change: the row was not pending' : 'no change: unknown document';
      } else if (result.newlyCollected.includes(documentId)) {
        outcome = 'collected';
        reason = 'collected';
      } else if (result.newlyClaimed.includes(documentId)) {
        outcome = 'claimed';
        reason = 'claimed: no file proves it, waits for the accountant';
      } else if (result.refusedTies.some((r) => r.document_id === documentId)) {
        outcome = 'pending';
        reason = 'pending: its file tie was refused';
      } else {
        outcome = 'pending';
        reason = 'pending: no file proves it';
      }
      // Siblings the split created from this row are collected when it was.
      const also = result.splitDetail.created
        .filter((c) => c.fromDocumentId === documentId && result.newlyCollected.includes(c.documentId))
        .map((c) => c.name);
      steps.push({
        call,
        detail: { ...base, outcome, ...(also.length > 0 ? { alsoCollected: also } : {}), reason },
        target: { type: 'client_document', id: documentId },
      });
    }
  }
  return steps;
}

export function sendMessageDetail(
  call: ParsedToolCall,
  outcome: {
    messageId: string;
    sendAt: string;
    requestedSendAt: string;
    requested: 'asap' | 'time';
    rolled: boolean;
    chars: number;
    templateName?: string | null;
  },
) {
  const template = call.name === 'send_whatsapp_template';
  return {
    ...toolHeader(call),
    draftId: outcome.messageId,
    channel: 'whatsapp',
    kind: template ? 'template' : 'freeform',
    ...(template
      ? { templateId: str(call.args.template_id), ...(outcome.templateName ? { templateName: outcome.templateName } : {}), variables: strs(call.args.variables) }
      : {}),
    send_at: outcome.sendAt,
    requestedSendAt: outcome.requestedSendAt,
    requested: outcome.requested,
    rolled: outcome.rolled,
    chars: outcome.chars,
    reason: `scheduled ${outcome.sendAt}${outcome.rolled ? ' (rolled off a weekend / chag)' : outcome.requested === 'asap' ? ' (asap)' : ''}`,
  };
}

/** The result of a recorded intake answer (openspec `intake-questions`): what was stored, and the questions still open. */
export function recordedAnswerText(questionKey: string, replaced: boolean, left: readonly string[]): string {
  return `recorded: ${questionKey}${replaced ? ' (replaced the earlier answer)' : ''} — ${left.length > 0 ? `still unanswered: ${left.join(', ')}` : 'every intake question is answered'}`;
}

/** The result of an approval of the summary in words (openspec `questionnaire-conversation`): the model sees the list as the answers left it. */
export function summaryApprovedText(notRequired: readonly string[]): string {
  return `the summary is approved and a fixed thank-you message was sent · marked as not required from the answers: ${notRequired.length > 0 ? notRequired.join(', ') : 'none'}`;
}

/** The `ask_team` step (openspec `team-questions`): the question, the reason, the addressee and the stored question's id. */
export function askTeamDetail(
  call: ParsedToolCall,
  outcome: { questionId: string | null; toName: string; toEmail: string; toMatch: 'accountant' | 'staff'; applied: boolean; reason?: string },
) {
  return {
    ...toolHeader(call),
    question: str(call.args.question),
    why: str(call.args.why),
    ...(str(call.args.evidence_message_id) !== '' ? { messageId: str(call.args.evidence_message_id) } : {}),
    ...(outcome.questionId ? { questionId: outcome.questionId } : {}),
    to: outcome.toName,
    toEmail: outcome.toEmail,
    toMatch: outcome.toMatch,
    applied: outcome.applied,
    reason: outcome.applied ? `asked ${outcome.toName} (${outcome.toMatch})` : (outcome.reason ?? 'not asked'),
  };
}

/** The step of a reminder tool (openspec `weekly-reminder`): the agent's reason, and when the future reminder leaves (`label` = the local time). */
export function reminderToolDetail(call: ParsedToolCall, step: ReminderStep, label: string | null) {
  const outcome =
    step.kind === 'create'
      ? `a reminder is set for ${label}; no weekly reminder goes out before it`
      : step.kind === 'remove'
        ? 'the future reminder is removed; the weekly reminder applies again'
        : 'the weekly reminders are stopped until the office question is closed or your next run starts';
  return {
    ...toolHeader(call),
    ...(step.kind === 'create' ? { remind_at: label } : {}),
    why: step.kind === 'create' ? step.next.reason : step.reason,
    applied: true,
    reason: outcome,
  };
}

/** The `wait` step (openspec `wait-for-team-answer`): the agent's reason, and that nothing was scheduled — or, for a type with fixed reminders, that they go on. */
export function waitDetail(call: ParsedToolCall, outcome: { reason: string; fixedReminders?: boolean }) {
  return {
    ...toolHeader(call),
    reasoning: outcome.reason,
    applied: true,
    reason: outcome.fixedReminders
      ? 'no message: nothing needs an answer; the reminders stay as they are set'
      : 'waiting: no message, nothing scheduled — the next run starts when the client writes or the office acts',
  };
}

export function documentFetchDetail(call: ParsedToolCall, outcome: { applied: boolean; provider: string | null; documentKeys: readonly string[] | null; messageId: string | null }) {
  const action = str(call.args.action);
  return {
    ...toolHeader(call),
    action,
    provider: outcome.provider ?? str(call.args.provider),
    documentKeys: outcome.documentKeys ?? strs(call.args.document_keys),
    ...(outcome.messageId ? { draftId: outcome.messageId } : {}),
    applied: outcome.applied,
    reason: outcome.applied ? `${action} applied` : `${action}: no fetch context for this provider`,
  };
}

/**
 * How a planner run ended (openspec `conversation-trace`, "The conclude step
 * records the decision and what the cycle did with it"): written by code at
 * the end of every run, never by a model call. `decision` keeps the legacy
 * key the trace reads (follow_up / goal_complete / client_declined / wait / failed).
 */
export type RunEnding =
  | { kind: 'message'; messageId: string; sendAt: string; reasoning: string; turns: number }
  | { kind: 'goal_complete'; reasoning: string; turns: number }
  | { kind: 'client_declined'; reasoning: string; turns: number }
  | { kind: 'wait'; reasoning: string; turns: number }
  | { kind: 'failed'; why: 'no_ending' | 'cap'; turns: number };

export function concludeDetail(ending: RunEnding) {
  const base = { tool: 'conclude', ended_by: ending.kind, turns: ending.turns };
  const turns = `${ending.turns} turn${ending.turns === 1 ? '' : 's'}`;
  switch (ending.kind) {
    case 'message':
      return { ...base, decision: 'follow_up', reasoning: ending.reasoning, draftId: ending.messageId, send_at: ending.sendAt, reason: `message scheduled for ${ending.sendAt} · ${turns}` };
    case 'goal_complete':
      return { ...base, decision: 'goal_complete', reasoning: ending.reasoning, reason: `goal completed (every row settled) · ${turns}` };
    case 'client_declined':
      return { ...base, decision: 'client_declined', reasoning: ending.reasoning, reason: `the client declined: the decline routine answers and pauses · ${turns}` };
    case 'wait':
      return { ...base, decision: 'wait', reasoning: ending.reasoning, reason: `waiting: no message, nothing scheduled · ${turns}` };
    case 'failed':
      return {
        ...base,
        decision: 'failed',
        applied: false,
        reason: ending.why === 'cap' ? `failed: ${turns} without an ending (the turn cap)` : `failed: no ending after ${turns} (two turns without a tool call)`,
      };
  }
}

/**
 * The result text a call is answered with (openspec `planner-answer-tools`,
 * "answered with its result"): the step's outcome line in plain words, plus
 * the id of a row the call created so a later turn can name it.
 */
export function toolResultText(call: ParsedToolCall, detail: Record<string, unknown>): string {
  const refusedTie = refusedTieResult(detail);
  if (refusedTie) return refusedTie;
  const reason = str(detail.reason) || (detail.applied === false ? 'no change' : 'done');
  if (call.name === 'add_instance') {
    // The files of the call that were not attached, each with its code and the sentence of the code.
    const refusedFiles = Array.isArray(detail.refusedFiles) ? (detail.refusedFiles as unknown[]).map(String) : [];
    const refusedNote = refusedFiles.length > 0 ? ` · files not attached: ${refusedFiles.map((line) => line.replace(/\(([a-z_]+)\)$/, (_all, code: string) => `(${refusedTieLine(code)})`)).join('; ')}` : '';
    if (str(detail.documentId) !== '') return `${reason} — document id ${str(detail.documentId)}${refusedNote}`;
    return `${reason}${refusedNote}`;
  }
  if (call.name === 'set_required' && Array.isArray(detail.instanceIds) && detail.instanceIds.length > 0) {
    return `${reason} — document ids ${(detail.instanceIds as unknown[]).map(String).join(', ')}`;
  }
  return reason;
}

/** A code of a refused file attach as the model receives it: the code, then its sentence (fileTies.ts, `TIE_REFUSAL_ADVICE`). */
export function refusedTieLine(code: string): string {
  return Object.hasOwn(TIE_REFUSAL_ADVICE, code) ? `${code} — ${TIE_REFUSAL_ADVICE[code as TieRefusal]}` : code;
}

/** The result text of a file attach the checks refused; null for any other step. The step itself keeps the code alone (`refusal`, `reason`). */
function refusedTieResult(detail: Record<string, unknown>): string | null {
  return detail.outcome === 'refused' && str(detail.refusal) !== '' ? `refused: ${refusedTieLine(str(detail.refusal))}` : null;
}

/** A call the gate refused: its step says so, with the refusal as outcome and as the result the model was given. */
export function refusedDetail(call: ParsedToolCall, refusal: string, nameOf: NameLookup) {
  const ids: Record<string, string> = {};
  const put = (key: string, idKey: string, nameKey: string) => {
    const v = str(call.args[key]);
    if (v === '') return;
    ids[idKey] = v;
    const name = nameOf(v);
    if (name) ids[nameKey] = name;
  };
  put('document_id', 'documentId', 'name');
  put('anchor_document_id', 'anchorId', 'anchorName');
  put('file_id', 'fileId', 'fileName');
  return { ...toolHeader(call), ...ids, ...callEvidence(call.args), applied: false, refused: true, refusal, reason: `refused: ${refusal}`, result: `refused: ${refusal}` };
}

/** The verdict of a tied document as plan.ts reads it off the verified row. */
export interface TieVerdict {
  outcome: 'approved' | 'reopened' | 'stalled' | 'skipped' | 'error' | 'claimed' | 'none';
  /** Our own Hebrew check reasons (client_documents.verification.reasons). */
  reasons: string[];
  /** What the check read, for an approved document: the `observed` of the as_of_date and type_fields checks. */
  facts: string[];
}

/**
 * The result text of a tie (openspec `planner-answer-tools`, "A file tie is
 * verified before the model continues"): the tie outcome line, then the
 * verdict — approved with the facts read, rejected with every reason, claimed,
 * or received and not yet checked.
 */
export function tieResultText(
  detail: Record<string, unknown>,
  verdict: TieVerdict | null,
  /** `outcome` = the line before the verdict, when it says more than the step's reason; `advice: false` = the next step is added apart (nextStep.ts). */
  opts: { outcome?: string; advice?: boolean } = {},
): string {
  const outcome = opts.outcome ?? refusedTieResult(detail) ?? (str(detail.reason) || 'done');
  if (!verdict || verdict.outcome === 'none') return outcome;
  const reasons = verdict.reasons.filter((r) => r.trim() !== '').join('; ');
  switch (verdict.outcome) {
    case 'approved':
      return `${outcome} · verification: APPROVED — the document is closed${verdict.facts.length > 0 ? ` (${verdict.facts.join(' | ')})` : ''}`;
    case 'reopened':
      return `${outcome} · verification: REJECTED${reasons ? `: ${reasons}` : ''} — the row is pending again; this file does NOT count as received${opts.advice === false ? '' : ': tell the client what was wrong and ask for a corrected document'}`;
    case 'stalled':
      return `${outcome} · verification: HANDED TO THE OFFICE${reasons ? `: ${reasons}` : ''} — the automatic check could not approve it; the office will check it, do not ask for it again`;
    case 'claimed':
      return `${outcome} · no file: the document waits for the accountant as claimed`;
    default:
      return `${outcome} · verification: NOT CHECKED YET — the file is received, the automatic check could not run; do not call it approved or rejected`;
  }
}
