import * as messages from '../db/queries/messages.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import { publishClientUpdated } from '../events/clientEvents.js';
import { sendMessageQueue } from '../queue/sendMessageQueue.js';
import { removeFutureMessage } from './removeFutureMessage.js';
import { resumeAction } from './resumeDecision.js';
import { enqueuePreservedSendNow } from './sendFutureMessageNow.js';
import { setFutureMessage } from './setFutureMessage.js';
import { logger } from '../util/logger.js';
import type { MessageRow } from '../db/types.js';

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
  const draft = row ? await draftOf(row.bullmq_job_id) : null;
  const draftHeld = draft?.status === 'held';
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
  // A fixed reminder whose time passed leaves at the next moment inside working
  // hours (openspec `weekly-reminder`), not at the moment of the resume: it is
  // scheduled again below, with no planner run.
  if (row && action === 'send_now' && draft?.plan_trigger !== 'weekly_reminder') {
    await enqueuePreservedSendNow(clientId, row.bullmq_job_id);
    logger.info('paused send past its time, sending now on resume', { clientId, jobId: row.bullmq_job_id, scheduledFor: row.scheduled_for });
    return;
  }
  if (row && action !== 'send_now') {
    // Unparseable job id, or a stale completed/failed job squatting on the id
    // (BullMQ would silently ignore a re-add) — fall through to a fresh plan.
    logger.warn('preserved send not restorable, redrafting', { clientId, jobId: row.bullmq_job_id, state: jobState });
  }

  await removeFutureMessage(clientId, 'resume');
  await setFutureMessage(clientId, 'resume');
}

/** The draft the job sends; null for an unparseable id or a missing draft. */
async function draftOf(bullmqJobId: string): Promise<MessageRow | null> {
  const messageId = bullmqJobId.split(':')[2];
  return messageId ? messages.getById(messageId) : null;
}
