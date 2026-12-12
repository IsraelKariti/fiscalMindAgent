/**
 * The pure rules of "reply after verification" (openspec `verification-reply`):
 * a collecting answer (decision 'collect', decisionSchema.ts) carries no
 * message; the just-collected documents are verified as one batch, and one
 * follow-up planning cycle writes the reply. No I/O here — verifyDocument.ts
 * binds it.
 */

import type { ClientDocumentRow, ClientFileRow } from '../../db/types.js';
import type { VerificationResultPromptInput } from './prompt.js';
import { provenFactsLine, provenFactsOf } from './provenFacts.js';

/** 'skipped' = no verdict was reached (kill switch, row no longer collected, already stalled, extraction hiccup). */
export type VerificationOutcome = 'approved' | 'reopened' | 'stalled' | 'skipped';

export interface VerificationTarget {
  documentId: string;
  fileId: string;
  /**
   * More files of the same document (a website fetch may bring several files
   * for one item): checked after `fileId`, in order, until one passes.
   */
  otherFileIds?: readonly string[];
}

/** One file's check: a verdict (passed or not), or no verdict with the reason it ended. */
export type FileCheck<V> = { verdict: V; passed: boolean } | { verdict: null; outcome: 'stalled' | 'skipped' };

/** The file that decides a document, with its verdict — or no verdict at all. */
export type FilesDecision<V> = { fileId: string; verdict: V } | { fileId: string; verdict: null; outcome: 'stalled' | 'skipped' };

/**
 * Several files, one document: the files are checked one after the other and
 * the first that passes decides (the rest are not read). When none passes, the
 * first failed file decides. A file that stalls the document ends the checks;
 * a file with no verdict (a read hiccup) is passed over.
 */
export async function decideAcrossFiles<V>(
  fileIds: readonly string[],
  checkOne: (fileId: string) => Promise<FileCheck<V>>,
): Promise<FilesDecision<V>> {
  let firstFailed: { fileId: string; verdict: V } | null = null;
  for (const fileId of fileIds) {
    const check = await checkOne(fileId);
    if ('outcome' in check) {
      if (check.outcome === 'stalled') return { fileId, verdict: null, outcome: 'stalled' };
      continue;
    }
    if (check.passed) return { fileId, verdict: check.verdict };
    firstFailed ??= { fileId, verdict: check.verdict };
  }
  return firstFailed ?? { fileId: fileIds[0] ?? '', verdict: null, outcome: 'skipped' };
}

export interface VerificationResult {
  documentId: string;
  /** The file that decided the outcome. */
  fileId: string;
  /** 'error' = the verification threw; it never blocks the rest of the batch or the reply. */
  outcome: VerificationOutcome | 'error';
}

/** Verifies the targets one after the other; one throwing target does not stop the batch. */
export async function runVerificationBatch(
  targets: readonly VerificationTarget[],
  /** Returns the outcome, or the outcome with the file that decided it (several files for one document). */
  verifyOne: (target: VerificationTarget) => Promise<VerificationOutcome | { outcome: VerificationOutcome; fileId: string }>,
  hooks: {
    beforeEach?: (target: VerificationTarget) => Promise<void>;
    onError?: (target: VerificationTarget, err: unknown) => void;
    /** An error that ends the whole batch instead of marking one target 'error' (a provider outage hold: nothing can be verified now). */
    abortOn?: (err: unknown) => boolean;
  } = {},
): Promise<VerificationResult[]> {
  const results: VerificationResult[] = [];
  for (const target of targets) {
    const { documentId, fileId } = target;
    try {
      await hooks.beforeEach?.(target);
      const verified = await verifyOne(target);
      results.push(typeof verified === 'string' ? { documentId, fileId, outcome: verified } : { documentId, ...verified });
    } catch (err) {
      if (hooks.abortOn?.(err)) throw err;
      hooks.onError?.(target, err);
      results.push({ documentId, fileId, outcome: 'error' });
    }
  }
  return results;
}

/** How many results the planner's input lists at most (the most recent ones). */
export const MAX_RESULTS_AWAITING_DELIVERY = 10;

