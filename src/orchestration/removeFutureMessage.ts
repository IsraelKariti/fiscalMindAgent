import * as messages from '../db/queries/messages.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import { publishClientUpdated } from '../events/clientEvents.js';
import { sendMessageQueue } from '../queue/sendMessageQueue.js';
import { logger } from '../util/logger.js';
import type { DiscardReason } from '../db/types.js';

/**
 * Cancels the client's currently tracked pending "send_email" job, if any.
 * Safe to call with none pending. `reason` says why the caller cancels; it is
 * stamped on the draft that will now never be sent (openspec
 * `discarded-message-analytics`) — a draft that was already sent is left
 * alone by the status guard in messages.markDiscarded.
 */
export async function removeFutureMessage(clientId: string, reason: DiscardReason): Promise<void> {
  // The pending action is obsolete, so drafts awaiting admin review (048) are
  // too — supersede them so they leave the review queue instead of lingering.
  // Runs before the early return: a pending draft normally has a job row, but
  // a crash between the two writes must not leave a zombie review item.
  await messages.supersedePendingReview(clientId, reason);
  // A fixed reminder that will not be sent is deleted, not kept as a discarded draft (openspec `weekly-reminder`).
  await messages.deleteUnsentReminder(clientId);
  const row = await scheduledJobs.getForClient(clientId);
  if (!row) return;
  // The mirror row's job id is `send_email:<clientId>:<messageId>` (scheduleDraftMessage).
  const draftId = row.bullmq_job_id.split(':')[2];
  if (draftId) await messages.markDiscarded(draftId, reason);

  const job = await sendMessageQueue.getJob(row.bullmq_job_id);
  if (job) {
    const state = await job.getState();
    if (state === 'delayed' || state === 'waiting' || state === 'waiting-children') {
      await job.remove();
    } else {
      // 'active': this call is happening from inside onScheduledSend's own processing of this
      // very job -- BullMQ disallows removing an active job; it completes naturally on return.
      // 'completed'/'failed': nothing to remove.
      logger.debug('skipping job removal for non-cancelable state', { clientId, jobId: row.bullmq_job_id, state });
    }
  }
  await scheduledJobs.deleteForClient(clientId);
  publishClientUpdated(clientId);
}
