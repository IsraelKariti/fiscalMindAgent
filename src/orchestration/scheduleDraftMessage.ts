import * as agentInstances from '../db/queries/agentInstances.js';
import * as clients from '../db/queries/clients.js';
import * as messages from '../db/queries/messages.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import { isSupervisedInstance } from './adminPause.js';
import { sendReviewAlertEmail } from './reviewAlert.js';
import { publishClientUpdated } from '../events/clientEvents.js';
import { recordAudit } from '../audit/audit.js';
import { sendMessageQueue } from '../queue/sendMessageQueue.js';
import { logger } from '../util/logger.js';
import type { MessageChannel, OfferedOption, PlanTrigger } from '../db/types.js';

/**
 * Stores the drafted message (email or WhatsApp) and schedules its send.
 * Shared by setFutureMessage (LLM-drafted follow-ups) and the CLI bootstrap
 * script (first outreach email).
 */
export async function scheduleDraftMessage(
  clientId: string,
  args: {
    channel: MessageChannel;
    /** '' on whatsapp drafts. */
    subject: string;
    body: string;
    /** Set on WhatsApp template drafts (sent outside the 24h window). */
    waContentSid?: string | null;
    waContentVariables?: string[] | null;
    delayMs: number;
    reasoning?: string;
    /**
     * Held first message (openspec `first-message-approval`): store the draft
     * and mirror its planned time, but queue no send — exactly the state
     * pauseFutureMessage leaves behind, so the accountant's resume restores it.
     */
    hold?: boolean;
    /**
     * Draft outcome columns (openspec `discarded-message-analytics`): what
     * started the planning cycle and the cycle's id, shared with its llm_calls
     * rows. Null from callers outside a planning cycle.
     */
    planTrigger?: PlanTrigger | null;
    planRunId?: string | null;
    /** A message of the fixed questionnaire (openspec `questionnaire-conversation`): the question it asks and the answers it offers. */
    questionKey?: string | null;
    offeredOptions?: readonly OfferedOption[] | null;
    /** Every word is written by code: review mode does not hold it (openspec `admin-message-review`). */
    fixedText?: boolean;
  },
): Promise<{ messageId: string; jobId: string }> {
  const scheduledFor = new Date(Date.now() + args.delayMs);
  const draft = await messages.insertDraft(clientId, {
    channel: args.channel,
    subject: args.subject,
    body: args.body,
    reasoning: args.reasoning ?? null,
    waContentSid: args.waContentSid ?? null,
    waContentVariables: args.waContentVariables ?? null,
    planTrigger: args.planTrigger ?? null,
    scheduledFor,
    planRunId: args.planRunId ?? null,
    questionKey: args.questionKey ?? null,
    offeredOptions: args.offeredOptions ?? null,
  });
  // Admin review (048): flag the draft BEFORE the job is enqueued, so even a
  // near-zero delay can't race the worker into sending it unreviewed. The
  // send-time gate in the worker only lets 'approved' drafts through.
  const client = await clients.getById(clientId);
  const instance = client?.agent_instance_id ? await agentInstances.getById(client.agent_instance_id) : null;
  if (args.fixedText) {
    await messages.markFixedTextApproved(draft.id);
  } else if (client && isSupervisedInstance(instance) && instance.review_mode) {
    const pending = await messages.markReviewPending(draft.id);
    if (pending) {
      recordAudit({
        actorType: 'agent',
        action: 'review.message_pending',
        agentInstanceId: instance.id,
        clientId,
        targetType: draft.channel === 'whatsapp' ? 'wa_message' : 'email',
        targetId: draft.id,
        detail: { clientName: client.name, channel: draft.channel, scheduledFor: scheduledFor.toISOString() },
      });
      sendReviewAlertEmail(client, instance, pending, scheduledFor).catch((err) => {
        logger.error('review alert email failed', err, { clientId, draftId: draft.id });
      });
    }
  }

  const jobId = `send_email:${clientId}:${draft.id}`;
  if (args.hold) {
    await scheduledJobs.upsertForClient(clientId, jobId, scheduledFor);
    logger.info('first message drafted and held (client paused, no send queued)', { clientId, messageId: draft.id, scheduledFor });
    publishClientUpdated(clientId);
    return { messageId: draft.id, jobId };
  }
  const job = await sendMessageQueue.add('send_email', { clientId, messageId: draft.id }, { delay: args.delayMs, jobId });
  if (!job.id) throw new Error('scheduleDraftMessage: enqueued job has no id');
  await scheduledJobs.upsertForClient(clientId, job.id, scheduledFor);
  publishClientUpdated(clientId);
  return { messageId: draft.id, jobId: job.id };
}