/** The time of the agent's last delivered message: the latest `sent_at` of an outbound row, or null when none was delivered. */
export function lastDeliveredOutboundAt(history: readonly { direction: string; sent_at: Date | null }[]): Date | null {
  return history.reduce<Date | null>(
    (latest, m) => (m.direction === 'outbound' && m.sent_at && (!latest || m.sent_at > latest) ? m.sent_at : latest),
    null,
  );
}

/**
 * The verification results the client has not heard yet (openspec
 * `verification-reply`, "A file check result stays in the input until a
 * message is delivered"): every document whose stored record
 * (`client_documents.verification`) was written after the agent's last
 * delivered message — or every stored record when no message was delivered.
 * Oldest first, at most MAX_RESULTS_AWAITING_DELIVERY (the most recent ones).
 *
 * `hintResults` are the results of the batch a follow-up run was started for.
 * Only their 'skipped' and 'error' entries are added: those outcomes leave no
 * stored record, so no later run can list them. They go last (the batch has
 * just finished), and never for a document the records already list.
 */
export function resultsAwaitingDelivery(
  documents: readonly { id: string; verification: Record<string, unknown> | null }[],
  lastDeliveredAt: Date | null,
  hintResults: readonly VerificationResult[] = [],
): VerificationResult[] {
  const stored: { at: number; result: VerificationResult }[] = [];
  for (const doc of documents) {
    const record = doc.verification;
    if (!record) continue;
    const fileId = record['file_id'];
    const verifiedAt = record['verified_at'];
    const passed = record['passed'];
    if (typeof fileId !== 'string' || typeof verifiedAt !== 'string' || typeof passed !== 'boolean') continue;
    const at = Date.parse(verifiedAt);
    if (Number.isNaN(at)) continue;
    if (lastDeliveredAt && at <= lastDeliveredAt.getTime()) continue;
    const outcome: VerificationOutcome = passed ? 'approved' : record['stalled'] === true ? 'stalled' : 'reopened';
    stored.push({ at, result: { documentId: doc.id, fileId, outcome } });
  }
  stored.sort((a, b) => a.at - b.at);
  const listed = new Set(stored.map((s) => s.result.documentId));
  const withoutRecord: VerificationResult[] = [];
  for (const r of hintResults) {
    if (r.outcome !== 'skipped' && r.outcome !== 'error') continue;
    if (listed.has(r.documentId)) continue;
    listed.add(r.documentId);
    withoutRecord.push(r);
  }
  return [...stored.map((s) => s.result), ...withoutRecord].slice(-MAX_RESULTS_AWAITING_DELIVERY);
}

/**
 * The lines of the FILE CONTENT VERIFICATION RESULTS section of the planner's
 * input: the results the client has not heard yet (resultsAwaitingDelivery),
 * each with the names, the reasons and the proven facts the line shows. The
 * reasons live on the document's stored record.
 */
export function promptResultsAwaitingDelivery(
  documents: readonly ClientDocumentRow[],
  files: readonly Pick<ClientFileRow, 'id' | 'label' | 'filename'>[],
  history: readonly { direction: string; sent_at: Date | null }[],
  hintResults: readonly VerificationResult[] = [],
): VerificationResultPromptInput[] {
  return resultsAwaitingDelivery(documents, lastDeliveredOutboundAt(history), hintResults).flatMap((r) => {
    const doc = documents.find((d) => d.id === r.documentId);
    if (!doc) return [];
    const file = files.find((f) => f.id === r.fileId);
    const reasons = (doc.verification as { reasons?: unknown } | null)?.reasons;
    return [
      {
        documentId: doc.id,
        documentName: doc.name,
        fileId: r.fileId,
        fileName: file ? (file.label ?? file.filename) : r.fileId,
        outcome: r.outcome,
        reasons: Array.isArray(reasons) ? reasons.filter((x): x is string => typeof x === 'string') : [],
        // What an approved property paper proved (openspec `real-estate-goal-driven-clarification`).
        provenFacts: provenFactsLine(provenFactsOf(doc)),
      },
    ];
  });
}
