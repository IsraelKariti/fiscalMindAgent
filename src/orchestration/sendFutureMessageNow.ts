import * as messages from '../db/queries/messages.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import { publishClientUpdated } from '../events/clientEvents.js';
import { awaitsAdminReview } from './reviewWait.js';
import { sendNowTarget } from './sendNowTarget.js';
import { sendMessageQueue } from '../queue/sendMessageQueue.js';
import { logger } from '../util/logger.js';

export type SendNowResult = 'promoted' | 'already_sending' | 'none_scheduled' | 'send_failed' | 'awaiting_review';

/**
 * Re-enqueues the mirrored send under its own job id with no delay and stamps
 * the row's time to now. For a job missing from Redis (wipe/eviction) and for
 * a preserved draft the accountant resumes after its planned time passed
 * (openspec `first-message-approval`). Returns false when the job id is
 * unparseable — the caller then logs and falls back.
 */
export async function enqueuePreservedSendNow(clientId: string, bullmqJobId: string): Promise<boolean> {
  const [, jobClientId, messageId] = bullmqJobId.split(':');
  if (!jobClientId || !messageId) return false;
  await sendMessageQueue.add('send_email', { clientId: jobClientId, messageId }, { jobId: bullmqJobId });
  await scheduledJobs.upsertForClient(clientId, bullmqJobId, new Date());
  publishClientUpdated(clientId);
  return true;
}

/**
 * Promotes the client's pending "send_email" job to run immediately; the worker
 * picks it up and sends within seconds. Call under withClientLock so it can't
 * race a redraft swapping the job out.
 *
 * `seenJobId` = the scheduled job read BEFORE the lock was taken (null = none).
 * While the request waited for the lock the send worker may have sent that
 * message and scheduled the next one: the click meant the message that left,
 * so nothing is promoted (`sendNowTarget`).
 */
export async function sendFutureMessageNow(clientId: string, seenJobId?: string | null): Promise<SendNowResult> {
  const row = await scheduledJobs.getForClient(clientId);
  if (seenJobId !== undefined) {
    const target = sendNowTarget(seenJobId, row?.bullmq_job_id ?? null);
    if (target === 'none') return 'none_scheduled';
    if (target === 'left') {
      logger.info('send now: the message it meant already left, nothing promoted', { clientId, seenJobId, currentJobId: row?.bullmq_job_id ?? null });
      return 'already_sending';
    }
  }
  if (!row) return 'none_scheduled';
  // A failed send has its own recovery path (retryFailedSend); the UI disables
  // Send now, so this only catches stale tabs.
  if (row.send_failed_at) return 'send_failed';
  // Admin review (openspec `review-wait-visibility`): a draft the admin has not
  // approved can only end up held by the worker, so refuse before touching the
  // queue — a stale tab must not promote the job or restamp the planned time.
  const [, , draftId] = row.bullmq_job_id.split(':');
  if (draftId && awaitsAdminReview(await messages.getById(draftId))) return 'awaiting_review';

  const job = await sendMessageQueue.getJob(row.bullmq_job_id);
  if (!job) {
    // Redis lost the job (wipe/eviction before the boot resync ran). The row is
    // the durable mirror — re-enqueue the same draft to fire right away.
    if (!(await enqueuePreservedSendNow(clientId, row.bullmq_job_id))) {
      logger.warn('unparseable bullmq_job_id in scheduled_jobs, cannot send now', { clientId, jobId: row.bullmq_job_id });
      return 'none_scheduled';
    }
    return 'promoted';
  }

  const state = await job.getState();
  if (state === 'waiting' || state === 'active' || state === 'prioritized') return 'already_sending';
  if (state === 'failed') {
    // The job already ran and failed but the row predates send-failure stamping
    // (or the stamp itself failed) — record it now so the UI flips to the
    // failed state with Retry.
    await scheduledJobs.markSendFailed(clientId);
    publishClientUpdated(clientId);
    return 'send_failed';
  }
  if (state !== 'delayed') {
    // completed: usually the send happened but the post-send cleanup died.
    // Exception (048): the worker consumed the job without sending because the
    // draft is parked awaiting admin review — keep the row (the accountant's
    // "scheduled" bubble must not vanish) and report ok; the admin's approval
    // will re-enqueue the actual send.
    const [, , heldMessageId] = row.bullmq_job_id.split(':');
    if (heldMessageId) {
      const draft = await messages.getById(heldMessageId);
      if (draft?.status === 'held') return 'already_sending';
    }
    // Otherwise drop the stale row so the timeline stops showing a phantom
    // scheduled message.
    logger.warn('clearing stale scheduled_jobs row for finished job', { clientId, jobId: row.bullmq_job_id, state });
    await scheduledJobs.deleteForClient(clientId);
    publishClientUpdated(clientId);
    return 'none_scheduled';
  }

  try {
    await job.promote();
  } catch (err) {
    // The delay elapsed between getState and promote — the job is on its way anyway.
    logger.debug('promote failed, job already left delayed state', { clientId, jobId: row.bullmq_job_id, err });
    return 'already_sending';
  }
  await scheduledJobs.upsertForClient(clientId, row.bullmq_job_id, new Date());
  publishClientUpdated(clientId);
  return 'promoted';
}
