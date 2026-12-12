import * as messages from '../db/queries/messages.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import { publishClientUpdated } from '../events/clientEvents.js';
import { sendMessageQueue } from '../queue/sendMessageQueue.js';
import { removeFutureMessage } from './removeFutureMessage.js';
import { resumeAction } from './resumeDecision.js';
import { enqueuePreservedSendNow } from './sendFutureMessageNow.js';
import { setFutureMessage } from './setFutureMessage.js';
import { logger } from '../util/logger.js';

/**
 * Undoes pauseFutureMessage: if the preserved send's scheduled time is still in
 * the future, re-enqueue the very same draft under its original job id and
 * time; if that time passed, send the very same draft right away (openspec
 * `first-message-approval` — the workspace warns the accountant first; the
 * text they read is the text that goes out). A draft held for admin review
 * (048) stays held: the admin's approval sends it. Only when nothing was
 * preserved (a reply obsoleted the draft while paused) or the mirror row
 * cannot be re-queued does the agent redraft from current state. Call with
 * clients.paused already cleared and under withClientLock.
 */
export async function resumeFutureMessage(clientId: string): Promise<void> {
  const row = await scheduledJobs.getForClient(clientId);
  const existing = row ? await sendMessageQueue.getJob(row.bullmq_job_id) : null;
  const jobState = existing ? await existing.getState() : null;
  const draftHeld = row ? await isDraftHeld(row.bullmq_job_id) : false;
  const action = resumeAction({ row, jobState, draftHeld, now: new Date() });

  if (row && action === 'already_queued') {
    // Still (or again) queued — e.g. the pause raced an active send. Nothing to restore.
    publishClientUpdated(clientId);
    return;
  }
  if (row && action === 'keep') {
    logger.info('resumed client has a draft held for admin review, keeping it', { clientId, jobId: row.bullmq_job_id });
    publishClientUpdated(clientId);
    return;
  }
  if (row && action === 'restore') {
    // resumeAction only answers 'restore' for a parseable id.
    const messageId = row.bullmq_job_id.split(':')[2] ?? '';
    await sendMessageQueue.add(
      'send_email',
      { clientId, messageId },
      { delay: row.scheduled_for.getTime() - Date.now(), jobId: row.bullmq_job_id },
    );
    logger.info('paused send restored on resume', { clientId, jobId: row.bullmq_job_id, scheduledFor: row.scheduled_for });
    publishClientUpdated(clientId);
    return;
  }
  if (row && action === 'send_now') {
    await enqueuePreservedSendNow(clientId, row.bullmq_job_id);
    logger.info('paused send past its time, sending now on resume', { clientId, jobId: row.bullmq_job_id, scheduledFor: row.scheduled_for });
    return;
  }
  if (row) {
    // Unparseable job id, or a stale completed/failed job squatting on the id
    // (BullMQ would silently ignore a re-add) — fall through to a fresh plan.
    logger.warn('preserved send not restorable, redrafting', { clientId, jobId: row.bullmq_job_id, state: jobState });
  }

  await removeFutureMessage(clientId, 'resume');
  await setFutureMessage(clientId, 'resume');
}

/** Whether the job's draft is parked for admin review ('held'); false for an unparseable id or a missing draft. */
async function isDraftHeld(bullmqJobId: string): Promise<boolean> {
  const messageId = bullmqJobId.split(':')[2];
  if (!messageId) return false;
  const draft = await messages.getById(messageId);
  return draft?.status === 'held';
}
