import { Queue } from 'bullmq';
import { bullOpts } from './connection.js';

export const DOCUMENT_FETCH_QUEUE_NAME = 'document_fetch';

/** One step of a tax-authority fetch, executed in the worker (it owns the browser). */
export type DocumentFetchJob =
  | {
      kind: 'start_login';
      sessionId: string;
      /** The heads-up message that must have been SENT before the login may run (it triggers the OTP email). */
      awaitMessageId?: string;
      /** How many times the runner has already re-checked an unsent heads-up message. */
      awaitAttempt?: number;
    }
  | {
      kind: 'submit_otp';
      sessionId: string;
      otp: string;
      /** How many times the runner has already waited for a still-completing login (code sent early). */
      awaitAttempt?: number;
    }
  | { kind: 'cancel'; sessionId: string };

export const documentFetchQueue = new Queue<DocumentFetchJob>(DOCUMENT_FETCH_QUEUE_NAME, { ...bullOpts });

export async function enqueueDocumentFetch(job: DocumentFetchJob, opts: { delayMs?: number } = {}): Promise<void> {
  await documentFetchQueue.add(job.kind, job, {
    removeOnComplete: true,
    removeOnFail: 100,
    ...(opts.delayMs && opts.delayMs > 0 ? { delay: opts.delayMs } : {}),
  });
}
