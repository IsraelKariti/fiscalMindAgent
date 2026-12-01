/**
 * The pure rules of "reply after verification" (openspec `verification-reply`):
 * a collecting answer (decision 'collect', decisionSchema.ts) carries no
 * message; the just-collected documents are verified as one batch, and one
 * follow-up planning cycle writes the reply. No I/O here — verifyDocument.ts
 * binds it.
 */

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
